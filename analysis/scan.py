#!/usr/bin/env python3
"""Static analysis of the original Fort Conquer 1.2.4 APK (read-only)."""
import sys, zipfile
from collections import Counter
from androguard.core.apk import APK
from androguard.core.dex import DEX as DALVIKVMFormat

APK_PATH = 'analysis/fort-conquer.apk'

apk = APK(APK_PATH)
print('=== APP INFO ===')
print('package        :', apk.get_package())
print('versionName    :', apk.get_androidversion_name())
print('versionCode    :', apk.get_androidversion_code())
print('minSdkVersion  :', apk.get_min_sdk_version())
print('targetSdkVer.  :', apk.get_target_sdk_version())
print('maxSdkVersion  :', apk.get_max_sdk_version())
for f in ('is_signed_v1', 'is_signed_v2', 'is_signed_v3', 'is_signed'):
    try:
        print(f'{f:<16}:', getattr(apk, f)())
    except Exception as e:
        print(f'{f:<16}: (n/a {e})')
print('main activity  :', apk.get_main_activity())

print('\n=== PERMISSIONS (%d) ===' % len(apk.get_permissions()))
for p in sorted(apk.get_permissions()):
    print(' -', p)

print('\n=== COMPONENTS ===')
for kind in ('activities', 'services', 'receivers', 'providers'):
    items = getattr(apk, 'get_' + kind, lambda: [])() or []
    print(f'{kind}: {len(items)}')
    for i in items[:25]:
        print('   ', i)

print('\n=== APPLICATION / MANIFEST ATTRS ===')
try:
    xml = apk.get_android_manifest_xml()
    AND = '{http://schemas.android.com/apk/res/android}'
    app = xml.find('application')
    if app is not None:
        for k, v in sorted(app.attrib.items()):
            print(' app:', k.replace(AND, 'android:'), '=', v)
    for uz in xml.iter('uses-sdk'):
        print(' uses-sdk:', dict(uz.attrib))
    for feat in xml.iter('uses-feature'):
        print(' uses-feature:', dict(feat.attrib))
    for lib in xml.iter('uses-library'):
        print(' uses-library:', dict(lib.attrib))
except Exception as e:
    print('manifest xml error:', e)

print('\n=== DEX PACKAGES (top prefixes) ===')
with zipfile.ZipFile(APK_PATH) as z:
    dex_bytes = z.read('classes.dex')
d = DALVIKVMFormat(dex_bytes)
classes = [c.get_name() for c in d.get_classes()]
print('total classes:', len(classes))
pref = Counter()
for c in classes:
    parts = c.strip('L;').split('/')
    pref['/'.join(parts[:3])] += 1
for p, n in pref.most_common(35):
    print(f'  {n:5d}  {p}')

print('\n=== SUSPICIOUS STRINGS (storage / legacy) ===')
strings = d.get_strings()
keys = ['getExternalStorageDirectory', '/sdcard', 'MODE_WORLD', 'sdcard/',
        'getExternalFilesDir', 'Environment.get', 'ACTION_MEDIA', 'celebration']
hits = set()
for s in strings:
    for k in keys:
        if k in s and len(s) < 200:
            hits.add(s)
for s in sorted(hits)[:40]:
    print(' -', s)
print('total string hits:', len(hits))
