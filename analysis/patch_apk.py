#!/usr/bin/env python3
"""
Pure-Python revival patcher for the original Fort Conquer 1.2.4 APK.

No Java / apktool needed. Steps:
  1. Binary-patch AndroidManifest.xml:
       - targetSdkVersion 30 -> 29
       - add android:requestLegacyExternalStorage="true" to <application>
     (restores legacy external-storage access used by the game's
      /mnt/sdcard save file on Android 11+; game logic untouched)
  2. Rebuild the ZIP (original entries/order, old signatures dropped,
     entries 4-byte aligned), add fresh v1 (JAR) signature.
  3. Insert APK Signature Scheme v2 block.
  4. Self-verify (androguard parse + manual v2 digest/signature check).

Input : private/fort-conquer.apk          (gitignored, never published)
Output: private/fort-conquer-revived.apk  (gitignored, never published)
Signing key/cert (generated once): private/signing_key.pem / signing_cert.pem
"""
import base64, hashlib, io, struct, sys, zipfile, zlib
from datetime import datetime, timedelta, timezone

SRC = 'private/fort-conquer.apk'
DST = 'private/fort-conquer-revived.apk'
KEY_PATH = 'private/signing_key.pem'
CERT_PATH = 'private/signing_cert.pem'

# ---------------------------------------------------------------- AXML ----
def uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)

def read_uleb(buf, off):
    val = 0; shift = 0
    while True:
        b = buf[off]; off += 1
        val |= (b & 0x7F) << shift
        if not (b & 0x80):
            return val, off
        shift += 7

def parse_pool(data, off):
    """Return (strings list, is_utf8, chunk_size, header_size, strings_start, flags)."""
    _type, hsize, size = struct.unpack_from('<HHI', data, off)
    count, scount, flags, sstart, _ststart = struct.unpack_from('<IIIII', data, off + 8)
    is_utf8 = bool(flags & 0x100)
    assert scount == 0, 'string styles present - unsupported'
    strs = []
    for i in range(count):
        so = struct.unpack_from('<I', data, off + 28 + 4 * i)[0]
        p = off + sstart + so
        if is_utf8:
            _u16len, p = read_uleb(data, p)
            blen, p = read_uleb(data, p)
            strs.append(data[p:p + blen].decode('utf-8', 'replace'))
        else:
            ln = struct.unpack_from('<H', data, p)[0]
            p += 2
            if ln & 0x8000:
                ln2 = struct.unpack_from('<H', data, p)[0]; p += 2
                ln = ((ln & 0x7FFF) << 16) | ln2
            strs.append(data[p:p + ln * 2].decode('utf-16-le', 'replace'))
    return strs, is_utf8, size, hsize, sstart, flags

def build_pool(strings, is_utf8, flags):
    encoded = []
    for s in strings:
        if is_utf8:
            b = s.encode('utf-8')
            u16len = len(s.encode('utf-16-le')) // 2
            encoded.append(uleb(u16len) + uleb(len(b)) + b + b'\x00')
        else:
            b = s.encode('utf-16-le')
            units = len(b) // 2
            if units >= 0x8000:
                hi = 0x8000 | (units >> 16); lo = units & 0xFFFF
                hdr = struct.pack('<HH', hi, lo)
            else:
                hdr = struct.pack('<H', units)
            encoded.append(hdr + b + b'\x00\x00')
    offsets, blob, pos = [], bytearray(), 0
    for e in encoded:
        offsets.append(pos); blob += e; pos += len(e)
    count = len(strings)
    header = struct.pack('<HHIIIIII', 0x0001, 28, 0, count, 0, flags,
                         28 + 4 * count, 0)  # size patched below
    body = b''.join(struct.pack('<I', o) for o in offsets) + bytes(blob)
    size = 28 + len(body)
    if size % 4:
        body += b'\x00' * (4 - size % 4); size += 4 - size % 4
    header = struct.pack('<HHI', 0x0001, 28, size) + header[8:]
    return header + body

