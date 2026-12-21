#!/usr/bin/env python3
"""Probe6: CHA reachability from manifest entry points; find dead static (F)F shim hosts."""
import struct, re
from collections import defaultdict, deque
from androguard.misc import AnalyzeDex
from androguard.core.apk import APK

DEX = 'private/classes_orig.dex'
data = open(DEX, 'rb').read()

def u32(off): return struct.unpack_from('<I', data, off)[0]
def u16(off): return struct.unpack_from('<H', data, off)[0]

str_size, str_off = u32(0x38), u32(0x3C)
type_size, type_off = u32(0x40), u32(0x44)
proto_size, proto_off = u32(0x48), u32(0x4C)
meth_size, meth_off = u32(0x58), u32(0x5C)
class_size, class_off = u32(0x60), u32(0x64)

def read_uleb(off):
    n, shift = 0, 0
    while True:
        b = data[off]; off += 1
        n |= (b & 0x7f) << shift; shift += 7
        if not (b & 0x80): break
    return n, off

def dex_string(idx):
    off = u32(str_off + idx * 4)
    n, p = read_uleb(off)
    return data[p:p+n].decode('utf-8', 'replace')

def type_str(tidx):
    return dex_string(u32(type_off + tidx * 4))

def proto_str(pidx):
    base = proto_off + pidx * 12
    ret_t = u32(base + 4)
    params_off = u32(base + 8)
    params = []
    if params_off:
        cnt = u32(params_off)
        params = [type_str(u16(params_off + 4 + i * 2)) for i in range(cnt)]
    return '(' + ''.join(params) + ')' + type_str(ret_t)

method_ids = []
for i in range(meth_size):
    base = meth_off + i * 8
    method_ids.append((type_str(u16(base)), dex_string(u32(base + 4)), proto_str(u16(base + 2))))
mid_of = {(c, n, p): i for i, (c, n, p) in enumerate(method_ids)}

class_super = {}
for ci in range(class_size):
    base = class_off + ci * 32
    cname = type_str(u32(base))
    sup_idx = u32(base + 8)
    class_super[cname] = type_str(sup_idx) if sup_idx != 0xFFFFFFFF else None

children = defaultdict(list)
for c, s in class_super.items():
    if s:
        children[s].append(c)

def descendants(cname):
    out, stack = [], list(children.get(cname, ()))
    seen = set()
    while stack:
        x = stack.pop()
        if x in seen: continue
        seen.add(x)
        out.append(x)
        stack.extend(children.get(x, ()))
    return out

def chain(cname):
    out = []
    while cname:
        out.append(cname)
        cname = class_super.get(cname)
    return out

code_off_of = {}
def parse_class_data(off):
    if off == 0: return
    p = off
    sf, p = read_uleb(p); inf, p = read_uleb(p); dm, p = read_uleb(p); vm_, p = read_uleb(p)
    for _ in range(sf):
        _, p = read_uleb(p); _, p = read_uleb(p)
    for _ in range(inf):
        _, p = read_uleb(p); _, p = read_uleb(p)
    idx = 0
    for _ in range(dm):
        diff, p = read_uleb(p); flags, p = read_uleb(p); coff, p = read_uleb(p)
        idx += diff; code_off_of[idx] = (flags, coff)
    idx = 0
    for _ in range(vm_):
        diff, p = read_uleb(p); flags, p = read_uleb(p); coff, p = read_uleb(p)
        idx += diff; code_off_of[idx] = (flags, coff)

for ci in range(class_size):
    parse_class_data(u32(class_off + ci * 32 + 24))

defined = set(code_off_of.keys())
# (class,name,proto) -> midx for defined
by_sig = defaultdict(list)  # (name,proto) -> [midx]
for midx in defined:
    cname, name, proto = method_ids[midx]
    by_sig[(name, proto)].append(midx)

def resolve_exact(cname, name, proto):
    """static/direct resolution: walk class then supers."""
    for cc in chain(cname):
        midx = mid_of.get((cc, name, proto))
        if midx is not None and midx in defined:
            return midx
    return None

def resolve_cha(cname, name, proto):
    """virtual/interface: implementations in cname + subclasses (nearest override per class)."""
    out = []
    for cc in [cname] + descendants(cname):
        midx = mid_of.get((cc, name, proto))
        if midx is not None and midx in defined:
            # only if no override between cc and cname already counted? keep all: conservative
            out.append(midx)
    return out

REF_RE = re.compile(r'^(L[^;]+;)->([^(]+)(\(.*\))$')

h, vm, dx = AnalyzeDex(DEX)
edges = defaultdict(set)
hit_src = miss_src = 0
REF_BAD = []
# method_idx lookup for androguard methods: (class,name,descriptor)
amap = {}
for c in vm.get_classes():
    for m in c.get_methods():
        amap[(c.get_name(), m.get_name(), m.get_descriptor())] = m

