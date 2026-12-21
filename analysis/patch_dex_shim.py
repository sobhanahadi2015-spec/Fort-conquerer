#!/usr/bin/env python3
"""Patch classes_orig.dex: replace android.util.FloatMath (removed in Android API 23)
with (F)F shims hosted on dead static methods, calling java.lang.Math (D)D.

Shim (static (F)F, param register p = regs-1, regs bumped to >=3):
  float-to-double p,p        0x89 | p<<8 | p<<12
  invoke-static {p} Math.x   0x1071, math_midx, p        (35c: argc in bits12-15)
  move-result-wide p         0x0b | p<<8
  double-to-float p,p        0x8c | p<<8 | p<<12
  return p                   0x0f | p<<8
All opcodes calibrated empirically against the original DEX (orig_probe8/9).

Input : private/classes_orig.dex
Output: private/classes_patched.dex
"""
import hashlib, struct, sys, zlib
sys.path.insert(0, 'analysis')
from dexraw import Dex, reachable_methods, INVOKE_OPS

SRC = 'private/classes_orig.dex'
DST = 'private/classes_patched.dex'

# FloatMath op -> host method_idx (dead static (F)F in Ease* classes, CHA-verified unreachable)
HOSTS = {
    'sqrt': 41127,   # EaseExponentialIn.getValue
    'sin': 41134,    # EaseExponentialOut.getValue
    'cos': 41079,    # EaseBackOut.getValue
    'ceil': 41072,   # EaseBackIn.getValue
    'floor': 41090,  # EaseBounceOut.getValue
}

MANIFEST_CLASSES = [
    'Landroidx/multidex/MultiDexApplication;',
    'Lcom/android/billingclient/api/ProxyBillingActivity;',
    'Lcom/droidhen/fortconquer/GameActivity;',
    'Lcom/google/android/gms/ads/AdActivity;',
    'Lcom/google/android/play/core/assetpacks/AssetPackExtractionService;',
    'Lcom/google/android/play/core/common/PlayCoreDialogWrapperActivity;',
    'Lcom/google/android/play/core/missingsplits/PlayCoreMissingSplitsActivity;',
]