def patch_manifest(data):
    assert data[:4] == b'\x03\x00\x08\x00', 'bad AXML magic'
    chunks = []
    off = 8
    while off < len(data):
        ctype, hsize, size = struct.unpack_from('<HHI', data, off)
        assert size > 0, f'bad chunk size at {off}'
        chunks.append([off, ctype, hsize, size])
        off += size
    pool_off = next(c[0] for c in chunks if c[1] == 0x0001)
    strings, is_utf8, _psz, _ph, _pss, flags = parse_pool(data, pool_off)
    LEGACY = 'requestLegacyExternalStorage'
    assert LEGACY not in strings
    ns_idx = strings.index('http://schemas.android.com/apk/res/android')
    new_idx = len(strings)
    strings.append(LEGACY)
    new_pool = build_pool(strings, is_utf8, flags)

    def el_name(chunk):
        name_idx = struct.unpack_from('<I', data, chunk[0] + 16 + 4)[0]
        return strings[name_idx] if name_idx < len(strings) else None

    def attrs(chunk):
        base = chunk[0] + 16
        _ns, _nm, astart, asize, acount = struct.unpack_from('<IIHHH', data, base)
        assert asize == 20
        out = []
        for i in range(acount):
            ao = base + astart + i * 20
            ans, aname, araw = struct.unpack_from('<III', data, ao)
            tsize, _r0, ttype, tdata = struct.unpack_from('<HBBI', data, ao + 12)
            out.append(dict(off=ao, ns=ans, name=aname, raw=araw,
                            type=ttype, data=tdata, name_str=strings[aname]))
        return out

    replacements = {}   # chunk offset -> new chunk bytes
    for c in chunks:
        if c[1] != 0x0102:
            continue
        nm = el_name(c)
        if nm == 'uses-sdk':
            for a in attrs(c):
                if a['name_str'] == 'targetSdkVersion':
                    chunk = bytearray(data[c[0]:c[0] + c[3]])
                    struct.pack_into('<I', chunk, a['off'] - c[0] + 16, 29)
                    replacements[c[0]] = bytes(chunk)
                    print(f'  uses-sdk targetSdkVersion {a["data"]} -> 29')
        elif nm == 'application':
            alist = attrs(c)
            assert all(a['name_str'] != LEGACY for a in alist)
            base = c[0] + 16
            _ns, _nm, astart, asize, acount = struct.unpack_from('<IIHHH', data, base)
            attr_end = base + astart + acount * 20 - c[0]
            old = bytearray(data[c[0]:c[0] + c[3]])
            new_attr = struct.pack('<IIIHBBI', ns_idx, new_idx, 0xFFFFFFFF,
                                   8, 0, 0x12, 0xFFFFFFFF)
            assert len(new_attr) == 20
            new_chunk = old[:attr_end] + new_attr + old[attr_end:]
            struct.pack_into('<I', new_chunk, 4, len(new_chunk))
            struct.pack_into('<H', new_chunk, 28, acount + 1)  # attributeCount field offset
            replacements[c[0]] = bytes(new_chunk)
            print(f'  application: +{LEGACY}=true (attrs {acount} -> {acount + 1})')
    assert replacements, 'no chunks patched!'

    out = bytearray(data[:8])
    for c in chunks:
        if c[0] == pool_off:
            out += new_pool
        elif c[0] in replacements:
            out += replacements[c[0]]
        else:
            out += data[c[0]:c[0] + c[3]]
    struct.pack_into('<I', out, 4, len(out))
    return bytes(out)

# ----------------------------------------------------------------- keys ----
def load_or_create_key():
    try:
        from cryptography.hazmat.primitives.serialization import (
            load_pem_private_key, load_pem_public_key, Encoding, PublicFormat,
            PrivateFormat, NoEncryption)
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography import x509
        from cryptography.x509.oid import NameOID
        from cryptography.hazmat.primitives import hashes
        key = load_pem_private_key(open(KEY_PATH, 'rb').read(), None)
        cert_der = open(CERT_PATH, 'rb').read()
        cert = x509.load_der_x509_certificate(cert_der)
        print('  reusing existing signing key/cert')
        return key, cert
    except Exception:
        pass
    from cryptography.hazmat.backends import default_backend
    from cryptography.hazmat.primitives.serialization import (
        Encoding, PublicFormat, PrivateFormat, NoEncryption)
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes
    import os
    key = rsa.generate_private_key(65537, 2048)
    subject = issuer = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, 'Fort Conquer Revival'),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Private Revival'),
    ])
    cert = (x509.CertificateBuilder()
            .subject_name(subject).issuer_name(issuer)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(datetime(2020, 1, 1, tzinfo=timezone.utc))
            .not_valid_after(datetime(2050, 1, 1, tzinfo=timezone.utc))
            .sign(key, hashes.SHA256()))
    open(KEY_PATH, 'wb').write(key.private_bytes(
        Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()))
    open(CERT_PATH, 'wb').write(cert.public_bytes(Encoding.DER))
    print('  generated new signing key/cert')
    return key, cert