for c in vm.get_classes():
    cname = c.get_name()
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        src_key = (cname, m.get_name(), m.get_descriptor())
        src_midx = mid_of.get(src_key)
        if src_midx is None:
            miss_src += 1
            if miss_src <= 5: print('SRC MISS', src_key)
            continue
        hit_src += 1
        for ins in code.get_bc().get_instructions():
            nm = ins.get_name()
            if nm.startswith('invoke'):
                for _op in ins.get_operands():
                    s = str(_op[-1])
                    mm = REF_RE.match(s)
                    if not mm:
                        if len(REF_BAD) < 5: REF_BAD.append(s)
                        continue
                    tc, tn, tp = mm.groups()
                    if nm in ('invoke-static', 'invoke-direct'):
                        r = resolve_exact(tc, tn, tp)
                        if r is not None:
                            edges[src_midx].add(r)
                    elif nm == 'invoke-super':
                        r = resolve_exact(tc, tn, tp)
                        if r is not None:
                            edges[src_midx].add(r)
                        edges[src_midx].update(resolve_cha(tc, tn, tp))
                    else:  # virtual / interface
                        edges[src_midx].update(resolve_cha(tc, tn, tp))
            elif nm == 'new-instance':
                for _op in ins.get_operands():
                    tc = str(_op[-1]).strip()
                    r = mid_of.get((tc, '<init>', '()V'))
                    if r is not None and r in defined:
                        edges[src_midx].add(r)

# roots: manifest components + all <clinit>
apk = APK('private/original.apk')
xml = apk.get_android_manifest_xml()
AND = '{http://schemas.android.com/apk/res/android}'
root_classes = []
for tag in ('activity', 'activity-alias', 'service', 'receiver', 'provider', 'application'):
    for el in xml.iter(tag):
        n = el.get(AND + 'name')
        if n:
            root_classes.append(n if n.startswith('L') else 'L' + n.replace('.', '/') + ';')
roots = set()
for rc in set(root_classes):
    for cc in chain(rc):
        for midx in defined:
            pass
    # add all defined methods of rc and its supers
    for cc in chain(rc):
        for (cn, nm2, pr2), midx in mid_of.items():
            if cn == cc and midx in defined:
                roots.add(midx)
print('root classes:', sorted(set(root_classes)))
for midx in defined:
    cname, name, proto = method_ids[midx]
    if name == '<clinit>':
        roots.add(midx)
print(f'roots: {len(roots)}')

reach = set(roots)
q = deque(roots)
while q:
    x = q.popleft()
    for y in edges.get(x, ()):
        if y not in reach:
            reach.add(y); q.append(y)
print(f'src hit={hit_src} miss={miss_src} edges_total={sum(len(v) for v in edges.values())} nodes_with_edges={len(edges)}')
print('bad refs sample:', REF_BAD)
print(f'reachable: {len(reach)} / defined {len(defined)}')
# who references the (F)F statics?
targets = {}
for midx in defined:
    flags, coff = code_off_of[midx]
    if coff == 0 or not (flags & 0x0008): continue
    cn, nm2, pr2 = method_ids[midx]
    if pr2 == '(F)F' and not nm2.startswith('<'):
        targets[midx] = f'{cn}->{nm2}'
for src, ds in edges.items():
    for d in ds:
        if d in targets:
            print(f'CALLER of {targets[d]}: {method_ids[src]}')

def code_item_stats(coff):
    regs, ins, outs, tries = struct.unpack_from('<HHHH', data, coff)
    dbg, insc = struct.unpack_from('<II', data, coff + 8)
    return regs, ins, outs, tries, insc

print('\n== unreachable static (F)F (potential shim hosts) ==')
found = []
for midx in sorted(defined - reach):
    flags, coff = code_off_of[midx]
    if coff == 0 or not (flags & 0x0008): continue
    cname, name, proto = method_ids[midx]
    if proto != '(F)F' or name.startswith('<'): continue
    regs, ins, outs, tries, insc = code_item_stats(coff)
    found.append((midx, cname, name, coff, regs, ins, outs, tries, insc))
    print(f'  midx={midx} {cname}->{name}(F)F code_off={coff} regs={regs} ins={ins} outs={outs} tries={tries} insns_size={insc}')
print('count:', len(found))

print('\n== unreachable static methods any proto (first 15, sanity) ==')
n = 0
for midx in sorted(defined - reach):
    flags, coff = code_off_of[midx]
    if coff == 0: continue
    cname, name, proto = method_ids[midx]
    if name.startswith('<'): continue
    print(f'  midx={midx} {cname}->{name}{proto}')
    n += 1
    if n >= 15: break
