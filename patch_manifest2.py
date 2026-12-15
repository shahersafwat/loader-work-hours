import struct, sys

def u16(b, o): return struct.unpack_from('<H', b, o)[0]
def u32(b, o): return struct.unpack_from('<I', b, o)[0]

def read_len8(b, o):
    v = b[o]; o += 1
    if v & 0x80:
        v = ((v & 0x7f) << 8) | b[o]; o += 1
    return v, o

def read_len16(b, o):
    v = u16(b, o); o += 2
    if v & 0x8000:
        v = ((v & 0x7fff) << 16) | u16(b, o); o += 2
    return v, o

def main(path, code, name):
    data = bytearray(open(path, 'rb').read())
    assert u16(data, 0) == 0x0003, 'not a binary XML manifest'
    off = 8
    pool = None
    while off < len(data):
        ctype = u16(data, off); size = u32(data, off + 4)
        if ctype == 0x0001:
            pool = (off, u16(data, off + 2), size); break
        off += size
    assert pool, 'no string pool'
    p_off, p_hdr, p_size = pool
    count = u32(data, p_off + 8)
    flags = u32(data, p_off + 16)
    strings_start = u32(data, p_off + 20)
    utf8 = bool(flags & 0x100)
    data_start = p_off + strings_start

    # decode every string exactly, keeping raw byte length semantics
    strings = []
    for i in range(count):
        o = data_start + u32(data, p_off + p_hdr + 4 * i)
        if utf8:
            n, o2 = read_len8(data, o)
            ln, o3 = read_len8(data, o2)
            s = bytes(data[o3:o3 + ln]).decode('utf-8')
            strings.append(s)
        else:
            ln, o2 = read_len16(data, o)
            s = bytes(data[o2:o2 + ln * 2]).decode('utf-16-le')
            strings.append(s)

    # find the versionName entry (same rule as patch_manifest.py)
    idx = None
    for i, s in enumerate(strings):
        if len(s) <= 6 and s.count('.') == 1 and all(c.isdigit() or c == '.' for c in s) \
                and s[0] in '789':
            idx = i; break
    assert idx is not None, 'versionName string not found'
    old = strings[idx]
    strings[idx] = name

    # rebuild the string data area
    def enc(s):
        if utf8:
            raw = s.encode('utf-8')
            chars = len(s)
            if chars > 0x7f:
                pre = bytes([0x80 | (chars >> 8), chars & 0xff])
            else:
                pre = bytes([chars])
            n = len(raw)
            if n > 0x7f:
                pre += bytes([0x80 | (n >> 8), n & 0xff])
            else:
                pre += bytes([n])
            return pre + raw + b'\x00'
        raw = s.encode('utf-16-le')
        n = len(raw) // 2
        if n > 0x7fff:
            pre = struct.pack('<HH', 0x8000 | (n >> 16), n & 0xffff)
        else:
            pre = struct.pack('<H', n)
        return pre + raw + b'\x00\x00'

    offsets = []
    blob = bytearray()
    for s in strings:
        offsets.append(len(blob))
        blob += enc(s)
    while len(blob) % 4:
        blob += b'\x00'

    new_offsets = b''.join(struct.pack('<I', o) for o in offsets)
    assert p_hdr + len(new_offsets) == strings_start, (p_hdr, len(new_offsets), strings_start)
    new_pool = bytearray()
    new_pool += struct.pack('<HHI', 0x0001, p_hdr, 0)
    new_pool += struct.pack('<IIIII', count, 0, flags, strings_start, 0)
    new_pool += new_offsets
    new_pool += blob
    struct.pack_into('<I', new_pool, 4, len(new_pool))

    data = data[:p_off] + new_pool + data[p_off + p_size:]

    # patch versionCode on the <manifest> element
    done = False
    off = p_off + len(new_pool)
    while off < len(data):
        ctype = u16(data, off); size = u32(data, off + 4)
        if ctype == 0x0102:
            name_idx = u32(data, off + 20)
            attr_start = u16(data, off + 24); attr_size = u16(data, off + 26); attr_count = u16(data, off + 28)
            if strings[name_idx] == 'manifest':
                for a in range(attr_count):
                    ao = off + 16 + attr_start + a * attr_size
                    aname = strings[u32(data, ao + 4)]
                    if aname == 'versionCode':
                        dtype = data[ao + 15]
                        if dtype != 0x10:
                            raise SystemExit('versionCode not an int attribute')
                        struct.pack_into('<I', data, ao + 16, int(code))
                        done = True
        off += size
    assert done, 'versionCode attribute not found'

    struct.pack_into('<I', data, 4, len(data))   # root chunk size = whole file
    open(path, 'wb').write(bytes(data))
    print('versionName %r -> %r (pool %d bytes -> %d), versionCode -> %d' % (old, name, p_size, len(new_pool), int(code)))

if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit('usage: patch_manifest2.py AndroidManifest.xml CODE NAME')
    main(sys.argv[1], sys.argv[2], sys.argv[3])
