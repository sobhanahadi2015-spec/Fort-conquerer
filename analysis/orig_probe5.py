#!/usr/bin/env python3
"""Probe5: find shim host candidates: static (F)F methods with zero callers; map method_idx->code_off via raw dex parse."""
import struct
from androguard.misc import AnalyzeDex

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

# class_data parse -> method_idx -> (access_flags, code_off)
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
        idx += diff
        code_off_of[idx] = (flags, coff)
    idx = 0
    for _ in range(vm_):
        diff, p = read_uleb(p); flags, p = read_uleb(p); coff, p = read_uleb(p)
        idx += diff
        code_off_of[idx] = (flags, coff)

for ci in range(class_size):
    base = class_off + ci * 32
    parse_class_data(u32(base + 24))

print(f'defined methods mapped: {len(code_off_of)}')

def code_item_stats(coff):
    regs, ins, outs, tries = struct.unpack_from('<HHHH', data, coff)
    dbg, insc = struct.unpack_from('<II', data, coff + 8)
    return regs, ins, outs, tries, insc

# invoked targets (string form)
h, vm, dx = AnalyzeDex(DEX)
invoked = set()
for c in vm.get_classes():
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        for ins in code.get_bc().get_instructions():
            if ins.get_name().startswith('invoke'):
                for _op in ins.get_operands():
                    invoked.add(str(_op[-1]))
print(f'invoked distinct targets: {len(invoked)}')

cands = []
for midx, (flags, coff) in code_off_of.items():
    if coff == 0: continue
    if not (flags & 0x0008): continue  # static
    cname, name, proto = method_ids[midx]
    if proto != '(F)F': continue
    if name.startswith('<'): continue
    sig = f"{cname}->{name}{proto}"
    if sig in invoked:
        continue
    regs, ins, outs, tries, insc = code_item_stats(coff)
    cands.append((midx, cname, name, flags, coff, regs, ins, outs, tries, insc))

print(f'zero-caller static (F)F candidates: {len(cands)}')
cands.sort(key=lambda x: (-x[9], x[8]))
for row in cands[:30]:
    midx, cname, name, flags, coff, regs, ins, outs, tries, insc = row
    print(f'  midx={midx} {cname}->{name}(F)F code_off={coff} regs={regs} ins={ins} outs={outs} tries={tries} insns_size={insc}')

# wider net: static (F)F total & called count
total_ff = called_ff = 0
for midx, (flags, coff) in code_off_of.items():
    if coff == 0 or not (flags & 0x0008): continue
    cname, name, proto = method_ids[midx]
    if proto != '(F)F' or name.startswith('<'): continue
    total_ff += 1
    if f"{cname}->{name}{proto}" in invoked:
        called_ff += 1
print(f'static (F)F total={total_ff} called={called_ff}')