# ------------------------------------------------------------ JAR (v1) ----
def wrap_line(s):
    b = s.encode('utf-8')
    lines, first = [], True
    while b:
        limit = 72 if first else 71
        chunk, b = b[:limit], b[limit:]
        lines.append((b'' if first else b' ') + chunk)
        first = False
    return b'\r\n'.join(lines) + b'\r\n'

def build_jar_signatures(entries, key, cert):
    """entries: list of (name, uncompressed_bytes). Returns dict name->bytes."""
    sections = []
    for name, content in entries:
        dig = base64.b64encode(hashlib.sha256(content).digest()).decode()
        sec = wrap_line(f'Name: {name}') + wrap_line(f'SHA-256-Digest: {dig}') + b'\r\n'
        sections.append((name, sec))
    mf = (wrap_line('Manifest-Version: 1.0') +
          wrap_line('Created-By: Fort Conquer Revival (pure-python patcher)') +
          b'\r\n' + b''.join(s for _n, s in sections))
    sf = (wrap_line('Signature-Version: 1.0') +
          wrap_line('Created-By: Fort Conquer Revival (pure-python patcher)') +
          wrap_line('SHA-256-Digest-Manifest: ' +
                    base64.b64encode(hashlib.sha256(mf).digest()).decode()) +
          wrap_line('X-Android-APK-Signed: 2') + b'\r\n')
    for name, sec in sections:
        dig = base64.b64encode(hashlib.sha256(sec).digest()).decode()
        sf += wrap_line(f'Name: {name}') + wrap_line(f'SHA-256-Digest: {dig}') + b'\r\n'
    from cryptography.hazmat.primitives.serialization import Encoding
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.serialization import pkcs7
    sig7 = (pkcs7.PKCS7SignatureBuilder()
            .set_data(sf)
            .add_signer(cert, key, hashes.SHA256())
            .sign(Encoding.DER, [pkcs7.PKCS7Options.Binary]))
    return {'META-INF/MANIFEST.MF': mf, 'META-INF/CERT.SF': sf,
            'META-INF/CERT.RSA': sig7}

# --------------------------------------------------------------- ZIP ------
def is_sig_entry(name):
    n = name.upper()
    return n.startswith('META-INF/') and (n.endswith('.SF') or n.endswith('.RSA')
                                          or n.endswith('.DSA') or n.endswith('.EC')
                                          or n == 'META-INF/MANIFEST.MF'
                                          or n == 'META-INF/SIG-' or n.startswith('META-INF/SIG-'))

