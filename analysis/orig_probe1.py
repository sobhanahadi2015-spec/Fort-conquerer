#!/usr/bin/env python3
"""Diagnose original APK launch crash: startup path + crash-prone refs."""
import zipfile
from androguard.core.apk import APK
from androguard.misc import AnalyzeDex

APK_PATH = 'private/original.apk'
a = APK(APK_PATH)
print('== manifest ==')
print('main activity:', a.get_main_activity())
print('activities:', a.get_activities())
print('application class:', a.get_attribute_value('application', 'name'))
print('targetSdk:', a.get_target_sdk_version(), 'minSdk:', a.get_min_sdk_version())

zin = zipfile.ZipFile(APK_PATH)
dex_bytes = zin.read('classes.dex')
print('dex bytes:', len(dex_bytes))

print('\n== substring hunts in classes.dex ==')
for pat in [b'FloatMath', b'org/apache/http', b'GET_SIGNATURES', b'goldfish',
            b'killProcess', b'System;->exit', b'emulator', b'EVOC_PUB',
            b'android/util/FloatMath', b'getPackageInfo', b'signatures',
            b'http://', b'/mnt/sdcard', b'checkSignatures']:
    print(f'{pat.decode():24s} count={dex_bytes.count(pat)}')

h, vm, dx = AnalyzeDex(dex_bytes)
classes = {c.get_name(): c for c in vm.get_classes()}
print('\ntotal classes:', len(classes))

def show_oncreate(cls_name, max_ins=60):
    c = classes.get(cls_name)
    print(f'\n== {cls_name} ==')
    if c is None:
        print('  NOT FOUND'); return
    print('  superclass:', c.get_superclass_name())
    for m in c.get_methods():
        if m.get_name() == 'onCreate':
            code = m.get_code()
            if code is None:
                print('  onCreate: no code'); continue
            print(f'  onCreate descriptor: {m.get_descriptor()}')
            n = 0
            for ins in code.get_bc().get_instructions():
                nm = ins.get_name()
                try:
                    ops = ins.get_operands()
                except Exception:
                    ops = []
                desc = ''
                for t, v in ops:
                    # method ref operand: resolve to Class->name
                    try:
                        desc += f' {v.get_class_name()}->{v.get_name()}'
                    except Exception:
                        pass
                if nm.startswith('invoke') or nm.startswith('const-string') or 'new-instance' in nm or 'check-cast' in nm:
                    print(f'    {nm}{desc}')
                    n += 1
                    if n >= max_ins:
                        print('    ... (truncated)'); break
            return
    print('  no onCreate method')

main = a.get_main_activity()
show_oncreate('L' + main.replace('.', '/') + ';')
# splash-ish activities too
for act in a.get_activities():
    if 'splash' in act.lower() or 'logo' in act.lower() or 'welcome' in act.lower() or 'start' in act.lower():
        show_oncreate('L' + act.replace('.', '/') + ';')
