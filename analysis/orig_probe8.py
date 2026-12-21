#!/usr/bin/env python3
"""Probe8: calibrate Dalvik opcodes empirically + verify raw instruction stepper."""
import struct
from androguard.misc import AnalyzeDex

DEX = 'private/classes_orig.dex'
data = open(DEX, 'rb').read()

def u32(o): return struct.unpack_from('<I', data, o)[0]
def u16(o): return struct.unpack_from('<H', data, o)[0]

str_off = u32(0x3C); type_off = u32(0x44); proto_off = u32(0x4C)
meth_size = u32(0x58); meth_off = u32(0x5C); class_size = u32(0x60); class_off = u32(0x64)

def read_uleb(off):
    n, s = 0, 0
    while True:
        b = data[off]; off += 1
        n |= (b & 0x7f) << s; s += 7
        if not (b & 0x80): break
    return n, off

def dstr(i):
    off = u32(str_off + i * 4)
    n, p = read_uleb(off)
    return data[p:p+n].decode('utf-8', 'replace')

def tstr(i): return dstr(u32(type_off + i * 4))

def pstr(i):
    b = proto_off + i * 12; po = u32(b + 8); ps = []
    if po:
        for k in range(u32(po)): ps.append(tstr(u16(po + 4 + k * 2)))
    return '(' + ''.join(ps) + ')' + tstr(u32(b + 4))

method_ids = [(tstr(u16(meth_off+i*8)), dstr(u32(meth_off+i*8+4)), pstr(u16(meth_off+i*8+2))) for i in range(meth_size)]

code_off_of = {}
def parse_cd(off):
    if off == 0: return
    p = off
    sf, p = read_uleb(p); inf, p = read_uleb(p); dm, p = read_uleb(p); vm_, p = read_uleb(p)
    for _ in range(sf): _, p = read_uleb(p); _, p = read_uleb(p)
    for _ in range(inf): _, p = read_uleb(p); _, p = read_uleb(p)
    idx = 0
    for _ in range(dm):
        d, p = read_uleb(p); f, p = read_uleb(p); c, p = read_uleb(p); idx += d; code_off_of[idx] = (f, c)
    idx = 0
    for _ in range(vm_):
        d, p = read_uleb(p); f, p = read_uleb(p); c, p = read_uleb(p); idx += d; code_off_of[idx] = (f, c)

for ci in range(class_size):
    parse_cd(u32(class_off + ci * 32 + 24))

def units_at(coff, n):
    return [u16(coff + 16 + i * 2) for i in range(n)]

def header(coff):
    regs, ins, outs, tries = struct.unpack_from('<HHHH', data, coff)
    dbg, insc = struct.unpack_from('<II', data, coff + 8)
    return regs, ins, outs, tries, insc

# --- 1) degToRad / radToDeg raw units ---
for midx in (40759, 40764):
    coff = code_off_of[midx][1]
    regs, ins, outs, tries, insc = header(coff)
    print(f'{method_ids[midx]} code_off={coff} regs={regs} ins={ins} outs={outs} tries={tries} insns={insc}')
    print('  units:', ' '.join(f'{u:04x}' for u in units_at(coff, insc)))

h, vm, dx = AnalyzeDex(DEX)
classes = {c.get_name(): c for c in vm.get_classes()}

def dump_ag(cname, mname, max_ins=40):
    c = classes.get(cname)
    print(f'-- androguard {cname}->{mname}')
    if c is None: print('  not found'); return
    for m in c.get_methods():
        if m.get_name() != mname: continue
        code = m.get_code()
        print('  code obj attrs:', [a for a in dir(code) if not a.startswith('_')][:25])
        for ins in code.get_bc().get_instructions():
            ops = ' | '.join(str(o[-1]) for o in ins.get_operands())
            print(f'    {ins.get_name():20s} len={ins.get_length()} ops=[{ops}]')
        return

dump_ag('Lorg/anddev/andengine/util/MathUtils;', 'degToRad')
dump_ag('Lorg/anddev/andengine/util/MathUtils;', 'radToDeg')

# --- 2) find examples of conversion opcodes (androguard name -> raw unit) ---
# map (class,name,insns_size) -> code_off from raw parse
by_key = {}
for midx, (f, coff) in code_off_of.items():
    if coff == 0: continue
    _, _, _, _, insc = header(coff)
    cn, nm, _ = method_ids[midx]
    by_key.setdefault((cn, nm, insc), []).append(coff)