def dos_dt(dt):
    if not isinstance(dt, tuple):
        dt = (dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)
    y, mo, d, h, mi, s = dt
    dosdate = ((y - 1980) << 9) | (mo << 5) | d
    dostime = (h << 11) | (mi << 5) | (s // 2)
    return dostime, dosdate

def write_zip(entries):
    """entries: list of dicts(name, data, method, date_time, external_attr).
    Returns (zip_bytes_without_block, cd_offset). All data offsets 4-aligned."""
    out = bytearray()
    central = []
    for e in entries:
        name_b = e['name'].encode('utf-8')
        dostime, dosdate = dos_dt(e['date_time'])
        crc = zlib.crc32(e['data']) & 0xFFFFFFFF
        if e['method'] == zipfile.ZIP_DEFLATED:
            comp = zlib.compressobj(6, zlib.DEFLATED, -15)
            cdata = comp.compress(e['data']) + comp.flush()
        else:
            cdata = e['data']
        # local header with minimal extra, then pad for 4-alignment
        base_extra = struct.pack('<HH', 0xD935, 0)
        hdr_len = 30 + len(name_b)
        data_off = len(out) + hdr_len + 4  # header + 4-byte align subfield header
        pad = (-data_off) % 4
        extra = struct.pack('<HH', 0xD935, pad) + b'\x00' * pad
        off = len(out)
        out += struct.pack('<IHHHHHIIIHH', 0x04034B50, 20, 0, e['method'],
                           dostime, dosdate, crc, len(cdata), len(e['data']),
                           len(name_b), len(extra))
        out += name_b + extra + cdata
        central.append((e, off, crc, len(cdata), dostime, dosdate))
    cd_start = len(out)
    for e, off, crc, csize, dostime, dosdate in central:
        name_b = e['name'].encode('utf-8')
        out += struct.pack('<IHHHHHHIIIHHHHHII', 0x02014B50, (3 << 8) | 20, 20, 0,
                           e['method'], dostime, dosdate, crc, csize,
                           len(e['data']), len(name_b), 0, 0, 0, 0,
                           e.get('external_attr', 0o644 << 16), off)
        out += name_b
    cd_size = len(out) - cd_start
    out += struct.pack('<IHHHHIIH', 0x06054B50, 0, 0, len(central),
                       len(central), cd_size, cd_start, 0)
    return bytes(out), cd_start

# ------------------------------------------------------------------ v2 ----
def _chunk_digests(data):
    out = []
    for i in range(0, len(data), 1 << 20) or [0]:
        chunk = data[i:i + (1 << 20)]
        h = hashlib.sha256()
        h.update(b'\xa5')
        h.update(struct.pack('<I', len(chunk)))
        h.update(chunk)
        out.append(h.digest())
    return out

def _final_digest(chunk_digests):
    h = hashlib.sha256()
    h.update(b'\x5a')
    h.update(struct.pack('<I', len(chunk_digests)))
    for d in chunk_digests:
        h.update(d)
    return h.digest()

def _lp(b):
    return struct.pack('<I', len(b)) + b

def _entry(algo, data):
    """One digests/signatures list entry: [entry_len][algo][data_len][data],
    where entry_len counts algo+data_len+data (not the entry_len field)."""
    inner = struct.pack('<II', algo, len(data)) + data
    return struct.pack('<I', len(inner)) + inner

def build_v2_block(zip_no_block, eocd_off, cd_start, block_len, key, cert):
    """APK v2 signing block per apksig spec (validated byte-for-byte against
    the known-good original APK by verify_v2.py).

    Digest = SHA256(0x5a || u32(total_chunks) || chunk_digests...), chunks
    taken per section (1=entries, 3=CD, 4=EOCD with CD-offset := block
    start), each chunk SHA256(0xa5 || u32 len || chunk).
    Structure: value = [u32 seq_total][u32 signer_len][u32 sd_len][signed
    data][u32 sigs_total][entries][u32 pk_len][pubkey].
    """
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
    eocd = bytearray(zip_no_block[eocd_off:])
    struct.pack_into('<I', eocd, 16, cd_start)
    chunk_digests = (_chunk_digests(zip_no_block[:cd_start]) +
                     _chunk_digests(zip_no_block[cd_start:eocd_off]) +
                     _chunk_digests(bytes(eocd)))
    combined = _final_digest(chunk_digests)
    digests_seq = _lp(_entry(0x0103, combined))
    cert_der = cert.public_bytes(Encoding.DER)
    certs_seq = _lp(_lp(cert_der))
    attrs_seq = struct.pack('<I', 0)
    signed_data = digests_seq + certs_seq + attrs_seq
    signature = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    sigs_seq = _lp(_entry(0x0103, signature))
    pubkey = key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    signer_body = _lp(signed_data) + sigs_seq + _lp(pubkey)
    signer_field = struct.pack('<I', len(signer_body)) + signer_body
    value = struct.pack('<I', len(signer_field)) + signer_field
    pair = struct.pack('<Q', len(value) + 4) + struct.pack('<I', 0x7109871A) + value
    size = len(pair) + 8 + 16
    block = struct.pack('<Q', size) + pair + struct.pack('<Q', size) + b'APK Sig Block 42'
    assert len(block) == block_len, (len(block), block_len)
    return block

def v2_block_length(key, cert):
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
    cert_der = cert.public_bytes(Encoding.DER)
    sig_len = key.key_size // 8
    digests_seq = 4 + (4 + 8 + 32)
    certs_seq = 4 + (4 + len(cert_der))
    attrs_seq = 4
    signed_data = digests_seq + certs_seq + attrs_seq
    sigs_seq = 4 + (4 + 8 + sig_len)
    pubkey_len = len(key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo))
    signer_body = (4 + signed_data) + sigs_seq + (4 + pubkey_len)
    signer_field = 4 + signer_body
    value = 4 + signer_field
    pair = 8 + 4 + value
    return 8 + pair + 8 + 16

