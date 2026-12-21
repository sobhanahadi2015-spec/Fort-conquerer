#!/usr/bin/env python3
"""Raw Dalvik DEX toolkit: parse header/sections, class_data, instruction stepping.

Opcode lengths and shim-relevant opcodes were calibrated empirically against
private/classes_orig.dex (androguard cross-checks, see orig_probe8/9):
  const/4=0x12(1) const/16=0x13(2) const=0x14(3) const/high16=0x15(2)
  const-wide/16=0x16(3) const-wide/32=0x17(3) const-wide=0x18(5) const-wide/high16=0x19(3)
  const-string=0x1a(2) const-string/jumbo=0x1b(3) const-class=0x1c(2)
  monitor-enter=0x1d(1) monitor-exit=0x1e(1) check-cast=0x1f(2) instance-of=0x20(2)
  array-length=0x21(1) new-instance=0x22(2) new-array=0x23(2)
  filled-new-array=0x24(3) filled-new-array/range=0x25(3) fill-array-data=0x26(3) throw=0x27(1)
  goto=0x28(1) goto/16=0x29(2) goto/32=0x2a(3) packed-switch=0x2b(3) sparse-switch=0x2c(3)
  cmp*=0x2d..0x32, if*=0x33..0x3e (all 2)
  move-result=0x0a move-result-wide=0x0b move-result-object=0x0c
  return-void=0x0e return=0x0f return-wide=0x10 return-object=0x11
  float-to-double=0x89 double-to-float=0x8c (12x: op | dest<<8 | src<<12)
  invoke-*=0x6e..0x72, invoke-*/range=0x74..0x78 (3 units; method_idx at +1 unit)
  invoke 35c first unit: op | regG<<8 | argc<<12 ; third unit: C|D<<4|E<<8|F<<12
"""
import struct
from collections import defaultdict

INVOKE_OPS = {0x6e, 0x6f, 0x70, 0x71, 0x72, 0x74, 0x75, 0x76, 0x77, 0x78}


def insn_len(op):
    if op == 0x00: return 1
    if op in (0x01, 0x04, 0x07): return 1
    if op in (0x02, 0x05, 0x08): return 2
    if op in (0x03, 0x06, 0x09): return 3
    if 0x0a <= op <= 0x12: return 1
    if op == 0x13: return 2
    if op == 0x14: return 3
    if op == 0x15: return 2
    if op == 0x16: return 2   # const-wide/16 (21s-like, calibrated)
    if op == 0x17: return 3   # const-wide/32
    if op == 0x18: return 5   # const-wide
    if op == 0x19: return 2   # const-wide/high16 (21h-like)
    if op == 0x1a: return 2
    if op == 0x1b: return 3
    if op == 0x1c: return 2
    if op in (0x1d, 0x1e): return 1
    if op == 0x1f: return 2
    if op == 0x20: return 2
    if op == 0x21: return 1
    if op == 0x22: return 2
    if op == 0x23: return 2
    if op in (0x24, 0x25, 0x26): return 3
    if op == 0x27: return 1
    if op == 0x28: return 1
    if op == 0x29: return 2
    if op in (0x2a, 0x2b, 0x2c): return 3
    if 0x2d <= op <= 0x3e: return 2
    if 0x3f <= op <= 0x43: return 1
    if 0x44 <= op <= 0x6d: return 2
    if 0x6e <= op <= 0x78: return 3
    if 0x79 <= op <= 0x8f: return 1
    if 0x90 <= op <= 0xaf: return 2   # binop 23x
    if 0xb0 <= op <= 0xcf: return 1   # binop/2addr 12x
    if 0xd0 <= op <= 0xe2: return 2
    return 1


