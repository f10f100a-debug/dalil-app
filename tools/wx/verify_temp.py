# مقارنة حرارة «الأجواء» بالرصد الفعلي (10 ديسمبر، أبو مالك: «دليل 6° والآيفون 3° في بقعاء»)
# لكل محطة رصد (مطارات METAR) آخر N يوم: الرصد الفعلي مقابل
#   1) النموذج الحالي بالتطبيق (best_match)   2) كل نموذج لحاله   3) الوسيط بين ECMWF وGFS وICON (التجربة)
# ونفصل: كل الساعات · الليل (9 م – 6 ص) · الليالي الصافية الهادئة (أصعب وقت للنماذج بالبر)
# python3 tools/wx/verify_temp.py [أيام=7]   → يطبع جدول ويحفظ verify_temp.txt
import json, sys, time, statistics, urllib.request, urllib.parse, datetime as dt

DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 7
# مطارات الشمال والوسط والشرق (غالبها بالبر أو حوله)
IDS = ['OEHL', 'OEGS', 'OERF', 'OEAR', 'OESK', 'OEGT', 'OETR', 'OETB', 'OEPA', 'OEKK', 'OERK', 'OEDW', 'OEMA', 'OEAO', 'OEWJ',
       'OEAH', 'OEDF', 'OEWD', 'OEBH', 'OENG', 'OEKM', 'OESH', 'OEYN', 'OEUL']
MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless']
EXTRA = ['ecmwf_ifs']   # 11 ديسمبر: الأوروبي الدقيق 9 كم — أمسك برودة الليل في بقعاء (مقارنة مع قراءات أبو مالك)

def get(url, tries=5):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'dalil-verify/1'})
            return json.load(urllib.request.urlopen(req, timeout=90))
        except Exception as e:
            print('retry', k, str(e)[:120], file=sys.stderr); time.sleep(10 + 10 * k)
    raise SystemExit('ما قدرنا نجيب: ' + url[:120])

# 1) الرصد: قراءات المطارات (على رأس الساعة ±15 د) — أرشيف جامعة آيوا (IEM) للتاريخ، وaviationweather احتياط
obs, info = {}, {}
def add(s, d, t, la, lo, el):
    hr = (d + dt.timedelta(minutes=30)).replace(minute=0, second=0, microsecond=0)
    if abs((d - hr).total_seconds()) > 15 * 60: return
    obs.setdefault(s, {})[hr.strftime('%Y-%m-%dT%H:00')] = float(t)
    info[s] = (la, lo, el, s)
e0 = dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=1); s0 = e0 - dt.timedelta(days=DAYS + 1)
iem = [('station', x) for x in IDS] + [('data', 'tmpc'), ('tz', 'Etc/UTC'), ('format', 'onlycomma'), ('latlon', 'yes'), ('elev', 'yes'), ('missing', 'M'), ('direct', 'no'),
       ('year1', s0.year), ('month1', s0.month), ('day1', s0.day), ('year2', e0.year), ('month2', e0.month), ('day2', e0.day), ('report_type', '3'), ('report_type', '4')]
