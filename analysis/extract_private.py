#!/usr/bin/env python3
"""Extract everything needed from the original APK into ONE private text file.

Output: private/game_data_private.txt  (gitignored — never published)
The script itself contains no proprietary data and is safe to keep in git.
"""
import logging
logging.disable(logging.CRITICAL)
import io, plistlib, zipfile, xml.etree.ElementTree as ET
from collections import Counter
from androguard.core.apk import APK
from androguard.core.dex import DEX

APK_PATH = 'private/fort-conquer.apk'
OUT = 'private/game_data_private.txt'

L = []
def w(s=''):
    L.append(str(s))

zf = zipfile.ZipFile(APK_PATH)
names = zf.namelist()
sizes = {i.filename: i.file_size for i in zf.infolist()}

w('Fort Conquer 1.2.4 — extracted private game data (from original APK)')
w('Generated locally for revival project. DO NOT PUBLISH.')
w('=' * 78)

# ---------- 1. Manifest ----------
w('\n## 1. ANDROID MANIFEST (decoded)')
try:
    apk = APK(APK_PATH)
    w(f"package={apk.get_package()} versionName={apk.get_androidversion_name()} "
      f"versionCode={apk.get_androidversion_code()} minSdk={apk.get_min_sdk_version()} "
      f"targetSdk={apk.get_target_sdk_version()}")
    w('permissions: ' + ', '.join(sorted(apk.get_permissions())))
    w(f"mainActivity={apk.get_main_activity()}")
    xml = apk.get_android_manifest_xml()
    AND = '{http://schemas.android.com/apk/res/android}'

    def clean(tag):
        return tag.replace(AND, 'android:')

    def dump(el, depth=0):
        attrs = ' '.join(f'{clean(k)}="{v}"' for k, v in el.attrib.items())
        w('  ' * depth + f'<{clean(el.tag)} {attrs}>')
        for ch in el:
            dump(ch, depth + 1)
    dump(xml)
except Exception as e:
    w('manifest error:', e)

# ---------- 2. Asset inventory ----------
w('\n## 2. ASSET INVENTORY (all files, path + size bytes)')
for n in sorted(names):
    if n.startswith('assets/'):
        w(f'{sizes[n]:>9}  {n}')

# ---------- 3. Plist sprite atlases ----------
w('\n## 3. SPRITE ATLASES (.plist inventories)')
for n in sorted(names):
    if n.endswith('.plist'):
        try:
            d = plistlib.loads(zf.read(n))
        except Exception as e:
            w(f'\n### {n}  (parse error {e})')
            continue
        meta = d.get('metadata', {})
        frames = d.get('frames', {})
        w(f'\n### {n}')
        w(f"  texture={meta.get('realTextureFileName') or meta.get('textureFileName')} "
          f"size={meta.get('size')} frames={len(frames)}")
        for fname, fd in frames.items():
            w(f"  {fname}  rect={fd.get('textureRect') or fd.get('frame')} "
              f"offset={fd.get('offset')} sourceSize={fd.get('sourceSize')} "
              f"rotated={fd.get('textureRotated')}")

# ---------- 4. Sounds ----------
w('\n## 4. SOUND FILES (assets/mfx)')
for n in sorted(names):
    if n.startswith('assets/mfx/'):
        w(f'{sizes[n]:>9}  {n}')

# ---------- 5. Dex: droidhen classes + Player save logic ----------
w('\n## 5. DEX — DROIDHEN GAME CLASSES')
dex_bytes = zf.read('classes.dex')
dex = DEX(dex_bytes)
dh_classes = []
for cls in dex.get_classes():
    cn = cls.get_name()
    if cn.startswith('Lcom/droidhen/'):
        dh_classes.append(cn)
dh_classes.sort()
w(f'total com.droidhen classes: {len(dh_classes)}')
for c in dh_classes:
    w('  ' + c)

w('\n## 5b. UNITS PACKAGE CLASSES')
for c in dh_classes:
    if '/units/' in c or c.endswith('/Player;'):
        w('  ' + c)

# Player detailed dump
w('\n## 5c. Player CLASS — methods + save-related strings')
SAVE_KEYS = ['sdcard', '/mnt', '.dat', 'save', 'Save', 'SAVE', 'profile', 'Profile',
             'pref', 'Pref', 'coin', 'Coin', 'stage', 'Stage', 'unlock']
