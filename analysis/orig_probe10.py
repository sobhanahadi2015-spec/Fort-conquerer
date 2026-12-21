#!/usr/bin/env python3
"""Probe10: verify raw stepper (0 mismatches) + CHA reachability + shim host shortlist."""
import sys
sys.path.insert(0, 'analysis')
from dexraw import load_dex, reachable_methods, INVOKE_OPS

dex = load_dex('private/classes_orig.dex')

# 1) stepper verification: every code item must step exactly to insns_size
bad = total = 0
bad_ex = []
for midx, (f, coff) in dex.code_off_of.items():
    if coff == 0: continue
    total += 1
    _, _, _, _, insc = dex.code_header(coff)
    stepped = dex.step_end(coff)
    if stepped != insc:
        bad += 1
        if len(bad_ex) < 10:
            bad_ex.append((dex.method_ids[midx], insc, stepped))
print(f'stepper: total={total} mismatch={bad}')
for e in bad_ex: print('  MISMATCH', e)

# 2) CHA reachability
MANIFEST_CLASSES = [
    'Landroidx/multidex/MultiDexApplication;',
    'Lcom/android/billingclient/api/ProxyBillingActivity;',
    'Lcom/droidhen/fortconquer/GameActivity;',
    'Lcom/google/android/gms/ads/AdActivity;',
    'Lcom/google/android/play/core/assetpacks/AssetPackExtractionService;',
    'Lcom/google/android/play/core/common/PlayCoreDialogWrapperActivity;',
    'Lcom/google/android/play/core/missingsplits/PlayCoreMissingSplitsActivity;',
]
reach, edges = reachable_methods(dex, MANIFEST_CLASSES)
print(f'reachable: {len(reach)} / defined {len(dex.code_off_of)}')

# 3) FloatMath sites via raw scan (invoke-static only expected)
fm = {i for i, (c, n, p) in enumerate(dex.method_ids) if c == 'Landroid/util/FloatMath;'}
print('FloatMath method_ids:', fm)
sites = []
for midx, (f, coff) in dex.code_off_of.items():
    if coff == 0: continue
    for unit_off, op, u0 in dex.iter_insns(coff):
        if op in INVOKE_OPS:
            tm = dex.unit_at(coff, unit_off + 1)
            if tm in fm:
                sites.append((midx, unit_off, op, tm))
print(f'FloatMath invoke sites (raw): {len(sites)}')
from collections import Counter
print('  by opcode:', Counter(hex(s[2]) for s in sites))
print('  by target:', Counter(dex.method_ids[s[3]][1] for s in sites))
print('  caller methods:', len({s[0] for s in sites}))

# 4) shim host shortlist: static (F)F, unreachable, insns>=7
print('\n== host candidates (static (F)F unreachable, insns>=7) ==')
hosts = []
for midx, (f, coff) in dex.code_off_of.items():
    if coff == 0 or midx in reach: continue
    if not (f & 0x8): continue
    cn, nm, pr = dex.method_ids[midx]
    if pr != '(F)F' or nm.startswith('<'): continue
    regs, ins, outs, tries, insc = dex.code_header(coff)
    if insc >= 7 and ins == 1:
        hosts.append((midx, cn, nm, coff, regs, ins, outs, tries, insc))
hosts.sort(key=lambda x: (x[7] != 0, x[5]))
for hrow in hosts:
    print(f'  midx={hrow[0]} {hrow[1]}->{hrow[2]}(F)F code_off={hrow[3]} regs={hrow[4]} ins={hrow[5]} outs={hrow[6]} tries={hrow[7]} insns={hrow[8]}')
print('host count:', len(hosts))

# how many direct references do hosts have from any method (raw)?
host_set = {hrow[0] for hrow in hosts}
refcount = Counter()
for midx, (f, coff) in dex.code_off_of.items():
    if coff == 0: continue
    for unit_off, op, u0 in dex.iter_insns(coff):
        if op in INVOKE_OPS:
            tm = dex.unit_at(coff, unit_off + 1)
            if tm in host_set:
                refcount[tm] += 1
print('raw reference counts for hosts:', dict(refcount))