class Dex:
    def __init__(self, data):
        self.data = data  # bytes (or bytearray; offsets identical)

    def u32(self, o): return struct.unpack_from('<I', self.data, o)[0]
    def u16(self, o): return struct.unpack_from('<H', self.data, o)[0]

    def read_uleb(self, off):
        n, s = 0, 0
        while True:
            b = self.data[off]; off += 1
            n |= (b & 0x7f) << s; s += 7
            if not (b & 0x80): break
        return n, off

    def parse(self):
        d = self.data
        self.str_off = self.u32(0x3C)
        self.type_size, self.type_off = self.u32(0x40), self.u32(0x44)
        self.proto_off = self.u32(0x4C)
        self.meth_size, self.meth_off = self.u32(0x58), self.u32(0x5C)
        self.class_size, self.class_off = self.u32(0x60), self.u32(0x64)
        self.method_ids = [
            (self.type_str(self.u16(self.meth_off + i * 8)),
             self.dstr(self.u32(self.meth_off + i * 8 + 4)),
             self.proto_str(self.u16(self.meth_off + i * 8 + 2)))
            for i in range(self.meth_size)
        ]
        self.mid_of = {t: i for i, t in enumerate(self.method_ids)}
        # class hierarchy + class_data
        self.class_super = {}
        self.class_interfaces = {}
        self.code_off_of = {}  # method_idx -> (access_flags, code_off)
        for ci in range(self.class_size):
            base = self.class_off + ci * 32
            cname = self.type_str(self.u32(base))
            sup = self.u32(base + 8)
            self.class_super[cname] = self.type_str(sup) if sup != 0xFFFFFFFF else None
            ioff = self.u32(base + 12)
            ifaces = []
            if ioff:
                for k in range(self.u32(ioff)):
                    ifaces.append(self.type_str(self.u16(ioff + 4 + k * 2)))
            self.class_interfaces[cname] = ifaces
            self._parse_class_data(self.u32(base + 24))
        self.children = defaultdict(list)
        for c, s in self.class_super.items():
            if s:
                self.children[s].append(c)
        return self

    def dstr(self, idx):
        off = self.u32(self.str_off + idx * 4)
        n, p = self.read_uleb(off)
        return self.data[p:p + n].decode('utf-8', 'replace')

    def type_str(self, tidx):
        return self.dstr(self.u32(self.type_off + tidx * 4))

    def proto_str(self, pidx):
        b = self.proto_off + pidx * 12
        po = self.u32(b + 8)
        ps = []
        if po:
            for k in range(self.u32(po)):
                ps.append(self.type_str(self.u16(po + 4 + k * 2)))
        return '(' + ''.join(ps) + ')' + self.type_str(self.u32(b + 4))

    def _parse_class_data(self, off):
        if off == 0: return
        p = off
        sf, p = self.read_uleb(p); inf, p = self.read_uleb(p)
        dm, p = self.read_uleb(p); vm_, p = self.read_uleb(p)
        for _ in range(sf): _, p = self.read_uleb(p); _, p = self.read_uleb(p)
        for _ in range(inf): _, p = self.read_uleb(p); _, p = self.read_uleb(p)
        idx = 0
        for _ in range(dm):
            diff, p = self.read_uleb(p); f, p = self.read_uleb(p); c, p = self.read_uleb(p)
            idx += diff; self.code_off_of[idx] = (f, c)
        idx = 0
        for _ in range(vm_):
            diff, p = self.read_uleb(p); f, p = self.read_uleb(p); c, p = self.read_uleb(p)
            idx += diff; self.code_off_of[idx] = (f, c)

    def code_header(self, coff):
        regs, ins, outs, tries = struct.unpack_from('<HHHH', self.data, coff)
        dbg, insc = struct.unpack_from('<II', self.data, coff + 8)
        return regs, ins, outs, tries, insc

    def _payload_len(self, coff, unit_off):
        # payload starts AT the ident unit (0x0100/0x0200/0x0300), 4-byte aligned
        # (even unit offset from insns start); a preceding 0x0000 is just nop padding.
        if unit_off % 2 != 0: return 0
        base = coff + 16 + unit_off * 2
        ident = self.u16(base)
        if ident == 0x0100:   # packed-switch: ident+size+first_key(i32)+size*i32 targets
            return 4 + 2 * self.u16(base + 2)
        if ident == 0x0200:   # sparse-switch: ident+size+size*i32 keys+size*i32 targets
            return 2 + 4 * self.u16(base + 2)
        if ident == 0x0300:   # fill-array-data: ident+width+size(u32)+data
            width = self.u16(base + 2)
            size = self.u32(base + 4)
            return 4 + (size * width + 1) // 2
        return 0

    def step_end(self, coff):
        """Walk the whole code item; return final unit position (should == insns_size)."""
        _, _, _, _, insc = self.code_header(coff)
        pos = 0
        while pos < insc:
            pl = self._payload_len(coff, pos)
            if pl and pos + pl <= insc:
                pos += pl
                continue
            op = self.u16(coff + 16 + pos * 2) & 0xff
            pos += insn_len(op)
        return pos

    def iter_insns(self, coff):
        """Yield (unit_offset, opcode, first_unit) for each real instruction."""
        _, _, _, _, insc = self.code_header(coff)
        pos = 0
        while pos < insc:
            pl = self._payload_len(coff, pos)
            if pl and pos + pl <= insc:
                pos += pl
                continue
            u0 = self.u16(coff + 16 + pos * 2)
            op = u0 & 0xff
            yield pos, op, u0
            pos += insn_len(op)

    def unit_at(self, coff, unit_off):
        return self.u16(coff + 16 + unit_off * 2)

    def chain(self, cname):
        out = []
        while cname:
            out.append(cname)
            cname = self.class_super.get(cname)
        return out

    def descendants(self, cname):
        out, stack, seen = [], list(self.children.get(cname, ())), set()
        while stack:
            x = stack.pop()
            if x in seen: continue
            seen.add(x)
            out.append(x)
            stack.extend(self.children.get(x, ()))
        return out