for cls in dex.get_classes():
    if cls.get_name() != 'Lcom/droidhen/fortconquer/units/Player;':
        continue
    w(f"superclass: {cls.get_superclassname()}  interfaces: {cls.get_interfaces()}")
    for m in cls.get_methods():
        w(f"\n-- method {m.get_name()} {m.get_descriptor()}")
        code = m.get_code()
        if code is None:
            continue
        strs = []
        for ins in code.get_bc().get_instructions():
            out = ins.get_output()
            for line in out.split('\n'):
                if 'const-string' in line:
                    strs.append(line.strip())
        for s in strs:
            w('   ' + s)
    break

w('\n## 5d. Player.readFileFromSD — full disassembly')
for cls in dex.get_classes():
    if cls.get_name() != 'Lcom/droidhen/fortconquer/units/Player;':
        continue
    for m in cls.get_methods():
        if m.get_name() == 'readFileFromSD':
            w(f"{m.get_name()} {m.get_descriptor()}")
            code = m.get_code()
            if code:
                for ins in code.get_bc().get_instructions():
                    w(f"  {ins.get_name():<24} {ins.get_output()}")
    break

w('\n## 5e. ALL methods in game packages touching storage/save (name scan)')
for cls in dex.get_classes():
    cn = cls.get_name()
    if not cn.startswith('Lcom/droidhen/'):
        continue
    for m in cls.get_methods():
        mn = m.get_name().lower()
        if any(k in mn for k in ('save', 'loadfile', 'readfile', 'writefile', 'sdcard', 'external')):
            w(f'  {cn} -> {m.get_name()}{m.get_descriptor()}')

w('\n## 5f. Suspicious string constants in com.droidhen classes')
seen = set()
for cls in dex.get_classes():
    cn = cls.get_name()
    if not cn.startswith('Lcom/droidhen/'):
        continue
    for m in cls.get_methods():
        code = m.get_code()
        if code is None:
            continue
        for ins in code.get_bc().get_instructions():
            out = ins.get_output()
            if 'const-string' not in out:
                continue
            for k in SAVE_KEYS:
                if k in out and out not in seen:
                    seen.add(out)
                    w(f'  [{cn}] {out.strip()}')
                    break

# ---------- 6. Patch kit ----------
w('\n## 6. TRACK A PATCH KIT (revival on a PC with JDK + apktool + build-tools)')
w('''
OPTION A1 (fastest — manifest only, works on Android 11/12/13):
  apktool d fort-conquer.apk -o fc_patched
  # edit fc_patched/AndroidManifest.xml:
  #   1) <uses-sdk android:targetSdkVersion="30">  ->  "29"
  #   2) add to <application ...>:  android:requestLegacyExternalStorage="true"
  apktool b fc_patched -o fc_unsigned.apk
  zipalign -p 4 fc_unsigned.apk fc_aligned.apk
  keytool -genkeypair -keystore mykey.keystore -alias fc -keyalg RSA -keysize 2048 -validity 10000
  apksigner sign --ks mykey.keystore --v1-signing-enabled true \\
    --v2-signing-enabled true --v3-signing-enabled true fc_aligned.apk

OPTION A2 (clean — smali patch, keeps targetSdk 30):
  apktool d fort-conquer.apk -o fc_patched
  # 1) smali/com/droidhen/fortconquer/units/Player.smali
  #    method readFileFromSD: replace the "/mnt/sdcard/..." path base with
  #    the app files dir (getFilesDir()) — same file NAME, new base path.
  # 2) smali/org/anddev/andengine/util/FileUtils.smali
  #    method getAbsolutePathOnExternalStorage: return filesDir-based path.
  # then rebuild + zipalign + sign as in A1.

OPTIONAL: remove <activity android:name="com.google.android.gms.ads.AdActivity">
from the manifest to kill the legacy ads SDK crash risk.

NOTES:
- New signature => uninstall any existing install first.
- Save file name/format unchanged; on first run a fresh save is created
  (old /sdcard save is not migrated automatically).
- Keep the patched APK PRIVATE (personal use only).
''')

with io.open(OUT, 'w', encoding='utf-8') as f:
    f.write('\n'.join(L))
print(f'wrote {OUT}: {len(L)} lines')
