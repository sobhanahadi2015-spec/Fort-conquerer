#!/usr/bin/env python3
"""Probe9: correct conversion opcode calibration (byte offsets) + debug one stepper mismatch."""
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
mid_of = {t: i for i, t in enumerate(method_ids)}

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

def header(coff):
    regs, ins, outs, tries = struct.unpack_from('<HHHH', data, coff)
    dbg, insc = struct.unpack_from('<II', data, coff + 8)
    return regs, ins, outs, tries, insc

h, vm, dx = AnalyzeDex(DEX)
classes = {c.get_name(): c for c in vm.get_classes()}

# confirm get_off()
c = classes['Lorg/anddev/andengine/util/MathUtils;']
for m in c.get_methods():
    if m.get_name() == 'degToRad':
        code = m.get_code()
        print('degToRad get_off() =', code.get_off(), 'raw code_off =', code_off_of[mid_of[('Lorg/anddev/andengine/util/MathUtils;', 'degToRad', '(F)F')]][1])

want = {'float-to-double': None, 'double-to-float': None, 'move-result-wide': None, 'return-void': None, 'move-result': None}
for c in vm.get_classes():
    if all(v is not None for v in want.values()): break
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        coff = None
        try:
            coff = code.get_off()
        except Exception:
            pass
        byte_off = 0
        for ins in code.get_bc().get_instructions():
            nm = ins.get_name()
            if nm in want and want[nm] is None and coff:
                unit = u16(coff + 16 + byte_off)
                nxt = u16(coff + 16 + byte_off + 2)
                want[nm] = (c.get_name(), m.get_name(), byte_off, unit, nxt)
                print(f'EX {nm}: {c.get_name()}->{m.get_name()} byte_off={byte_off} unit=0x{unit:04x} next=0x{nxt:04x} ops=' +
                      ' | '.join(str(o[-1]) for o in ins.get_operands()))
                break
            byte_off += ins.get_length()
print('summary:', {k: ('FOUND' if v else 'MISSING') for k, v in want.items()})

# --- debug unsubscribe stepper mismatch ---
target = ('Landroid/support/v4/media/MediaBrowserCompat;', 'unsubscribe', '(Ljava/lang/String;)V')
midx = mid_of.get(target)
coff = code_off_of[midx][1]
regs, ins, outs, tries, insc = header(coff)
print(f'\nunsubscribe code_off={coff} regs={regs} ins={ins} outs={outs} tries={tries} insns={insc}')
units = [u16(coff + 16 + i * 2) for i in range(insc)]
print('units:', ' '.join(f'{i}:{u:04x}' for i, u in enumerate(units)))
cl = classes[target[0]]
for m in cl.get_methods():
    if m.get_name() == 'unsubscribe':
        for ins in m.get_code().get_bc().get_instructions():
            print(f'  AG {ins.get_name():24s} len_bytes={ins.get_length()} ops=' +
                  ' | '.join(str(o[-1]) for o in ins.get_operands()))
        break
