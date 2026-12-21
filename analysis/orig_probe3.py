#!/usr/bin/env python3
"""Probe startup crash suspects: FloatMath usage, DeviceHelper, UMeng, load chain."""
from androguard.misc import AnalyzeDex

h, vm, dx = AnalyzeDex('private/classes_orig.dex')
classes = {c.get_name(): c for c in vm.get_classes()}

def dump(cls_name, meth_name, max_ins=110):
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
            if nm.startswith(('invoke', 'const-string', 'new-instance', 'check-cast', 'sget', 'sput', ' iget', 'iput')) or nm in ('return-void', 'return-object', 'throw'):
                desc = ''
                for _op in ins.get_operands():
                    v = _op[-1]
                    try:
                        desc += f' {v.get_class_name()}->{v.get_name()}'
                    except Exception:
                        s = str(v)
                        if len(s) < 90:
                            desc += f' {s}'
                print(f'  {nm:24s}{desc}')
                n += 1
                if n >= max_ins:
                    print('  ... truncated'); break
        return
    print('  method not found')

# 1) exact FloatMath methods referenced in DEX
fm = set()
fm_callers = set()
for c in vm.get_classes():
    for m in c.get_methods():
        code = m.get_code()
        if code is None: continue
        for ins in code.get_bc().get_instructions():
            for _op in ins.get_operands():
                v = _op[-1]
                try:
                    cn = v.get_class_name()
                except Exception:
                    continue
                if cn == 'Landroid/util/FloatMath;':
                    fm.add(f"{v.get_name()}{m.get_descriptor() if False else ''} :: {v}")
                    fm_callers.add((c.get_name(), m.get_name()))
print('== FloatMath method refs ==')
for x in sorted(fm):
    print('  ', x)
print('  callers:', len(fm_callers))
for cname, mname in sorted(fm_callers)[:25]:
    print('   ', cname, mname)

# 2) startup chain
dump('Lcom/droidhen/fortconquer/DroidhenGameActivity;', 'onCreate')
dump('Lcom/droidhen/fortconquer/GameActivity;', 'onLoadResources')
dump('Lcom/droidhen/fortconquer/GameActivity;', 'loadPrefs')
dump('Lcom/droidhen/framework/DeviceHelper;', 'init')
dump('Lcom/droidhen/fortconquer/UMengHelper;', 'init')
