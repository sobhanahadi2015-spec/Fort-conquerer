#!/usr/bin/env python3
"""Probe4: exact FloatMath call sites + startup chain dumps + dex method_id map + shim host candidates."""
import struct
from androguard.misc import AnalyzeDex

DEX = 'private/classes_orig.dex'
data = open(DEX, 'rb').read()
h, vm, dx = AnalyzeDex(DEX)
classes = {c.get_name(): c for c in vm.get_classes()}

# ---- raw dex header parse: strings/types/protos/method_ids ----
def u32(off): return struct.unpack_from('<I', data, off)[0]
def u16(off): return struct.unpack_from('<H', data, off)[0]

str_size, str_off = u32(0x38), u32(0x3C)
type_size, type_off = u32(0x40), u32(0x44)
proto_size, proto_off = u32(0x48), u32(0x4C)
meth_size, meth_off = u32(0x58), u32(0x5C)
class_size, class_off = u32(0x60), u32(0x64)

def dex_string(idx):
    off = u32(str_off + idx * 4)
    # uleb128 length
    n, p = 0, off
    while True:
        b = data[p]; p += 1
        n = (n << 7) | (b & 0x7f) if b & 0x80 else (n << 7) | b
        if not (b & 0x80): break
        n = (n << 7)  # placeholder, corrected below
    # simpler proper uleb128:
    n, p, shift = 0, off, 0
    while True:
        b = data[p]; p += 1
        n |= (b & 0x7f) << shift; shift += 7
        if not (b & 0x80): break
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

method_ids = []  # (class_str, name_str, proto_str)
for i in range(meth_size):
    base = meth_off + i * 8
    cidx = u16(base); pidx = u16(base + 2); nidx = u32(base + 4)
    method_ids.append((type_str(cidx), dex_string(nidx), proto_str(pidx)))

print('== FloatMath method_ids ==')
for i, (c, n, p) in enumerate(method_ids):
    if 'FloatMath' in c:
        print(f'  idx={i} {c}->{n}{p}')

print('== java.lang.Math method_ids (sin/cos/sqrt/ceil/floor/tan/abs/pow) ==')
for i, (c, n, p) in enumerate(method_ids):
    if c == 'Ljava/lang/Math;' and n in ('sin','cos','sqrt','ceil','floor','tan','abs','pow','exp','log'):
        print(f'  idx={i} {c}->{n}{p}')

# ---- full instruction scan ----
fm_sites = []
invoked = set()
for c in vm.get_classes():
    cname = c.get_name()
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        off = 0
        try:
            instrs = list(code.get_bc().get_instructions())
        except Exception:
            continue
        for ins in instrs:
            nm = ins.get_name()
            if nm.startswith('invoke'):
                for _op in ins.get_operands():
                    v = _op[-1]
                    s = str(v)
                    invoked.add(s)
                    if 'FloatMath' in s:
                        fm_sites.append((cname, m.get_name(), off, nm, s))
            try:
                off += ins.get_length()
            except Exception:
                off += 1

print(f'\n== FloatMath call sites: {len(fm_sites)} ==')
for s in fm_sites:
    print('  ', s)

# ---- dump helper ----
def dump(cls_name, meth_name, max_ins=130):
    c = classes.get(cls_name)
    print(f'\n== {cls_name} . {meth_name} ==')
    if c is None:
        print('  CLASS NOT FOUND'); return
    for m in c.get_methods():
        if m.get_name() != meth_name:
            continue
        code = m.get_code()
        if code is None:
            print('  (no code)'); continue
        n = 0
        for ins in code.get_bc().get_instructions():
            nm = ins.get_name()
            if nm.startswith(('invoke', 'const-string', 'new-instance', 'check-cast', 'sget', 'sput', 'iget', 'iput')) or nm in ('return-void', 'return-object', 'throw'):
                desc = ''
                for _op in ins.get_operands():
                    v = _op[-1]
                    s = str(v)
                    if len(s) < 110:
                        desc += f' {s}'
                print(f'  {nm:24s}{desc}')
                n += 1
                if n >= max_ins:
                    print('  ... truncated'); break
        return
    print('  method not found; methods:', [m.get_name() for m in c.get_methods()][:40])

# ---- find GameActivity-ish classes ----
print('\n== classes containing GameActivity / Droidhen ==')
for name in sorted(classes):
    if 'GameActivity' in name or 'Droidhen' in name or 'Discount' in name or 'LogoScene' in name:
        c = classes[name]
        print(f'  {name} super={c.get_superclassname()}')

# superclass chain dumps
for name in sorted(classes):
    if 'Droidhen' in name and 'Activity' in name:
        dump(name, 'onCreate')

for name in sorted(classes):
    if 'LogoScene' in name:
        dump(name, 'init')
        dump(name, '<init>')

for name in sorted(classes):
    if 'Discount' in name:
        dump(name, 'updateDiscountRate')

dump('Lcom/droidhen/framework/DataProvider;', 'init')
for name in sorted(classes):
    if name.endswith('DataProvider;'):
        dump(name, 'init')

# ---- shim host candidates: static (F)F, never invoked, tries=0, insns>=7 ----
print('\n== shim host candidates (static (F)F, 0 callers) ==')
count = 0
for c in vm.get_classes():
    cname = c.get_name()
    for m in c.get_methods():
        try:
            desc = m.get_descriptor()
        except Exception:
            continue
        if desc != '(F)F':
            continue
        flags = m.get_access_flags_string() if hasattr(m, 'get_access_flags_string') else ''
        if 'static' not in flags:
            continue
        sig = f"{cname}->{m.get_name()}{desc}"
        if sig in invoked:
            continue
        code = m.get_code()
        if code is None:
            continue
        try:
            insns_size = code.get_insns_size()
            tries = code.get_tries_size()
            regs = code.get_registers_size()
        except Exception:
            continue
        if tries == 0 and insns_size >= 7:
            print(f'  {sig} regs={regs} insns_size={insns_size}')
            count += 1
            if count >= 25:
                break
    if count >= 25:
        break
print('  total(shown):', count)
