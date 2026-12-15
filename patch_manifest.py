#!/usr/bin/env python3
"""Set versionCode (int) and versionName (string) inside a binary AndroidManifest.xml.

    python3 patch_manifest.py AndroidManifest.xml 90 7.9

Only the string pool and the <manifest> element are touched; nothing else in the
binary XML changes. versionName must be the same encoded length as the one in the
file (7.7 / 7.8 / 7.9 / 8.0 are all fine, 7.10 is not): the pool entry is
overwritten in place.
"""
import struct, sys

def u16(b,o): return struct.unpack_from('<H',b,o)[0]
def u32(b,o): return struct.unpack_from('<I',b,o)[0]

def read_varint(b,o):
    val=b[o]; o+=1
    if val & 0x80:
        val=((val & 0x7f)<<8) | b[o]; o+=1
    return val,o

def main(path, code, name):
    data=bytearray(open(path,'rb').read())
    assert u16(data,0)==0x0003, 'not a binary XML manifest'
    off=8; pool=None
    while off < len(data):
        ctype=u16(data,off); size=u32(data,off+4)
        if ctype==0x0001: pool=(off,u16(data,off+2),size); break
        off+=size
    assert pool, 'no string pool'
    p_off,p_hdr,p_size=pool
    count=u32(data,p_off+8); flags=u32(data,p_off+16); stringsStart=u32(data,p_off+20)
    utf8=bool(flags & 0x100)

    entries=[]
    base=p_off+stringsStart
    for i in range(count):
        o=base+u32(data,p_off+p_hdr+4*i)
        if utf8:
            _,o2=read_varint(data,o); ln,o3=read_varint(data,o2)
            entries.append((i,o3,ln,bytes(data[o3:o3+ln]).decode('utf-8','replace')))
        else:
            ln=u16(data,o); o+=2
            if ln & 0x8000:
                ln=((ln & 0x7fff)<<16)|u16(data,o); o+=2
            entries.append((i,o,ln*2,bytes(data[o:o+ln*2]).decode('utf-16-le','replace')))

    # --- versionName: overwrite the existing pool entry in place
    old=None
    for i,o,ln,s in entries:
        if s.lower().startswith('7.') or s.lower().startswith('8.') or s.lower().startswith('9.'):
            if len(s)<=6 and s.count('.')==1 and all(c.isdigit() or c=='.' for c in s):
                old=(i,o,ln,s); break
    assert old, 'versionName string not found in the pool'
    i,o,ln,cur=old
    enc=name.encode('utf-8') if utf8 else name.encode('utf-16-le')
    if len(enc)!=ln:
        raise SystemExit('versionName %r is %d bytes encoded, %r is %d; the pool entry can only be '
                         'overwritten in place, so pick a name of the same length (e.g. 7.9, 8.0)'
                         % (cur,ln,name,len(enc)))
    data[o:o+ln]=enc

    # --- versionCode: patch the typed int on the <manifest> element
    done=False
    off=p_off+p_size
    while off < len(data):
        ctype=u16(data,off); size=u32(data,off+4)
        if ctype==0x0102:
            nameIdx=u32(data,off+20)
            attrStart=u16(data,off+24); attrSize=u16(data,off+26); attrCount=u16(data,off+28)
            elname=entries[nameIdx][3]
            if elname=='manifest':
                for a in range(attrCount):
                    ao=off+16+attrStart+a*attrSize
                    aname=entries[u32(data,ao+4)][3]
                    if aname=='versionCode':
                        dtype=data[ao+15]; old_code=u32(data,ao+16)
                        if dtype!=0x10: raise SystemExit('versionCode is not an int attribute (type 0x%x)'%dtype)
                        struct.pack_into('<I',data,ao+16,int(code))
                        print('versionCode %d -> %d' % (old_code, int(code)))
                        done=True
        off+=size
    assert done, 'versionCode attribute not found'
    print('versionName %r -> %r' % (cur,name))
    open(path,'wb').write(bytes(data))

if __name__=='__main__':
    if len(sys.argv)!=4:
        raise SystemExit(__doc__)
    main(sys.argv[1],sys.argv[2],sys.argv[3])
