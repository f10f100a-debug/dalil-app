# حد المسح: تدريج منقّط من الجديد للمنشور على 0.12° عند الشرق (39E) والشمال (24.5N)، عشان ما يبان خط
import sys,os,numpy as np
from PIL import Image
new,prev=sys.argv[1:3];z=lambda t:(lambda u:u*u*(3-2*u))(np.clip(t,0,1));W=.12
rs=np.random.RandomState(7)
def ld(f):return np.array(Image.open(f).convert('RGBA')) if os.path.exists(f) else np.zeros((1250,1250,4),'uint8')
E=[(a,38.75) for a in(23.25,23.5,23.75,24.0,24.25)]+[(24.25,b) for b in(37.75,38.0,38.25,38.5)]
for a,b in E:
    f=f'{a:.2f}_{b:.2f}.png';N=ld(f'{new}/{f}')
    if not os.path.exists(f'{new}/{f}'):print('no new',f);continue
    P=ld(f'{prev}/{f}');lon=b+(np.arange(1250)+.5)*.0002;lat=a+.25-(np.arange(1250)+.5)*.0002
    k=np.ones((1250,1250))
    if b==38.75:k=np.minimum(k,z((39-lon)/W)[None,:])
    if a==24.25:k=np.minimum(k,z((24.5-lat)/W)[:,None])
    # حبيبات 3×3 عشان تبقى بقع مو تشويش
    n=np.repeat(np.repeat(rs.rand(417,417),3,0),3,1)[:1250,:1250]
    m=n>=k;N[m]=P[m];Image.fromarray(N).save(f'{new}/{f}',optimize=True);print(f,'from published',round(float(m.mean()),2))
