#!/usr/bin/env python3
"""Build the fixed original-engine APK:
- manifest: targetSdk 30->29 + requestLegacyExternalStorage (patch_apk.patch_manifest)
- classes.dex: FloatMath shims (private/classes_patched.dex)
- fresh v1 (JAR) + v2 signatures with the revival key (patch_apk helpers)

Input : private/original.apk, private/classes_patched.dex
Output: private/fort-conquer-fixed.apk   (gitignored, never published)
"""
import io, struct, sys, zipfile
from datetime import datetime
sys.path.insert(0, 'analysis')
import patch_apk as P

SRC = 'private/original.apk'
DEX = 'private/classes_patched.dex'
DST = 'private/fort-conquer-fixed.apk'


def main():
    print('[build] reading', SRC)
    zin = zipfile.ZipFile(SRC)
    new_manifest = P.patch_manifest(zin.read('AndroidManifest.xml'))
    patched_dex = open(DEX, 'rb').read()
    assert patched_dex[:4] == b'dex\n'

    key, cert = P.load_or_create_key()

    entries = []
    dex_seen = False
    for info in zin.infolist():
        if P.is_sig_entry(info.filename):
            continue
        if info.filename == 'AndroidManifest.xml':
            data = new_manifest
        elif info.filename == 'classes.dex':
            data = patched_dex
            dex_seen = True
        else:
            data = zin.read(info.filename)
        entries.append(dict(name=info.filename, data=data,
                            method=info.compress_type, date_time=info.date_time,
                            external_attr=info.external_attr))
    assert dex_seen, 'classes.dex entry not found'
    sig_entries = P.build_jar_signatures(
        [(e['name'], e['data']) for e in entries], key, cert)
    base_dt = datetime(2020, 1, 1, 0, 0, 0)
    for name, data in sig_entries.items():
        entries.append(dict(name=name, data=data, method=zipfile.ZIP_DEFLATED,
                            date_time=base_dt, external_attr=0o644 << 16))
    print(f'[build] {len(entries)} entries (incl. v1 signature files)')

    blob, cd_start = P.write_zip(entries)
    blen = P.v2_block_length(key, cert)
    eocd_off = len(blob) - 22
    block = P.build_v2_block(blob, eocd_off, cd_start, blen, key, cert)
    assert len(block) == blen, (len(block), blen)
    before, cd_and_rest = blob[:cd_start], bytearray(blob[cd_start:])
    struct.pack_into('<I', cd_and_rest, len(cd_and_rest) - 22 + 16, cd_start + blen)
    final = before + block + bytes(cd_and_rest)
    open(DST, 'wb').write(final)
    print(f'[build] wrote {DST}: {len(final)} bytes (block {blen} @ {cd_start})')

    # sanity: embedded dex == patched dex
    zf = zipfile.ZipFile(io.BytesIO(final))
    assert zf.read('classes.dex') == patched_dex, 'embedded dex mismatch'
    print('[build] embedded classes.dex matches patched dex')
    P.verify_apk(DST)
    print('[build] DONE')


if __name__ == '__main__':
    main()
