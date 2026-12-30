# صورة 29 ديسمبر من المصدر الثاني بنفس شبكة البلاطة → ملفات محلية
import sys,os,json,io,time,urllib.request,urllib.error
sys.path.insert(0,'core/tools/fayd')
import cdse,s2,numpy as np,rasterio
from rasterio.windows import Window
from rasterio.warp import transform_bounds
B=[37.75,23.25,39.0,24.5];DAY='2026-12-29'
its=s2.search(B,'2026-12-10T00:00:00Z/2026-12-21T23:59:59Z',60);seen={}
for i in its:seen.setdefault(s2.tile_of(i),i)
EV='''//VERSION=3
function setup(){return{input:[{bands:["B04","B08","SCL","dataMask"],units:["DN","DN","DN","DN"]}],output:{bands:3,sampleType:"UINT16"}}}
function evaluatePixel(s){return s.dataMask?[s.B04,s.B08,s.SCL]:[0,0,0]}'''
os.makedirs('n29',exist_ok=True);n=0;out=[]
for t,it in sorted(seen.items()):
    h=it['assets']['B04']['href']
    with rasterio.open(h+'?'+s2.token(h)) as R:tr,crs,H,W=R.transform,R.crs,R.height,R.width
    A=np.zeros((3,H,W),'uint16');S=1830
    for r in range(0,H,S):
        for c in range(0,W,S):
            x0,y1=tr*(c,r);x1,y0=tr*(c+S,r+S);g=transform_bounds(crs,'EPSG:4326',x0,y0,x1,y1)
            if g[0]>B[2]+.02 or g[2]<B[0]-.02 or g[1]>B[3]+.02 or g[3]<B[1]-.02:continue
            q={"input":{"bounds":{"bbox":[x0,y0,x1,y1],"properties":{"crs":f"http://www.opengis.net/def/crs/EPSG/0/{crs.to_epsg()}"}},"data":[{"type":"sentinel-2-l2a","dataFilter":{"timeRange":{"from":DAY+"T00:00:00Z","to":DAY+"T23:59:59Z"}}}]},"output":{"width":S,"height":S,"responses":[{"identifier":"default","format":{"type":"image/tiff"}}]},"evalscript":EV}
            for k in range(6):
                try:
                    rq=urllib.request.Request("https://sh.dataspace.copernicus.eu/api/v1/process",data=json.dumps(q).encode(),headers={"content-type":"application/json","accept":"image/tiff","authorization":"Bearer "+cdse.token()})
                    b=urllib.request.urlopen(rq,timeout=180).read();break
                except urllib.error.HTTPError as e:
                    print('http',e.code,e.read()[:200]);time.sleep(12*(k+1))
                except Exception as e:print(str(e)[:100]);time.sleep(6)
            else:raise SystemExit('fail')
            n+=1
            with rasterio.open(io.BytesIO(b)) as X:A[:,r:r+S,c:c+S]=X.read()[:3]
    cov=float((A[0]>0).mean());ok=float(np.isin(A[2],(4,5)).mean());print('tile',t,'cover',round(cov,2),'clear',round(ok,2),'req',n,flush=True)
    if ok<.01:continue
    f=[os.path.abspath(f'n29/{t}_{b}.tif') for b in('B04','B08','SCL')]
    for k,p in enumerate(f):
        a=A[k] if k<2 else A[2][::2,::2]
        with rasterio.open(p,'w',driver='GTiff',height=a.shape[0],width=a.shape[1],count=1,dtype='uint16',crs=crs,transform=tr if k<2 else tr*tr.scale(2),compress='deflate',tiled=True) as O:O.write(a,1)
    out.append({"id":"local_"+t,"properties":{"datetime":DAY+"T08:02:39Z","s2:mgrs_tile":t,"s2:processing_baseline":"00.00","eo:cloud_cover":5},"assets":{b:{"href":"n29/"+os.path.basename(p)} for b,p in zip(("B04","B08","SCL"),f)}})
json.dump(out,open('n29/items.json','w'))