try:
    for k in range(4):
        try:
            raw = urllib.request.urlopen(urllib.request.Request('https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?' + urllib.parse.urlencode(iem), headers={'User-Agent': 'dalil-verify/1'}), timeout=120).read().decode(); break
        except Exception as e:
            print('iem retry', k, str(e)[:120], file=sys.stderr); time.sleep(15)
    rows = raw.strip().splitlines(); hd = rows[0].split(',')
    ix = {c: hd.index(c) for c in ('station', 'valid', 'lon', 'lat', 'elevation', 'tmpc')}
    for r in rows[1:]:
        c = r.split(',')
        if c[ix['tmpc']] in ('M', ''): continue
        d = dt.datetime.strptime(c[ix['valid']], '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc)
        add(c[ix['station']], d, c[ix['tmpc']], float(c[ix['lat']]), float(c[ix['lon']]), float(c[ix['elevation']]))
    print('IEM:', len(rows) - 1, 'سطر ·', {s: len(v) for s, v in obs.items()}, file=sys.stderr)
except Exception as e:
    print('IEM فشل:', str(e)[:200], file=sys.stderr)
if sum(len(v) for v in obs.values()) < 200:
    met = get('https://aviationweather.gov/api/data/metar?' + urllib.parse.urlencode({'ids': ','.join(IDS), 'format': 'json', 'hours': str(DAYS * 24)}))
    print('aviationweather:', len(met) if isinstance(met, list) else type(met).__name__, file=sys.stderr)
    for m in met if isinstance(met, list) else []:
        if m.get('temp') is None or m.get('icaoId') is None or m.get('obsTime') is None: continue
        add(m['icaoId'], dt.datetime.fromtimestamp(m['obsTime'], dt.timezone.utc), m['temp'], m.get('lat'), m.get('lon'), m.get('elev'))
st = [s for s in IDS if s in info and len(obs.get(s, {})) >= 24]
if not st: raise SystemExit('ما فيه رصد كافي: ' + str({s: len(v) for s, v in obs.items()}))

# 2) النماذج لنفس الساعات (أرشيف التوقعات) — بارتفاع المحطة نفسه عشان المقارنة عادلة
end = dt.datetime.now(dt.timezone.utc).date(); start = end - dt.timedelta(days=DAYS)
q = {'latitude': ','.join(str(info[s][0]) for s in st), 'longitude': ','.join(str(info[s][1]) for s in st),
     'elevation': ','.join(str(info[s][2]) if info[s][2] is not None else 'nan' for s in st),
     'hourly': 'temperature_2m,cloud_cover_low,cloud_cover_mid,wind_speed_10m', 'timezone': 'GMT',
     'start_date': start.isoformat(), 'end_date': end.isoformat()}
base = get('https://historical-forecast-api.open-meteo.com/v1/forecast?' + urllib.parse.urlencode(q))
ens = get('https://historical-forecast-api.open-meteo.com/v1/forecast?' + urllib.parse.urlencode(dict(q, hourly='temperature_2m,cloud_cover_low,cloud_cover_mid', models=','.join(MODELS + EXTRA))))
base = base if isinstance(base, list) else [base]; ens = ens if isinstance(ens, list) else [ens]

# 3) الأخطاء
KEYS = ['التطبيق الحالي'] + [m.split('_')[0].upper() for m in MODELS] + ['الوسيط (التجربة)', 'الأوروبي الدقيق 9 كم']
err = {g: {k: [] for k in KEYS} for g in ('الكل', 'الليل', 'ليالي صافية هادئة')}
per = {}
for s, b, e in zip(st, base, ens):
    hb, he = b['hourly'], e['hourly']; idx = {t: i for i, t in enumerate(hb['time'])}
    for t, o in obs[s].items():
        i = idx.get(t)
        if i is None: continue
        v0 = hb['temperature_2m'][i]
        vm = [he.get('temperature_2m_' + m, [None] * (i + 1))[i] for m in MODELS]
        vx = he.get('temperature_2m_ecmwf_ifs', [None] * (i + 1))[i]
        if v0 is None or vx is None or any(v is None for v in vm): continue
        med = statistics.median(vm)
        vals = [v0] + vm + [med, vx]
        h_local = (int(t[11:13]) + 3) % 24
        night = h_local >= 21 or h_local < 6
        lo, mi, ws = hb['cloud_cover_low'][i], hb['cloud_cover_mid'][i], hb['wind_speed_10m'][i]
        calm_clear = night and lo is not None and mi is not None and ws is not None and lo < 20 and mi < 20 and ws < 10
        for g, ok in (('الكل', True), ('الليل', night), ('ليالي صافية هادئة', calm_clear)):
            if not ok: continue
            for k, v in zip(KEYS, vals): err[g][k].append(v - o)
        per.setdefault(s, {k: [] for k in KEYS})
        for k, v in zip(KEYS, vals): per[s][k].append(v - o)

out = [f'حرارة «الأجواء» مقابل رصد {len(st)} مطار · آخر {DAYS} أيام ({start} → {end})',
       'الخطأ = النموذج − الرصد · «متوسط الخطأ» = بكم درجة يغلط عادة · «الانحياز» موجب = النموذج أدفأ من الواقع', '']
for g, d in err.items():
    n = len(d[KEYS[0]])
    out.append(f'== {g} ({n} قراءة) ==')
    if not n: out.append('  ما فيه قراءات'); continue
    for k in KEYS:
        v = d[k]; mae = sum(abs(x) for x in v) / len(v); bias = sum(v) / len(v)
        out.append(f'  {k:<18} متوسط الخطأ {mae:4.2f}°  الانحياز {bias:+.2f}°')
    out.append('')
out.append('== لكل مطار (متوسط الخطأ: الحالي ← الأوروبي الدقيق) ==')
for s in st:
    if s not in per or not per[s][KEYS[0]]: continue
    a = sum(abs(x) for x in per[s][KEYS[0]]) / len(per[s][KEYS[0]]); m = sum(abs(x) for x in per[s]['الأوروبي الدقيق 9 كم']) / len(per[s]['الأوروبي الدقيق 9 كم'])
    out.append(f'  {s} {str(info[s][3])[:28]:<28} {a:4.2f}° ← {m:4.2f}°  {"✓ أحسن" if m < a - .05 else "✗ أسوأ" if m > a + .05 else "= نفسه"}')
txt = '\n'.join(out); print(txt); open('verify_temp.txt', 'w').write(txt + '\n')
