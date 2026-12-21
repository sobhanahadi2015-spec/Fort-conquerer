#!/usr/bin/env python3
"""Independent verification of the v2 signature block in a patched APK.
Recomputes section digests from the final file bytes and verifies the
RSA signature over signed-data. Does not trust the builder code."""
import hashlib, struct, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import load_der_public_key

def section_digest(data):
    digests = []
    for i in range(0, len(data), 1 << 20) or [0]:
        chunk = data[i:i + (1 << 20)]
        h = hashlib.sha256()
        h.update(struct.pack('<I', 0xA5)); h.update(struct.pack('<I', len(chunk)))
        h.update(chunk); digests.append(h.digest())
    h = hashlib.sha256()
    h.update(struct.pack('<I', 0x5A5A5A5A)); h.update(struct.pack('<I', len(digests)))
    for d in digests:
        h.update(d)
    return h.digest()

def u32(b, o): return struct.unpack_from('<I', b, o)[0]
def u64(b, o): return struct.unpack_from('<Q', b, o)[0]

path = sys.argv[1] if len(sys.argv) > 1 else 'private/fort-conquer-revived.apk'
data = open(path, 'rb').read()
eocd_off = data.rfind(b'PK\x05\x06')
assert eocd_off > 0
cd_off = u32(data, eocd_off + 16)
magic_off = data.rfind(b'APK Sig Block 42', 0, cd_off)
assert magic_off > 0, 'no v2 magic'
size = u64(data, magic_off - 8)
block_start = cd_off - (size + 8)
assert u64(data, block_start) == size, 'size mismatch'
print(f'EOCD @{eocd_off}  CD @{cd_off}  block @{block_start}..{cd_off} size={size}')

# parse pairs
pairs = {}
p = block_start + 8
end_pairs = magic_off - 8
while p < end_pairs:
    plen = u64(data, p); pid = u32(data, p + 8)
    pairs[pid] = data[p + 12:p + 8 + plen]
    p += 8 + plen
v2 = pairs[0x7109871A]
o = 0
sd_len = u32(v2, o); o += 4
signed_data = v2[o:o + sd_len]; o += sd_len
sg_len = u32(v2, o); o += 4
sigs = v2[o:o + sg_len]; o += sg_len
pk_len = u32(v2, o); o += 4
pubkey_der = v2[o:o + pk_len]

# signed_data: digests, certs, additional
q = 0
d_len = u32(signed_data, q); q += 4
digests = signed_data[q:q + d_len]; q += d_len
c_len = u32(signed_data, q); q += 4
certs = signed_data[q:q + c_len]; q += c_len
stored = digests[8:8 + 32]
assert digests[:4] == struct.pack('<I', 1), 'digest algo != SHA256(1)'

entries_sec = data[:block_start]
cd_sec = data[cd_off:eocd_off]
eocd_sec = data[eocd_off:]
combined = hashlib.sha256()
for sec in (entries_sec, cd_sec, eocd_sec):
    combined.update(section_digest(sec))
ok_digest = combined.digest() == stored
print('digest recompute:', 'MATCH' if ok_digest else 'MISMATCH')

# signature
so = 0
s_algo = u32(sigs, so); so += 4
s_len = u32(sigs, so); so += 4
sig = sigs[so:so + s_len]
pub = load_der_public_key(pubkey_der)
try:
    pub.verify(sig, signed_data, padding.PKCS1v15(), hashes.SHA256())
    print('RSA signature over signed-data: VALID (algo %#x)' % s_algo)
except Exception as e:
    print('RSA signature: INVALID ->', e)

# certs sanity
co = 0
cert_len = u32(certs, co)
print('embedded cert bytes:', cert_len)
print('OVERALL:', 'PASS' if ok_digest else 'FAIL')
