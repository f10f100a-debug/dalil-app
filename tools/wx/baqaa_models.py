# أداة داخلية: أي نموذج طقس يمسك برودة الليل في بقعاء والبر حولها؟ مقارنة بقراءات أبو مالك (آيفون/حساس سيارة) ورصد مطار حائل
import json,sys,urllib.request,urllib.parse,datetime as dt
MODELS=['best_match','ecmwf_ifs025','ecmwf_ifs','ecmwf_aifs025','gfs_seamless','icon_seamless','ukmo_seamless','meteofrance_seamless','gem_seamless','jma_seamless']
PTS={'بقعاء':(27.889,42.408),'بر شمال بقعاء':(28.03,42.39),'بر غرب بقعاء':(27.86,42.22),'مطار حائل':(27.438,41.686)}
OBS=[('2026-12-08T23:00','بقعاء',7.0,'آيفون + حساس السيارة 10:56م'),('2026-12-11T07:00','بقعاء',1.0,'آيفون 7:01ص'),('2026-12-11T14:00','بقعاء',16.0,'آيفون 2:09م')]
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'dalil-wx/1'}),timeout=60) as r: return json.load(r)
out=[]
def p(*a):
    s=' '.join(str(x) for x in a);print(s);out.append(s)
data={}
for name,(la,lo) in PTS.items():
    q=urllib.parse.urlencode({'latitude':la,'longitude':lo,'hourly':'temperature_2m','models':','.join(MODELS),'start_date':'2026-12-07','end_date':'2026-12-11','timezone':'Asia/Riyadh'})
    try: d=get('https://historical-forecast-api.open-meteo.com/v1/forecast?'+q)
    except Exception as e: p('ERR',name,e);continue
    data[name]=d
# رصد مطار حائل (OEHL) بالساعة
try:
    q=urllib.parse.urlencode({'station':'OEHL','data':'tmpc','year1':2026,'month1':12,'day1':7,'year2':2026,'month2':12,'day2':12,'tz':'Asia/Riyadh','format':'onlycomma','latlon':'no','missing':'M','trace':'T','report_type':'3'})
    raw=urllib.request.urlopen('https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?'+q,timeout=60).read().decode().splitlines()[1:]
    metar={}
    for ln in raw:
        st,t,v=ln.split(',')[:3]
        if v not in('M',''): metar[t[:13]+':00']=float(v)
except Exception as e: metar={};p('METAR ERR',e)
def val(name,m,t):
    h=data.get(name,{}).get('hourly',{});k='temperature_2m_'+m if m!='best_match' or 'temperature_2m_best_match' in h else 'temperature_2m'
    try: i=h['time'].index(t);return h[k][i]
    except Exception: return None
p('## مقارنة نماذج الحرارة — بقعاء')
for t,name,o,src in OBS:
    p(f'\n### {t} — {name}: المقاس {o}° ({src})')
    rows=[(m,val(name,m,t)) for m in MODELS]
    for m,v in sorted(rows,key=lambda r:abs((r[1] if r[1] is not None else 99)-o)):
        p(f'- {m}: {v}° (الفرق {round(v-o,1) if v is not None else "-"})')
p('\n## صغرى كل ليلة (من 9م لين 9ص) — النماذج مقابل مطار حائل')
for night in ['2026-12-08','2026-12-09','2026-12-10']:
    d0=dt.datetime.fromisoformat(night+'T21:00');ts=[(d0+dt.timedelta(hours=i)).strftime('%Y-%m-%dT%H:00') for i in range(13)]
    mo=[metar.get(t) for t in ts if metar.get(t) is not None]
    p(f'\n### ليلة {night}: رصد مطار حائل الصغرى = {min(mo) if mo else "-"}°')
    for name in PTS:
        mins=[]
        for m in MODELS:
            vs=[v for v in (val(name,m,t) for t in ts) if v is not None]
            if vs: mins.append(f'{m}={min(vs)}')
        p(f'- {name}: '+' · '.join(mins))
open('baqaa_models.txt','w').write('\n'.join(out))
