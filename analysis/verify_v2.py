#!/usr/bin/env python3
"""Independent verification of the v2 signature block in an APK.

Implements the apksig v2 spec faithfully (validated against the known-good
original APK):
- signer structure: [u32 signer_len][u32 signed_data_len][signed_data]
  [signatures list][u32 pubkey_len][pubkey]; signed_data contains
  [digests][certs][additional attributes], each a length-prefixed sequence.
- digest = SHA256(0x5a || u32(total_chunks) || concat(chunk_digests)) where
  chunk_digests cover the three protected sections (entries, CD, EOCD with
  CD-offset set to the block start), each 1 MiB chunk: SHA256(0xa5 || u32
  len || chunk).
Exit code 0 only if digest matches and signature verifies.
"""
import hashlib, struct, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import load_der_public_key

def u32(b, o): return struct.unpack_from('<I', b, o)[0]
def u64(b, o): return struct.unpack_from('<Q', b, o)[0]

def chunk_digests(sec):
    out = []
    for i in range(0, len(sec), 1 << 20) or [0]:
        ch = sec[i:i + (1 << 20)]
        h = hashlib.sha256()
        h.update(b'\xa5'); h.update(struct.pack('<I', len(ch))); h.update(ch)
        out.append(h.digest())
    return out

path = sys.argv[1] if len(sys.argv) > 1 else 'private/fort-conquer-revived.apk'
data = open(path, 'rb').read()
eocd_off = data.rfind(b'PK\x05\x06')
assert eocd_off > 0
cd_off = u32(data, eocd_off + 16)
magic_off = data.rfind(b'APK Sig Block 42', 0, cd_off)
assert magic_off > 0, 'no v2 magic'
size = u64(data, magic_off - 8)
block_start = cd_off - (size + 8)
assert u64(data, block_start) == size, 'leading/trailing size mismatch'
print(f'EOCD @{eocd_off}  CD @{cd_off}  block @{block_start}..{cd_off} size={size}')

# pairs
pairs = {}
p = block_start + 8
end_pairs = magic_off - 8
while p < end_pairs:
    plen = u64(data, p); pid = u32(data, p + 8)
    pairs[pid] = data[p + 12:p + 8 + plen]
    p += 8 + plen
v2 = pairs[0x7109871A]

# signers sequence
o = 0
seq_total = u32(v2, o); o += 4
signer_len = u32(v2, o); signer_start = o
sd_len = u32(v2, signer_start + 4); so = signer_start + 8
signed_data = v2[so:so + sd_len]; so += sd_len
sg_len = u32(v2, so); so += 4
sigs = v2[so:so + sg_len]; so += sg_len
pk_len = u32(v2, so); so += 4
pubkey_der = v2[so:so + pk_len]; so += pk_len
assert so == signer_start + signer_len + 4, f'signer consumption {so} vs != {signer_start + signer_len}'
assert signer_start + signer_len + 4 == len(v2), 'signer seq vs value length mismatch'
print(f'signer signed_data={sd_len} sigs={sg_len} pubkey={pk_len}')

# signed_data: digests, certs, additional attrs
q = 0
d_len = u32(signed_data, q); q += 4
digests = signed_data[q:q + d_len]; q += d_len
c_len = u32(signed_data, q); q += 4
certs = signed_data[q:q + c_len]; q += c_len
a_len = u32(signed_data, q); q += 4
print(f'signed_data cursor after digests+certs: {q}, attrs_len={a_len}, left={len(signed_data)-q}')
r = 0
stored = {}
while r < len(digests):
    elen = u32(digests, r); algo = u32(digests, r + 4); dlen = u32(digests, r + 8)
    stored[algo] = digests[r + 12:r + 12 + dlen]
    r += 4 + elen
print('stored digests:', {hex(k): v.hex()[:16] + '...' for k, v in stored.items()})

# recompute (section 4 with CD offset patched to block start)
eocd_adj = bytearray(data[eocd_off:])
struct.pack_into('<I', eocd_adj, 16, block_start)
all_chunks = (chunk_digests(data[:block_start]) +
              chunk_digests(data[cd_off:eocd_off]) +
              chunk_digests(bytes(eocd_adj)))
h = hashlib.sha256(); h.update(b'\x5a'); h.update(struct.pack('<I', len(all_chunks)))
for d in all_chunks:
    h.update(d)
computed = h.digest()
stored0 = stored.get(0x103)
ok_digest = computed == stored0 and len(stored0 or b'') == 32
print('digest recompute vs algo 0x103:', 'MATCH' if ok_digest else 'MISMATCH')

# signature
so = 0
s_algo = u32(sigs, so); so += 4
s_len = u32(sigs, so); so += 4
sig = sigs[so:so + s_len]
hash_algo = hashes.SHA256() if s_algo == 0x103 else hashes.SHA512()
# choose the signature entry whose algo we know; walk the full list
s_algo, algo_len, sig = None, None, None
so2 = 0
while so2 < len(sigs):
    e_len = u32(sigs, so2); a_id = u32(sigs, so2 + 4); d_len2 = u32(sigs, so2 + 8)
    if a_id in (0x103, 0x104) and sig is None:
        s_algo, algo_len, sig = a_id, e_len, sigs[so2 + 12:so2 + 12 + d_len2]
    so2 += 4 + e_len
print(f'chosen signature algo: {hex(s_algo) if s_algo else s_algo}, sig len {len(sig) if sig else 0}')
hash_algo = hashes.SHA256() if s_algo == 0x103 else hashes.SHA512()
pub = load_der_public_key(pubkey_der)
sig_ok = True
try:
    pub.verify(sig, signed_data, padding.PKCS1v15(), hash_algo)
    print(f'RSA signature over signed-data: VALID (algo {s_algo:#x})')
except Exception as e:
    print('RSA signature: INVALID ->', e)
    sig_ok = False

cert_len = u32(certs, 0)
print('embedded cert bytes:', cert_len)
print('OVERALL:', 'PASS' if ok_digest and sig_ok else 'FAIL')
sys.exit(0 if ok_digest and sig_ok else 1)
