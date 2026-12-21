#!/usr/bin/env python3
"""Find who calls legacy external-storage APIs (storage-crash diagnosis)."""
import logging
logging.disable(logging.CRITICAL)
import zipfile
from androguard.core.dex import DEX

with zipfile.ZipFile('analysis/fort-conquer.apk') as z:
    dex_bytes = z.read('classes.dex')
d = DEX(dex_bytes)

targets = ['getExternalStorageDirectory', '/mnt/sdcard', 'MODE_WORLD']
hits = []
for cls in d.get_classes():
    cname = cls.get_name()
    for m in cls.get_methods():
        code = m.get_code()
        if code is None:
            continue
        for ins in code.get_bc().get_instructions():
            out = ins.get_output()
            for t in targets:
                if t in out:
                    hits.append((cname, m.get_name(), t))
                    break

print('=== legacy storage call sites ===')
seen = set()
for c, m, t in hits:
    key = (c, m, t)
    if key in seen:
        continue
    seen.add(key)
    print(f'{c} -> {m}  [{t}]')
print('total unique call sites:', len(seen))

# GameActivity superclass
for cls in d.get_classes():
    if cls.get_name() == 'Lcom/droidhen/fortconquer/GameActivity;':
        print('\nGameActivity superclass:', cls.get_superclassname())
        break