want = {'float-to-double': None, 'double-to-float': None, 'move-result-wide': None,
        'float-to-int': None, 'int-to-float': None, 'double-to-long': None}
for c in vm.get_classes():
    if all(v is not None for v in want.values()): break
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        off = 0
        hit = None
        for ins in code.get_bc().get_instructions():
            nm = ins.get_name()
            if nm in want and want[nm] is None:
                hit = (nm, off, ins.get_length())
                # don't break: need nothing else from this method
                break
            off += ins.get_length()
        if hit:
            nm, ooff, ln = hit
            try:
                insc = code.get_insns_size()
            except Exception:
                insc = -1
            cands = by_key.get((c.get_name(), m.get_name(), insc), [])
            desc = m.get_descriptor()
            raw = None
            for coff in cands:
                u = units_at(coff, ooff + ln)[ooff:ooff+ln]
                raw = (coff, u)
                break
            want[nm] = (c.get_name(), m.get_name(), desc, ooff, ln, insc, raw)
            print(f'EXAMPLE {nm}: in {c.get_name()}->{m.get_name()}{desc} unit_off={ooff} len={ln} raw={raw}')
print('want summary:')
for k, v in want.items():
    print(' ', k, 'FOUND' if v else 'NOT FOUND')

# --- 3) raw stepper verification over ALL code items ---
def insn_len(op):
    if op == 0x00: return 1
    if 0x01 <= op <= 0x07: return (op - 0x01) % 3 + 1 if op >= 0x01 else 1
    # moves: 01:1 02:2 03:3 04:1 05:2 06:3 07:1 08:2 09:3
    if op in (0x01, 0x04, 0x07): return 1
    if op in (0x02, 0x05, 0x08): return 2
    if op in (0x03, 0x06, 0x09): return 3
    if 0x0a <= op <= 0x11: return 1
    if op == 0x12: return 2
    if op == 0x13: return 3
    if op == 0x14: return 2
    if op in (0x15, 0x16, 0x18): return 3
    if op == 0x17: return 5
    if op == 0x19: return 2
    if op == 0x1a: return 3
    if op == 0x1b: return 2
    if op in (0x1c, 0x1d): return 1
    if op == 0x1e: return 2
    if op == 0x1f: return 2
    if op == 0x20: return 1
    if op == 0x21: return 2
    if op == 0x22: return 2
    if op in (0x23, 0x24): return 3
    if op == 0x25: return 3
    if op == 0x26: return 1
    if op == 0x27: return 1
    if op == 0x28: return 2
    if op == 0x29: return 3
    if op in (0x2a, 0x2b): return 3
    if 0x2c <= op <= 0x3d: return 2
    if 0x3e <= op <= 0x43: return 1
    if 0x44 <= op <= 0x6d: return 2
    if 0x6e <= op <= 0x78: return 3
    if 0x79 <= op <= 0x89: return 1
    if 0x8a <= op <= 0x95: return 1   # conversions block (assumed)
    if 0x8a <= op <= 0xcf: return 1   # binops 12x (overlap-safe: first match wins above)
    if 0xd0 <= op <= 0xe2: return 2   # lit8
    return 1

def payload_len(coff, unit_off):
    """if pseudo-payload at unit_off, return its length in units else 0"""
    base = coff + 16 + unit_off * 2
    if u16(base) != 0x0000: return 0
    if unit_off % 2 != 0: return 0
    ident = u16(base + 2)
    if ident == 0x0100:   # packed-switch
        size = u16(base + 4)
        return 2 + 2 * size
    if ident == 0x0200:   # sparse-switch
        size = u16(base + 4)
        return 2 + 4 * size
    if ident == 0x0300:   # fill-array-data
        width = u16(base + 4)
        size = u32(base + 6)
        return 4 + (size * width + 1) // 2
    return 0

bad = 0
total = 0
examples = []
for midx, (f, coff) in code_off_of.items():
    if coff == 0: continue
    total += 1
    regs, ins, outs, tries, insc = header(coff)
    pos = 0
    while pos < insc:
        pl = payload_len(coff, pos)
        if pl:
            pos += pl
            continue
        op = u16(coff + 16 + pos * 2) & 0xff
        ln = insn_len(op)
        pos += ln
    if pos != insc:
        bad += 1
        if len(examples) < 12:
            examples.append((method_ids[midx], insc, pos))
print(f'stepper: total={total} mismatch={bad}')
for e in examples:
    print('  MISMATCH', e)