def load_dex(path):
    return Dex(open(path, 'rb').read()).parse()


def reachable_methods(dex, root_classes):
    """CHA reachability over defined methods. Returns set of reachable method_idx."""
    defined = set(dex.code_off_of.keys())
    # (class,name,proto) -> midx for defined methods
    def_of = {}
    for midx in defined:
        def_of[dex.method_ids[midx]] = midx

    def resolve_exact(cname, name, proto):
        for cc in dex.chain(cname):
            r = def_of.get((cc, name, proto))
            if r is not None:
                return r
        return None

    # interface implementors (transitively): iface -> set of implementing classes
    def all_ifaces(cname, seen=None):
        if seen is None: seen = set()
        for cc in dex.chain(cname):
            for iface in dex.class_interfaces.get(cc, ()):
                if iface not in seen:
                    seen.add(iface)
                    all_ifaces(iface, seen)
        return seen

    implementors = defaultdict(set)
    for cn in dex.class_super:
        for iface in all_ifaces(cn):
            implementors[iface].add(cn)

    def resolve_cha(cname, name, proto):
        out = set()
        cand = [cname] + dex.descendants(cname)
        for impl in implementors.get(cname, ()):
            cand.append(impl)
            cand.extend(dex.descendants(impl))
        for cc in cand:
            r = def_of.get((cc, name, proto))
            if r is not None:
                out.add(r)
        # inherited implementations visible from cname itself
        r = resolve_exact(cname, name, proto)
        if r is not None:
            out.add(r)
        return out

    edges = defaultdict(set)
    for midx, (flags, coff) in dex.code_off_of.items():
        if coff == 0: continue
        for unit_off, op, u0 in dex.iter_insns(coff):
            if op in INVOKE_OPS:
                tmidx = dex.unit_at(coff, unit_off + 1)
                if tmidx >= len(dex.method_ids): continue
                tc, tn, tp = dex.method_ids[tmidx]
                if op in (0x71, 0x77, 0x70, 0x76):      # static/direct (+range)
                    r = resolve_exact(tc, tn, tp)
                    if r is not None: edges[midx].add(r)
                elif op in (0x6f, 0x75):                  # super
                    r = resolve_exact(tc, tn, tp)
                    if r is not None: edges[midx].add(r)
                    edges[midx].update(resolve_cha(tc, tn, tp))
                else:                                     # virtual/interface
                    edges[midx].update(resolve_cha(tc, tn, tp))
            elif op == 0x22:                              # new-instance
                tidx = dex.unit_at(coff, unit_off + 1)
                # type_idx -> class name: unit holds type index directly
                tc = dex.type_str(tidx)
                r = def_of.get((tc, '<init>', '()V'))
                if r is not None: edges[midx].add(r)

    roots = set()
    for rc in root_classes:
        for cc in dex.chain(rc):
            for (cn, nm, pr), midx in def_of.items():
                if cn == cc:
                    roots.add(midx)
    for midx in defined:
        if dex.method_ids[midx][1] == '<clinit>':
            roots.add(midx)

    reach, stack = set(roots), list(roots)
    while stack:
        x = stack.pop()
        for y in edges.get(x, ()):
            if y not in reach:
                reach.add(y); stack.append(y)
    return reach, edges