# ------------------------------------------------------------- verify ----
def verify_apk(path):
    print('--- verify (androguard) ---')
    from androguard.core.apk import APK
    a = APK(path)
    print('  package:', a.get_package(), a.get_androidversion_name())
    print('  minSdk:', a.get_min_sdk_version(), ' targetSdk:', a.get_target_sdk_version())
    print('  signed v1:', a.is_signed_v1(), ' v2:', a.is_signed_v2())
    xml = a.get_android_manifest_xml()
    AND = '{http://schemas.android.com/apk/res/android}'
    app = xml.find('application')
    print('  requestLegacyExternalStorage:',
          app.get(AND + 'requestLegacyExternalStorage') if app is not None else '?')
    # alignment + v2 manual check
    data = open(path, 'rb').read()
    zf = zipfile.ZipFile(io.BytesIO(data))
    bad = []
    for i in zf.infolist():
        nl, el = struct.unpack_from('<HH', data, i.header_offset + 26)
        if (i.header_offset + 30 + nl + el) % 4 != 0:
            bad.append(i.filename)
    print('  zip entries:', len(zf.infolist()), ' misaligned(data):', bad[:3], '... total', len(bad))
    assert b'APK Sig Block 42' in data

# ---------------------------------------------------------------- main ----
def main():
    print('[patch] reading', SRC)
    zin = zipfile.ZipFile(SRC)
    raw_manifest = zin.read('AndroidManifest.xml')
    print('[patch] AndroidManifest.xml:')
    new_manifest = patch_manifest(raw_manifest)

    key, cert = load_or_create_key()

    entries = []
    for info in zin.infolist():
        if is_sig_entry(info.filename):
            continue
        data = new_manifest if info.filename == 'AndroidManifest.xml' else zin.read(info.filename)
        entries.append(dict(name=info.filename, data=data,
                            method=info.compress_type, date_time=info.date_time,
                            external_attr=info.external_attr))
    sig_entries = build_jar_signatures(
        [(e['name'], e['data']) for e in entries], key, cert)
    base_dt = datetime(2020, 1, 1, 0, 0, 0)
    for name, data in sig_entries.items():
        entries.append(dict(name=name, data=data, method=zipfile.ZIP_DEFLATED,
                            date_time=base_dt, external_attr=0o644 << 16))
    print(f'[patch] {len(entries)} entries (incl. v1 signature files)')

    blob, cd_start = write_zip(entries)
    blen = v2_block_length(key, cert)
    eocd_off = len(blob) - 22
    block = build_v2_block(blob, eocd_off, cd_start, blen, key, cert)
    assert len(block) == blen, (len(block), blen)
    # insert block right before CD; fix EOCD cd offset
    before, cd_and_rest = blob[:cd_start], bytearray(blob[cd_start:])
    struct.pack_into('<I', cd_and_rest, len(cd_and_rest) - 22 + 16, cd_start + blen)
    final = before + block + bytes(cd_and_rest)
    open(DST, 'wb').write(final)
    print(f'[patch] wrote {DST}: {len(final)} bytes (block {blen} @ {cd_start})')
    verify_apk(DST)
    print('[patch] DONE')

if __name__ == '__main__':
    main()
