#!/usr/bin/env python3
"""Find who references FloatMath / Apache HTTP / getPackageInfo, and dump
GameActivity.onCreate callees."""
import zipfile
from androguard.misc import AnalyzeDex

zin = zipfile.ZipFile('private/original.apk')
open('private/classes_orig.dex', 'wb').write(zin.read('classes.dex'))
h, vm, dx = AnalyzeDex('private/classes_orig.dex')
print('header ok, classes:', len(vm.get_classes()))

classes = {c.get_name(): c for c in vm.get_classes()}

def insns_of(m):
    code = m.get_code()
    if code is None:
        return
    yield from code.get_bc().get_instructions()

# --- GameActivity hierarchy + onCreate dump ---
ga = classes.get('Lcom/droidhen/fortconquer/GameActivity;')
print('\n== GameActivity ==')
if ga:
    print('superclass:', ga.get_superclassname())
    for m in ga.get_methods():
        if m.get_name() == 'onCreate':
            print('--- onCreate instructions (first 90) ---')
            n = 0
            for ins in insns_of(m):
                print(f'  {ins.get_name():28s} {ins.get_operands()}')
                n += 1
                if n >= 90:
                    break

# --- xref scan ---
targets = {
    'FloatMath': 'FloatMath',
    'org/apache/http': 'org/apache/http',
    'getPackageInfo': 'getPackageInfo',
    'signatures-field': "-> signatures",
}
found = {k: [] for k in targets}
print('\n== xref scan (may take a minute) ==')
for c in vm.get_classes():
    cname = c.get_name()
    for m in c.get_methods():
        for ins in insns_of(m):
            rep = repr(ins.get_operands())
            for key, pat in targets.items():
                if pat in rep and len(found[key]) < 12:
                    found[key].append((cname, m.get_name(), ins.get_name()))
for k, v in found.items():
    print(f'\n-- {k}: {len(v)} shown')
    for cname, mname, iname in v:
        print(f'   {cname} . {mname} ({iname})')
