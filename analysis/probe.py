#!/usr/bin/env python3
"""Locate every use of the legacy /mnt/sdcard/ path and the save writers."""
import logging
logging.disable(logging.CRITICAL)
import zipfile
from androguard.core.dex import DEX

with zipfile.ZipFile('private/fort-conquer.apk') as z:
    dex = DEX(z.read('classes.dex'))

strings = dex.get_strings()
try:
    idx = strings.index('/mnt/sdcard/')
    print('string index of /mnt/sdcard/ :', idx)
except ValueError:
    idx = -1
    print('/mnt/sdcard/ NOT in string pool')

print('\n=== const-string sites for /mnt/sdcard/ (all classes) ===')
for cls in dex.get_classes():
    for m in cls.get_methods():
        code = m.get_code()
        if code is None:
            continue
        for ins in code.get_bc().get_instructions():
            # const-string format 21c: operands (reg, string_idx?) — output text check is robust
            if idx >= 0 and '/mnt/sdcard/' in ins.get_output():
                print(f'  {cls.get_name()} -> {m.get_name()}{m.get_descriptor()}')
                break

print('\n=== FileOutputStream.<init> call sites in com.droidhen ===')
needle = 'Ljava/io/FileOutputStream;-><init>'
for cls in dex.get_classes():
    if not cls.get_name().startswith('Lcom/droidhen/'):
        continue
    for m in cls.get_methods():
        code = m.get_code()
        if code is None:
            continue
        for ins in code.get_bc().get_instructions():
            if needle in ins.get_output():
                print(f'  {cls.get_name()} -> {m.get_name()}{m.get_descriptor()}')
                break

print('\n=== Player.save* disassembly ===')
for cls in dex.get_classes():
    if cls.get_name() != 'Lcom/droidhen/fortconquer/units/Player;':
        continue
    for m in cls.get_methods():
        if m.get_name() in ('saveCardRecord', 'saveChosenCard', 'saveGoodsList'):
            print(f'\n-- {m.get_name()}{m.get_descriptor()}')
            code = m.get_code()
            if code:
                for ins in code.get_bc().get_instructions():
                    print(f'  {ins.get_name():<24} {ins.get_output()}')
    break