def main():
    orig = open(SRC, 'rb').read()
    dex = Dex(orig).parse()
    data = bytearray(orig)

    def w16(off, v): struct.pack_into('<H', data, off, v)
    def w32(off, v): struct.pack_into('<I', data, off, v)

    # --- verify hosts ---
    reach, _ = reachable_methods(dex, MANIFEST_CLASSES)
    math_midx = {}
    for op_name in HOSTS:
        midx = HOSTS[op_name]
        flags, coff = dex.code_off_of[midx]
        cn, nm, pr = dex.method_ids[midx]
        regs, ins, outs, tries, insc = dex.code_header(coff)
        assert pr == '(F)F', (op_name, pr)
        assert flags & 0x8, (op_name, 'not static')
        assert flags & 0x1, (op_name, 'not public')
        assert ins == 1 and insc >= 8 and tries == 0, (op_name, regs, ins, outs, tries, insc)
        assert midx not in reach, (op_name, 'host reachable!')
        mm = dex.mid_of.get(('Ljava/lang/Math;', op_name, '(D)D'))
        assert mm is not None, op_name
        math_midx[op_name] = mm
        print(f'host {op_name}: midx={midx} {cn}->{nm}{pr} coff={coff} regs={regs} insns={insc} -> Math idx={mm}')

    # --- write shims into host code items ---
    for op_name, midx in HOSTS.items():
        _, coff = dex.code_off_of[midx]
        regs, ins, outs, tries, insc = dex.code_header(coff)
        R = max(regs, 3)
        p = R - 1
        # param is the LAST register (ins_size=1): copy to scratch v0 first,
        # because the wide double needs v0,v1 (in-place conversion would run
        # off the end of the register file -> VerifyError, v1 shim bug).
        units = [
            0x01 | (p << 12),              # move v0, p
            0x89,                          # float-to-double v0,v0
            0x71 | (1 << 12),              # invoke-static argc=1, G=0
            math_midx[op_name],
            0,                             # C=v0
            0x0b,                          # move-result-wide v0
            0x8c,                          # double-to-float v0,v0
            0x0f,                          # return v0
        ]
        w16(coff + 0, R)
        w16(coff + 2, ins)                 # ins_size unchanged (=1)
        w16(coff + 4, max(outs, 2))
        w16(coff + 6, 0)                   # tries_size = 0 (already 0)
        w32(coff + 8, 0)                   # debug_info_off = 0
        # insns_size UNCHANGED: pad remainder with nops after the returning shim
        # (keeps file layout identical; some parsers walk code items sequentially)
        for i in range(insc):
            w16(coff + 16 + i * 2, units[i] if i < len(units) else 0x0000)
        print(f'  shim {op_name}: R={R} p={p} units=' + ' '.join(f'{u:04x}' for u in units))

    # --- redirect FloatMath call sites ---
    fm_to_host = {}
    for i, (c, n, p) in enumerate(dex.method_ids):
        if c == 'Landroid/util/FloatMath;':
            fm_to_host[i] = HOSTS[n]
    assert len(fm_to_host) == 5, fm_to_host
    n_sites = 0
    for midx, (flags, coff) in dex.code_off_of.items():
        if coff == 0: continue
        for unit_off, op, u0 in dex.iter_insns(coff):
            if op not in INVOKE_OPS: continue
            tm = dex.unit_at(coff, unit_off + 1)
            if tm in fm_to_host:
                assert op == 0x71, (dex.method_ids[midx], hex(op))
                pos = coff + 16 + (unit_off + 1) * 2
                assert struct.unpack_from('<H', data, pos)[0] == tm
                w16(pos, fm_to_host[tm])
                n_sites += 1
    print(f'redirected {n_sites} FloatMath call sites')
    assert n_sites == 28, n_sites

    # --- neutralize Apache-HTTP background threads (org.apache.http.legacy is
    # not on the bootclasspath for targetSdk>=28; these post to long-dead
    # servers. First insn pattern: `new DefaultHttpClient` -> NoClassDefFoundError
    # -> uncaught in thread -> process death. DiscountManager one fires from
    # GameActivity.onCreate.) ---
    NEUTRALIZE = [
        ('Lcom/droidhen/fortconquer/kits/DiscountManager$NetworkService;', 'run', '()V'),
        ('Lcom/droidhen/fortconquer/kits/ArenaAgent$NetworkService;', 'run', '()V'),
        ('Lorg/anddev/andengine/util/levelstats/LevelStatsDBConnector$1;', 'run', '()V'),
    ]
    for cn, nm, pr in NEUTRALIZE:
        midx = dex.mid_of[(cn, nm, pr)]
        flags, coff = dex.code_off_of[midx]
        assert coff, (cn, nm)
        _, _, _, _, insc = dex.code_header(coff)
        w16(coff + 16, 0x000e)             # return-void
        for i in range(1, insc):
            w16(coff + 16 + i * 2, 0x0000) # nop-fill the rest
        w32(coff + 8, 0)                   # debug_info_off = 0
        print(f'neutralized {cn}->{nm}{pr} (insns={insc})')

    # --- dex header signature + checksum ---
    sig = hashlib.sha1(bytes(data[32:])).digest()
    data[12:32] = sig
    w32(8, zlib.adler32(bytes(data[12:])) & 0xFFFFFFFF)

    open(DST, 'wb').write(bytes(data))
    print(f'wrote {DST}: {len(data)} bytes')

    # --- self-verify ---
    dex2 = Dex(bytes(data)).parse()
    bad = 0
    for midx, (f, coff) in dex2.code_off_of.items():
        if coff == 0: continue
        if dex2.step_end(coff) != dex2.code_header(coff)[4]:
            bad += 1
    print(f'self-verify stepper mismatches: {bad}')
    assert bad == 0
    left = 0
    for midx, (f, coff) in dex2.code_off_of.items():
        if coff == 0: continue
        for unit_off, op, u0 in dex2.iter_insns(coff):
            if op in INVOKE_OPS and dex2.unit_at(coff, unit_off + 1) in fm_to_host:
                left += 1
    print(f'self-verify FloatMath invokes remaining: {left}')
    assert left == 0
    changed = sum(1 for a, b in zip(orig, data) if a != b)
    for cn, nm, pr in NEUTRALIZE:
        pass
    print(f'changed bytes: {changed}')
    print('PATCH OK')


if __name__ == '__main__':
    main()
