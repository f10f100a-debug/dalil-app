"""قارئ PMTiles v3 + فك MVT بسيط (بدون مكتبات) — لطبقة الرمال في spring_shrubs.py"""
import struct, gzip, math, sys
def uv(b,i):
    r=s=0
    while True:
        x=b[i];i+=1;r|=(x&0x7f)<<s;s+=7
        if x<0x80:return r,i
class PM:
    def __init__(s,f):
        s.f=open(f,'rb');h=s.f.read(127);
        (s.rdo,s.rdl,s.mo,s.ml,s.ldo,s.ldl,s.tdo,s.tdl)=struct.unpack('<8Q',h[8:72])
        s.ic=h[97];s.tc=h[98]
    def rd(s,o,l):s.f.seek(o);return s.f.read(l)
    def dz(s,b,c): return gzip.decompress(b) if c==2 else b
    def dirp(s,b):
        b=s.dz(b,s.ic);n,i=uv(b,0);ids=[];last=0
        for _ in range(n):d,i=uv(b,i);last+=d;ids.append(last)
        rl=[];ln=[];of=[]
        for _ in range(n):x,i=uv(b,i);rl.append(x)
        for _ in range(n):x,i=uv(b,i);ln.append(x)
        for k in range(n):
            x,i=uv(b,i)
            of.append(of[-1]+ln[k-1] if x==0 and k>0 else x-1)
        return list(zip(ids,rl,ln,of))
    def get(s,z,x,y):
        tid=s.zxy(z,x,y);o,l=s.rdo,s.rdl
        for _ in range(4):
            es=s.dirp(s.rd(o,l));best=None
            for e in es:
                if e[0]<=tid:best=e
                else:break
            if not best:return None
            i,rl,ln,of=best
            if rl==0: o,l=s.ldo+of,ln;continue
            if tid<i+rl: return s.dz(s.rd(s.tdo+of,ln),s.tc)
            return None
    def zxy(s,z,x,y):
        acc=sum(4**t for t in range(z));n=2**z;d=0;rx=ry=0;tx,ty=x,y;sz=n//2
        # hilbert
        t=0;xx,yy=x,y;si=n//2
        while si>0:
            rx=1 if (xx&si)>0 else 0;ry=1 if (yy&si)>0 else 0
            d+=si*si*((3*rx)^ry)
            if ry==0:
                if rx==1:xx=si-1-xx;yy=si-1-yy
                xx,yy=yy,xx
            si//=2
        return acc+d
def pb(b):
    i=0;out=[]
    while i<len(b):
        k,i=uv(b,i);f,w=k>>3,k&7
        if w==0:v,i=uv(b,i)
        elif w==2:l,i=uv(b,i);v=b[i:i+l];i+=l
        elif w==5:v=b[i:i+4];i+=4
        elif w==1:v=b[i:i+8];i+=8
        out.append((f,w,v))
    return out
def layers(t):
    R={}
    for f,w,v in pb(t):
        if f!=3:continue
        name=None;keys=[];vals=[];feats=[]
        for g,ww,vv in pb(v):
            if g==1:name=vv.decode()
            elif g==3:keys.append(vv.decode())
            elif g==4:
                val=None
                for h,_,x in pb(vv):
                    if h==1:val=x.decode()
                    else: val=x
                vals.append(val)
            elif g==2:feats.append(vv)
        FS=[]
        for ft in feats:
            tags=[];geom=None
            for g,ww,vv in pb(ft):
                if g==2:
                    j=0;tags=[]
                    while j<len(vv):a,j=uv(vv,j);tags.append(a)
                if g==4:
                    j=0;geom=[]
                    while j<len(vv):a,j=uv(vv,j);geom.append(a)
            p={keys[tags[k]]:vals[tags[k+1]] for k in range(0,len(tags),2)}
            if geom and len(geom)>=3: p['_xy']=((geom[1]>>1)^-(geom[1]&1),(geom[2]>>1)^-(geom[2]&1))
            FS.append(p)
        R[name]=FS
    return R

def polys(t, lname):
    """مضلعات طبقة من بلاطة MVT: [(حلقات بإحداثيات البلاطة, extent)]"""
    out = []
    for f, w, v in pb(t):
        if f != 3: continue
        name = None; extent = 4096; fs = []
        for g, ww, vv in pb(v):
            if g == 1: name = vv.decode()
            elif g == 5: extent = vv
            elif g == 2: fs.append(vv)
        if name != lname: continue
        for ft in fs:
            geom = []
            for g, ww, vv in pb(ft):
                if g == 4:
                    j = 0
                    while j < len(vv): a, j = uv(vv, j); geom.append(a)
            rings = []; x = y = 0; i = 0; cur = None
            while i < len(geom):
                cmd = geom[i] & 7; cnt = geom[i] >> 3; i += 1
                if cmd == 7:
                    if cur: rings.append(cur); cur = None
                    continue
                for _ in range(cnt):
                    dx = (geom[i] >> 1) ^ -(geom[i] & 1); dy = (geom[i + 1] >> 1) ^ -(geom[i + 1] & 1); i += 2; x += dx; y += dy
                    if cmd == 1:
                        if cur: rings.append(cur)
                        cur = [(x, y)]
                    else: cur.append((x, y))
            if cur: rings.append(cur)
            out.append((rings, extent))
    return out
