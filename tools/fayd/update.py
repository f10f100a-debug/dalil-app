# حالة الفياض: يقرأ صور MODIS (MOD13Q1 + MYD13Q1، 250 م، كل 8 أيام) من Microsoft Planetary Computer
# ويحسب لكل فيضة: خضرتها الآن مقارنة بحالتها في الصيف (الجفاف) وبذروة ربيعها المعتادة.
#   python3 update.py baseline   ← مرة وحدة (أو سنويًا): المعتاد لكل فيضة → data/fayd-base.json
#   python3 update.py s2base     ← مرة كل موسم (قبل الأمطار): خضرة الصيف لكل فيضة بدقة 10 م من Sentinel-2 → data/fayd-s2base.json
#   python3 update.py            ← مرتين بالأسبوع: آخر صور Sentinel-2 (10 م، بدون غيم) + MODIS للمقارنة بالمعتاد → data/fayd.json
import json, sys, os, math, time, datetime as dtm, statistics as st, urllib.request, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
import s2, radar, synop, rainqc
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from rasterio.warp import transform

STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
COLS = ["modis-13Q1-061"]
BBOX = [34.5, 16, 56, 32.5]
SITES = json.load(open("data/fayd-sites.json"))
LAT = [s[1] for s in SITES]; LNG = [s[2] for s in SITES]
_tok = {"t": None, "at": 0}
UA = {"User-Agent": "dalil-app/1.0 (+https://dalilbarr.com)"}

_toks = {}
def token(href):
    """رمز وصول لحساب التخزين والحاوية حسب الرابط (يتجدد كل نص ساعة)"""
    acct = href.split("//")[1].split(".")[0]; cont = href.split("/")[3]
    k = acct + "/" + cont; t = _toks.get(k)
    if not t or time.time() - t[1] > 1800:
        with urllib.request.urlopen(urllib.request.Request(f"https://planetarycomputer.microsoft.com/api/sas/v1/token/{acct}/{cont}", headers=UA), timeout=60) as r:
            t = _toks[k] = (json.load(r)["token"], time.time())
    return t[0]

def search(dt):
    for k in range(4):
        try: return _search(dt)
        except Exception as e:
            print("search retry", dt, str(e)[:120], flush=True); time.sleep(10 * (k + 1))
    raise RuntimeError("search failed " + dt)

def _search(dt):
    items, body = [], {"collections": COLS, "bbox": BBOX, "datetime": dt, "limit": 100}
    url = STAC
    while url:
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"content-type": "application/json", **UA})
        with urllib.request.urlopen(req, timeout=120) as r: j = json.load(r)
        items += j["features"]
        nxt = [l for l in j.get("links", []) if l.get("rel") == "next"]
        url, body = (nxt[0]["href"], nxt[0].get("body", body)) if nxt else (None, None)
    return items

def sample(item):
    """قيمة كل فيضة داخل هذي البلاطة: الربيع الأعلى (المئين 75) في مربع 5×5 بكسل (~1.2 كم)"""
    for k in range(4):
        try:
            raw = item["assets"]["250m_16_days_NDVI"]["href"]
            href = raw + "?" + token(raw)
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3"):
                with rasterio.open(href) as src:
                    xs, ys = transform("EPSG:4326", src.crs, LNG, LAT)
                    arr = src.read(1)
                    inv = ~src.transform
                    out = {}
                    for i, (x, y) in enumerate(zip(xs, ys)):
                        c, r = inv * (x, y); c, r = int(c), int(r)
                        if 2 <= r < arr.shape[0] - 2 and 2 <= c < arr.shape[1] - 2:
                            w = arr[r - 2:r + 3, c - 2:c + 3].ravel()
                            w = w[w > -2000]
                            if w.size >= 6: out[i] = float(np.percentile(w, 75)) / 1e4
                    return out
        except Exception as e:
            print("retry", item["id"], str(e)[:100], flush=True); time.sleep(5 * (k + 1))
    return {}

def has_sites(it):
    w, so, e, n = it["bbox"]
    return any(so <= la <= n and w <= lo <= e for la, lo in zip(LAT, LNG))

def by_date(items):
    """نجمع البلاطات حسب تاريخ الصورة (Terra وAqua كل واحد بتاريخه) — بس اللي فيها فياض"""
    g = {}
    for it in items:
        if has_sites(it): g.setdefault(it["properties"]["start_datetime"][:10], []).append(it)
    return dict(sorted(g.items()))

def run_dates(groups):
    res = {}
    flat = [(d, it) for d, its in groups.items() for it in its]
    with ThreadPoolExecutor(6) as ex:
        for (d, it), vals in zip(flat, ex.map(lambda x: sample(x[1]), flat)):
            res.setdefault(d, {}).update(vals)
            print(d, it["id"][:30], len(vals), flush=True)
    return res

import traceback, atexit
T0 = time.time()
def _fail(t, v, tb):
    print("::error::" + (repr(v) + " | " + " / ".join(traceback.format_tb(tb)[-2:])).replace("\n", " ")[:900], flush=True)
sys.excepthook = _fail
atexit.register(lambda: print(f"::notice::time {round(time.time() - T0)}s", flush=True))

if len(sys.argv) > 1 and sys.argv[1] == "baseline":
    peaks = {i: [] for i in range(len(SITES))}; dry = {i: [] for i in range(len(SITES))}
    for y in range(2016, 2026):
        g = by_date(search(f"{y}-02-01T00:00:00Z/{y}-04-01T00:00:00Z"))
        res = run_dates(g)
        print(f"::notice::{y} dates {len(g)} tiles {sum(len(v) for v in g.values())} sites {len(set().union(*[set(r) for r in res.values()]) if res else 0)} t={round(time.time() - T0)}s", flush=True)
        for i in peaks:
            v = [r[i] for r in res.values() if i in r]
            if v: peaks[i].append(max(v))
    for y in (2023, 2024, 2025):
        res = run_dates(by_date(search(f"{y}-08-01T00:00:00Z/{y}-09-20T00:00:00Z")))
        for i in dry:
            v = [r[i] for r in res.values() if i in r]
            if v: dry[i].append(st.median(v))
    base = []
    for i in range(len(SITES)):
        p, d = peaks[i], dry[i]
        if not p or not d: base.append(None); continue
        base.append([round(st.median(d), 3), round(st.median(p), 3), round(max(p), 3)])
    json.dump({"made": time.strftime("%Y-%m-%d"), "base": base}, open("data/fayd-base.json", "w"), separators=(",", ":"))
    print("baseline done", sum(b is not None for b in base))
    sys.exit()

if len(sys.argv) > 1 and sys.argv[1] == "s2fix":
    # 20 نوفمبر: فيضة انصحح مكانها (الهرارة) — نعيد خضرة الصيف (10 م) لها بس: python3 update.py s2fix 257,300
    y = dtm.date.today().year if dtm.date.today().month >= 8 else dtm.date.today().year - 1
    ids = [int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else os.environ.get("S2FIX", "")).split(",") if x.strip()]
    B = json.load(open("data/fayd-s2base.json"))
    sub = [SITES[i] for i in ids]
    res = s2.sample(sub, f"{y}-08-25", f"{y}-10-05", max_cloud=30, keep=3)
    for k, v in res.items():
        B["base"][ids[k]] = [round(st.median(x[1] for x in v), 3), round(st.median(x[3] for x in v), 3), len(v)]
    json.dump(B, open("data/fayd-s2base.json", "w"), separators=(",", ":"))
    print(f"::notice::s2fix {ids} → " + str([B["base"][i] for i in ids]), flush=True)
    sys.exit()

if len(sys.argv) > 1 and sys.argv[1] == "s2base":
    # خضرة الجفاف (قبل مطر الموسم): متوسط 3 قراءات صافية بين 25 أغسطس و5 أكتوبر
    y = dtm.date.today().year if dtm.date.today().month >= 8 else dtm.date.today().year - 1
    res = s2.sample(SITES, f"{y}-08-25", f"{y}-10-05", max_cloud=30, keep=3)
    out = [None] * len(SITES)
    for i, v in res.items():
        out[i] = [round(st.median(x[1] for x in v), 3), round(st.median(x[3] for x in v), 3), len(v)]
    json.dump({"made": time.strftime("%Y-%m-%d"), "season": y, "base": out}, open("data/fayd-s2base.json", "w"), separators=(",", ":"))
    print(f"::notice::s2 base {sum(o is not None for o in out)}/{len(SITES)} t={round(time.time() - T0)}s", flush=True)
    sys.exit()

# ---- التحديث: Sentinel-2 (آخر 12 يوم) + MODIS (آخر صورتين) ----
base = json.load(open("data/fayd-base.json"))["base"]
try: s2base = json.load(open("data/fayd-s2base.json"))["base"]
except Exception: s2base = [None] * len(SITES)
today = dtm.date.today()
# 14 نوفمبر (الحدود الشمالية: أم العصافير 45% بصورة 8 نوفمبر ثم 12% بصورة 13): صورة وحدة ممكن تكون أرض مبلولة بعد المطر
# أو غبار — نجيب آخر صورتين صافيتين ونعتمد الأقل خضرة منهم (الخضرة لازم تتكرر في صورتين قبل ما نصدقها)
# الصورة الثانية من آخر 20 يوم (الشرقية: صورة 5 نوفمبر وما قبلها غيم — كانت تطيح «صورة وحدة» وهي خضراء من أسابيع)
cur = s2.sample(SITES, (today - dtm.timedelta(days=20)).isoformat(), today.isoformat(), max_cloud=60, keep=2)
_lim12 = (today - dtm.timedelta(days=12)).isoformat()
cur = {i: v for i, v in cur.items() if v and v[0][0] >= _lim12}      # الأحدث لازم يكون خلال 12 يوم مثل قبل
print(f"::notice::s2 current {len(cur)}/{len(SITES)} t={round(time.time() - T0)}s", flush=True)
# Copernicus (Sentinel Hub): الصور توصل فيه أول (Planetary Computer أحيانًا يتأخر أو يفوّت صورة كاملة — 6 نوفمبر: صورة الجوف ما وصلته)
# نطلب بس الفياض اللي صورتها قديمة (أكثر من يومين) عشان نبقى تحت الحد المجاني (30 ألف طلب بالشهر)
try:
    import cdse
    if cdse.available():
        lim = (today - dtm.timedelta(days=2)).isoformat()
        stale = sorted([i for i in range(len(SITES)) if not cur.get(i) or cur[i][0][0] < lim], key=lambda i: cur[i][0][0] if cur.get(i) else "")[:450]
        got = cdse.sample([(i, SITES[i][1], SITES[i][2]) for i in stale], (today - dtm.timedelta(days=12)).isoformat(), today.isoformat())
        newer = 0
        for i, v in got.items():
            if not cur.get(i) or v[0][0] > cur[i][0][0]: cur[i] = v + (cur[i][:1] if cur.get(i) else []); newer += 1
        print(f"::notice::copernicus: asked {len(stale)}, newer {newer}, requests {cdse.calls} t={round(time.time() - T0)}s", flush=True)
except Exception as e:
    print("::warning::copernicus failed: " + str(e)[:150], flush=True)
now = time.time()
items = search(time.strftime("%Y-%m-%dT00:00:00Z", time.gmtime(now - 40 * 86400)) + "/" + time.strftime("%Y-%m-%dT23:59:59Z", time.gmtime(now)))
groups = by_date(items)
need = max(len(v) for v in groups.values())
dates = [d for d, v in groups.items() if len(v) >= need - 1][-2:]  # آخر صورتين (Terra وAqua) لتقليل أثر الغيم
res = run_dates({d: groups[d] for d in dates})
rows = []
s2dates = []
farm = []          # فياض فيها زراعة (خضراء وقت الجفاف بالقمر الدقيق) — ما نقدر نقيس ربيعها
# MODIS بديل فقط إذا صورته حديثة (كانت تُستخدم صور عمرها شهر وتنعرض كأنها «آخر صورة 29 أكتوبر»)
modis_fresh = bool(dates) and (today - dtm.date.fromisoformat(dates[-1])).days <= 16
try: CROP = json.load(open("data/fayd-crop.json"))["crop"]
except Exception: CROP = {}
def _d(a, b):
    try: return (dtm.date.fromisoformat(a) - dtm.date.fromisoformat(b)).days
    except Exception: return 99
twice = []        # فياض أحدث صورة فيها أخضر من اللي قبلها (ما اعتمدناها لين تتكرر)
try: COVER = json.load(open("data/fayd-cover.json"))["cover"]
except Exception: COVER = {}
try: FIELD_NO = {int(r[0]): (r[3] if len(r) > 3 else 0) for r in json.load(open("data/fayd-field-no.json"))["rows"] if (today - dtm.date.fromisoformat(r[1])).days <= (r[4] if len(r) > 4 else 30)}   # r[4] = مدة الإخفاء بالأيام (21 نوفمبر: أبو مالك «بعد أسبوعين أو ثلاثة» = 21)
except Exception: FIELD_NO = {}
SKIP = {1703, 257} # 1703 «الروضة الشمالية» قرب مكة: معلم مو فيضة (الخضرة مزارع) · 257 نقطة مكررة للهرارة (21 نوفمبر، الاسم فاضي) — الصحيحة 178
JUMP = 0.30        # قفزة خضرة فوق هذا في أسابيع = غالبًا محور زراعي جديد (موسم زراعة القمح) مو ربيع → «تحتاج تأكيد»
# 21 نوفمبر (طراح): فيضة تأكد ربيعها من الميدان (نقطة ≤1.5 كم من مركزها) ما تنشال بسبب نسبة الزراعة بـ WorldCover —
# المزارع حولها بس الربيع نفسه مؤكد (قاعدة الميدان تحت ترفعها)
try: _FR = json.load(open("data/fayd-field.json"))["rows"]
except Exception: _FR = []
FIELD_AT = {i for i, s in enumerate(SITES) if s and any(abs(r[0] - s[1]) < .02 and abs(r[1] - s[2]) < .02 and math.hypot((r[0] - s[1]) * 111, (r[1] - s[2]) * 111 * math.cos(math.radians(s[1]))) <= 1.5 for r in _FR)}
for i, s in enumerate(SITES):
    b = base[i]; v = [r[i] for r in res.values() if i in r]
    if not b or i in SKIP: continue
    dry, med, top = b
    if dry > 0.25: continue                          # خضراء حتى في الصيف = مزارع أو شجر كثيف
    span = max(0.03, med - dry)
    sb, c = s2base[i] if i < len(s2base) else None, cur.get(i)
    if sb and sb[0] >= 0.3:
        farm.append(i); continue                     # القمر الدقيق شافها خضراء قبل المطر = زراعة داخل الفيضة
    # 21 نوفمبر: كانت تنشال (ثلثها زراعة بـ WorldCover 2021) — 66 فيضة منها روضة نورة والحباشي ومطربة وطراح اللي ربيعها مؤكد.
    # الحين تنقاس عادي، و farmguard يخليها «حولها مزارع — تحتاج تأكيد» (درجة 1 بدون تنبيه) لين يأكدها الميدان                     # 13 نوفمبر (مريحات): ثلثها أو أكثر أراضي زراعية (WorldCover) — خضرة المحاور تخرب القياس
    if sb and c:
        # Sentinel-2: الفرق عن خضرة نفس الفيضة قبل الموسم (نفس القمر، 10 م) — الأدق
        d8 = c[0][0]
        pair = [x for x in c[:2] if 0 <= _d(d8, x[0]) <= 16]
        use = min(pair, key=lambda x: x[3])           # الأقل خضرة من آخر صورتين (التأكيد بصورتين)
        if use is not c[0]: twice.append((i, c[0][3], use[3]))
        (_, p75, mean, gfrac, valid) = use
        g = p75 - sb[0]; gain_frac = gfrac - sb[1]
        started = g >= 0.04 or gain_frac >= 0.10
        idx = g / span
        st_ = 0 if not started else 1 if idx < 0.6 else 2 if idx < 1.2 else 3 if idx < 2 else 4
        check = 1 if g > JUMP else 0
        if check: st_ = 1                            # ما ننبّه عنها ولا نقول «أخضر من المعتاد» لين تتأكد ميدانيًا
        # 6 نوفمبر (فياض قور الارانب): الفيضة الجرداء جدًا أي زيادة صغيرة تطلعها «4» — الدرجة لازم تعكس المساحة اللي خضرت فعلًا
        gf = max(0, gain_frac) * 100
        # 13 نوفمبر (أبو مالك: «10% نسبة بسيطة»): مثل المعتاد من 20%، أخضر من المعتاد 35%، بكثير 60% — وتحت 20% «بداية اخضرار» بدون تنبيه
        if st_ >= 2 and gf < 10: st_ = 1; check = 4      # بداية خفيفة (أقل من 10% من المساحة) → «تحتاج تأكيد» بدون تنبيه
        elif st_ >= 2 and gf < 20: st_ = 1
        elif st_ >= 2: st_ = min(st_, 2 if gf < 35 else 3 if gf < 60 else 4)
        if st_ >= 2 and not check and len(pair) < 2: st_ = 1; check = 7     # صورة وحدة بس: ننتظر الثانية تأكدها (برا التنبيه و«وين أطلع»)
        # 20 نوفمبر (الزقلا — زيارة أبو مالك: «سدر كثيف بدون ربيع»): فيضة فيها شجر (خضراء بالصيف: ربع أرضها أو أكثر، أو p75 ≥ 0.18)
        #   بعد المطر الشجر يورّق والقمر يحسبه خضرة → ما تتعدى «بداية» وتحتاج تأكيد (بدون تنبيه) إلا إذا أكدها الميدان
        #   إلا إذا الخضرة زادت كثير (40٪ من المساحة فأكثر) — أكثر من أي شجر يورّق → تنقاس عادي
        if st_ >= 1 and (sb[1] >= 0.2 or sb[0] >= 0.18) and gf < 40: st_ = 1; check = 9
        # 21 نوفمبر (الهرارة والغرب الشمالي — زيارة أبو مالك: «شجيرات كثيفة قديمة»): نصها أو أكثر غطاء نباتي دائم (WorldCover عشب/شجيرات)
        #   الشجيرات يابسة بالصيف فقاعدة الشجر ما تمسكها، وبعد المطر تورّق والقمر يحسبها ربيع → «بداية» وتحتاج تأكيد إلا إذا زادت كثير
        cov = COVER.get(str(i))
        if st_ >= 1 and check != 9 and cov and cov[1] + cov[2] >= 50 and gf < 40: st_ = 1; check = 12
        # زيارة ميدانية قالت «ما فيها ربيع» (data/fayd-field-no.json، صالحة 30 يوم من تاريخها)
        #   ترجع قبل الـ30 يوم إذا زادت مساحة الخضرة 10٪ فوق اللي كانت يوم الزيارة (شي جديد غير الشجر — غالبًا عشب) → «تحتاج تأكيد»
        if i in FIELD_NO: (st_, check) = (1, 11) if gf >= FIELD_NO[i] + 10 else (0, 10)
        rows.append([i, round(max(0, g) * 1000), st_, round(max(0, gain_frac) * 100), 1, check, d8]); s2dates.append(d8)   # النسبة = زيادة المساحة الخضراء عن قبل الموسم
    elif v and modis_fresh:
        g = max(v) - dry; idx = g / span                 # بديل: MODIS (250 م)
        st_ = 0 if g < 0.02 else 1 if idx < 0.6 else 2 if idx < 1.2 else 3 if idx < 2 else 4
        rows.append([i, round(max(0, g) * 1000), st_, None, 0, 0, dates[-1]])
big = [(SITES[i][0], round(a * 100), round(b * 100)) for i, a, b in twice if a - b >= 0.15]
print(f"::notice::two-image check: {len(twice)} fayd had a greener latest image; big gaps (≥15%) {len(big)}: " + " · ".join(f"{n} {a}%→{b}%" for n, a, b in big[:25]), flush=True)
# الخضرة بدون مطر = سقي (مزارع جديدة) مو ربيع: نتأكد من مطر آخر 75 يوم لكل فيضة تبان خضراء
def rain75(idx):
    out = {}
    for k in range(0, len(idx), 80):
        part = idx[k:k + 80]
        q = urllib.parse.urlencode({"latitude": ",".join(str(SITES[i][1]) for i in part), "longitude": ",".join(str(SITES[i][2]) for i in part),
                                    "daily": "precipitation_sum", "past_days": 75, "forecast_days": 1, "timezone": "Asia/Riyadh"})
        for t in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request("https://api.open-meteo.com/v1/forecast?" + q, headers=UA), timeout=120) as r:
                    j = json.load(r)
                break
            except Exception as e:
                print("rain retry", str(e)[:80], flush=True); time.sleep(20 * (t + 1)); j = None
        if j is None: continue
        for i, loc in zip(part, j if isinstance(j, list) else [j]):
            out[i] = sum(v or 0 for v in loc["daily"]["precipitation_sum"])
    return out
green = [r[0] for r in rows if r[2] > 0]
rain = rain75(green) if green else {}
# + محطات الأرصاد الأرضية (مقياس مطر فعلي؛ الملف يحدّثه مؤشر الفقع يوميًا) — وإذا مو موجود نحدّثه هنا
since75 = (today - dtm.timedelta(days=75)).isoformat()
try:
    SY = synop.update(today - dtm.timedelta(days=75), today) if not os.path.exists(synop.FILE) else json.load(open(synop.FILE))
except Exception as e:
    print("synop skipped", e); SY = None
# + مطر الرادار (يلقط الزخات المحلية اللي النماذج تفوتها) — بعد شيل الصدى الكاذب، والمحطة خلال 50 كم تحكم يومها
R = radar.load(since75)
Q = rainqc.QC(R, SY)
def gauge_radar(ids):
  for i in ids:
    la, lo = SITES[i][1], SITES[i][2]
    g = Q.gauge(la, lo, max_km=50)
    gd = g[1] if g else {}
    rr = 0.0
    for day in R:
        v, _ = Q.radar(day, la, lo)
        if v is None: continue
        rr += rainqc.cap(v, gd.get(day)) if day in gd else v
    gt = sum(v for d, v in gd.items() if d >= since75)
    rain[i] = max(rain.get(i, 0), rr, gt)
gauge_radar(green)
dropped = []
# 6 نوفمبر: 8 ملم شالت خضرة حقيقية في الشمال (الرادار ضعيف التغطية هناك) — الحين:
#   أقل من 3 ملم: تنشال (غالبًا خضرة كاذبة أو زراعة) إلا الخضرة القوية تبقى «تحتاج تأكيد»
#   3–8 ملم: تبقى ظاهرة مع «مطر قليل — تحتاج تأكيد» (check=3) وبدون تنبيه (st=1)
light = []
# 6 نوفمبر: قبل ما نشيل فيضة خضراء بدون مطر، نشوف قصة خضرتها من بداية الموسم (Copernicus، طلب واحد لكل فيضة):
#   خضراء من الصيف (نسبة الخضرة قبل 15 أكتوبر ≥ 25%) = مزرعة → تنخفى
#   كانت جرداء ثابتة وخضرت فجأة (+15% فأكثر) = ربيع فاته المطر عندنا (مثل روضة محرقة) → تبقى «تحتاج تأكيد» بدون تنبيه
#   غير كذا (خضرتها تطلع وتنزل من الصيف) → تنشال مثل قبل
story = {}
cand = [r[0] for r in rows if r[2] > 0 and rain.get(r[0], 0) < 3][:40]
try:
    import cdse
    if cand and cdse.available():
        y0 = today.year if today.month >= 8 else today.year - 1
        sr = cdse.series([(i, SITES[i][1], SITES[i][2]) for i in cand], f"{y0}-08-20", today.isoformat())
        cut = f"{y0}-10-15"
        for i, v in sr.items():
            pre = [x[4] for x in v if x[0] <= cut]; now_ = [x[4] for x in v if x[0] > cut][-2:]
            if len(pre) < 4 or not now_: continue
            pre.sort(); med = pre[len(pre) // 2]; top = max(pre); cur_ = max(now_)
            story[i] = "farm" if med >= 0.25 else "sudden" if top <= 0.10 and cur_ - top >= 0.15 else "noisy"
        print("::notice::green-without-rain story: " + " · ".join(f"{SITES[i][0]} ({SITES[i][3]}) {k}" for i, k in story.items())[:1500], flush=True)
except Exception as e:
    print("::warning::story failed: " + str(e)[:150], flush=True)
for r in rows:
    mm = rain.get(r[0], 0)
    if r[2] > 0 and mm < 3:
        k = story.get(r[0])
        dropped.append(f"{SITES[r[0]][0]} ({SITES[r[0]][3]}) خضرة {r[1]} مطر {mm:.0f}" + (f" [{k}]" if k else ""))
        if k == "farm":
            r[2] = 0; r[1] = 0; farm.append(r[0])
        elif k == "sudden" and not r[5]: r[2] = 1; r[5] = 2
        # بدون قصة: خضرة قوية من القمر الصناعي دليل بحد ذاته → تبقى «تحتاج تأكيد» بدون تنبيه
        elif k is None and r[1] >= 60 and not r[5]: r[2] = 1; r[5] = 2
        else: r[2] = 0; r[1] = min(r[1], 15)
    elif r[2] > 0 and mm < 8 and not r[5]:
        light.append(f"{SITES[r[0]][0]} ({SITES[r[0]][3]}) خضرة {r[1]} مطر {mm:.0f}")
        r[2] = 1; r[5] = 3
print("::notice::light rain (kept, needs confirmation) " + str(len(light)) + ": " + " · ".join(light)[:3000], flush=True)
# سجل: الفياض اللي بانت خضراء وشالها فلتر المطر (نراجعها: ربيع فاتته المصادر ولا مزارع مسقية؟)
print("::notice::dropped " + str(len(dropped)) + ": " + " · ".join(dropped)[:3500], flush=True)
print(f"::notice::green {len(green)} → after rain check {sum(r[2] > 0 for r in rows)}", flush=True)
# 18 نوفمبر (فياض مريحات): خضرة المحاور الزراعية حول الفيضة — انظر tools/fayd/farmguard.py
import farmguard
_g, _m = farmguard.guard(rows, farm, SITES, CROP)
print(f"::notice::farm guard: dropped {len(_g)} " + " · ".join(_g) + f" | near farms {len(_m)} " + " · ".join(_m)[:1500], flush=True)
# ---- تأكيد من الميدان (7 نوفمبر): القمر الصناعي يتأخر بأول أسبوعين (العشب قصير والتراب غالب من فوق) ----
# فيضة حولها (5 كم) نقطة مؤكدة من الميدان — من data/fayd-field.json أو بلاغات «ربيع عندك؟» من جهازين فأكثر —
# والقمر يشوف فيها بداية خضرة (3% فأكثر من مساحتها) → «بداية ربيع — مؤكدة من الميدان» (check=5)
FIELD = []
try: FIELD += [(r[0], r[1], 5) for r in json.load(open("data/fayd-field.json"))["rows"]]
except Exception as e: print("field file", e)
try:
    q = urllib.request.Request(radar.SB + "/rest/v1/rpc/spring_field_points", data=b'{"p_days":10}',
                               headers={"apikey": radar.KEY, "authorization": "Bearer " + radar.KEY, "content-type": "application/json"})
    # 16 نوفمبر: بلاغات الناس تحسب بس «متوسط/كثيف» (2+) وخلال 1.5 كم (كانت «بداية» و5 كم — بلاغات من البلد رفعت فياض حولها)
    with urllib.request.urlopen(q, timeout=60) as r: FIELD += [(float(x["lat"]), float(x["lng"]), 1.5) for x in json.load(r) or [] if int(x.get("level") or 1) >= 2]
except Exception as e: print("field reports", e)
# 21 نوفمبر: طبقة الربيع الدقيقة (مربعات ~20 م، آخر صورة صافية) — طراح كانت صفر هنا لأن «أقل قراءة من آخر صورتين» أخذت صورة 8 نوفمبر
# (الفيضة مغمورة بعد المطر). الحين: درجة الفيضة ما تقل عن درجتها بالطبقة (متوسط+كثيف حول مركزها 600 م). الشجيرات الغالبة ما ترفع.
# «خفيف» بالطبقة لحاله ما يرفع (ممكن فرق إضاءة الموسم) — اللي يرفع: متوسط وكثيف.
SPR = {}
try:
    with urllib.request.urlopen(urllib.request.Request("https://raw.githubusercontent.com/f10f100a-debug/dalil-app/spring-data/fayd-spr.json", headers={"User-Agent": "dalil"}), timeout=60) as rr:
        SPR = json.load(rr).get("s", {})
except Exception as e: print("spring layer stats", e)
sprn = []; sprdry = []
# 29 نوفمبر (أبو مالك: قصيفان «ربيع متوسط» والخضرة مزرعة دائرية): تشخيص بس — وش اللي ترفعها الطبقة وحولها مزارع (≥2% خلال 1 كم) ومركزها ما شاف خضرة
try: NEARF = json.load(open("data/fayd-crop.json")).get("near", {})
except Exception: NEARF = {}
PRE = {r[0]: (r[2], r[1], r[3], r[5]) for r in rows}; FCHK = []
# 22 نوفمبر: الطبقة رفعت 269 فيضة — اللي كانت «ما بدأ» لازم يكون جاها مطر مثل باقي الفياض (فلتر 3 ملم)، وإلا ما ترتفع
_need = [r[0] for r in rows if r[2] == 0 and str(r[0]) in SPR and r[0] not in rain]
if _need:
    try: rain.update({k: v for k, v in rain75(_need).items() if k not in rain}); gauge_radar(_need)
    except Exception as e: print("spring rain", e)
for r in rows:
    v = SPR.get(str(r[0]))
    if not v or r[5] == 10 or r[0] in farm: continue
    if r[2] == 0 and rain.get(r[0], 0) < 3:
        sprdry.append(SITES[r[0]][0]); continue
    n1, n2, n3, n4, tot = v; sp = n1 + n2 + n3; md = (n2 + n3) / tot
    if n4 > sp: continue
    lv = 3 if n3 / tot >= .05 else 2 if md >= .04 else 1 if md >= .015 else 0
    # 29 نوفمبر (قصيفان — أبو مالك: «افعل ماتراه مناسبًا»): حولها مزارع (≥2% خلال 1 كم) والطبقة نفسها شافت بكسلات مزرعة ≥ ربع الربيع المتوسط والكثيف
    #   → الخضرة غالبًا مزرعة محورية → ما ترفعها الطبقة فوق «تحتاج تأكيد» (8) — الميدان يرجّعها تحت
    farmish = NEARF.get(str(r[0]), 0) >= 2 and n4 > 0 and n4 >= .25 * (n2 + n3)
    if lv > r[2]:
        if farmish: lv = min(lv, 1)
        if r[5] == 8: lv = min(lv, 1)
        if lv <= r[2]: continue
        r[2] = lv; r[1] = max(r[1], (0, 120, 220, 350)[lv]); r[3] = max(r[3] or 0, round(100 * sp / tot))
        if r[5] in (0, 4, 6): r[5] = 8 if farmish else 13               # 13 = من طبقة الربيع الدقيقة · 8 = حولها مزارع (تحتاج تأكيد)
        sprn.append(f"{SITES[r[0]][0]}→{lv}")
        if NEARF.get(str(r[0]), 0) >= 2: FCHK.append({"i": r[0], "n": SITES[r[0]][0], "rg": SITES[r[0]][3] if len(SITES[r[0]]) > 3 else "", "near": NEARF.get(str(r[0])), "pre_st": PRE[r[0]][0], "pre_g": PRE[r[0]][1], "pre_gf": PRE[r[0]][2], "pre_chk": PRE[r[0]][3], "lv": lv, "spr": v})
print(f"::notice::spring layer skipped (no rain) {len(sprdry)}: " + " · ".join(sprdry[:30]), flush=True)
json.dump(FCHK, open("data/fayd-farmcheck.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(f"::notice::spring layer raised {len(sprn)}: " + " · ".join(sprn[:30]), flush=True)
fieldn = 0
if FIELD:
    for r in rows:
        la, lo = SITES[r[0]][1], SITES[r[0]][2]
        near = any(abs(a - la) < .06 and abs(b - lo) < .07 and math.hypot((a - la) * 111, (b - lo) * 111 * math.cos(math.radians(la))) <= km for a, b, km in FIELD)
        # 21 نوفمبر (أم دمام): فيضة القمر قال عنها «مثل المعتاد» وأكدها فيديو — تاخذ «أكدها الميدان» بعد (بدون ما تنزل درجتها)
        if near and r[4] == 1 and (r[3] or 0) >= 3 and r[5] not in (1, 10) and r[0] not in farm:
            if r[2] <= 1: r[2] = 2
            r[5] = 5; fieldn += 1
    print(f"::notice::field-confirmed: {fieldn} fayd near {len(FIELD)} field points", flush=True)
# ---- متابعة نقاط الميدان: سجل خضرتها من القمر الصناعي (نعرف بعد كم يوم يبين الربيع من فوق) ----
try:
    W = json.load(open("data/fayd-field-watch.json"))
except Exception: W = {}
try:
    fr = json.load(open("data/fayd-field.json"))["rows"]
    got = s2.sample([[x[2], x[0], x[1], ""] for x in fr], (today - dtm.timedelta(days=12)).isoformat(), today.isoformat(), max_cloud=60, keep=3)
    for k, x in enumerate(fr):
        key = f"{x[0]},{x[1]}"; hist = W.setdefault(key, {"name": x[2], "seen": x[3], "obs": {}})
        for d8, p75, mean, gfrac, valid in got.get(k, []): hist["obs"][d8] = [p75, gfrac]
    json.dump(W, open("data/fayd-field-watch.json", "w"), ensure_ascii=False, separators=(",", ":"))
except Exception as e: print("field watch", e)
# 13 نوفمبر (فيضة جزاء: جرداء بصورة 6 نوفمبر وخضراء بصورة 8 نوفمبر، والمطر 7 نوفمبر): العشب ما يطلع في يوم أو يومين —
# القفزة من جرداء لخضراء خلال أقل من 6 أيام غالبًا أرض مبلولة أو بقايا غيم. نخليها «بداية اخضرار — تحتاج تأكيد» (برا «وين أطلع»
# وتنبيه الفياض) لين تجي صورة أحدث وتثبّتها. المؤكدة من الميدان (r[5]=5) ما نلمسها.
try:
    PREVR = {r[0]: r for r in json.load(open("data/fayd.json"))["rows"]}
except Exception: PREVR = {}
def _days(a, b):
    try: return (dtm.date.fromisoformat(a) - dtm.date.fromisoformat(b)).days
    except Exception: return 99
jumpn = []
for r in rows:
    pr = PREVR.get(r[0])
    if not pr or r[2] < 2 or r[5] in (5, 13) or len(r) < 7 or len(pr) < 7: continue
    fresh = pr[2] == 0 and pr[1] < 20 and 0 <= _days(r[6], pr[6]) < 6
    still = pr[5] in (2, 6) and pr[2] == 1 and pr[6] == r[6]     # نفس الصورة اللي انشكّ فيها، ما جات صورة أحدث
    if fresh or still:
        r[2] = 1; r[5] = 6; jumpn.append(SITES[r[0]][0])   # 6 = خضرة مفاجئة (نصها في التطبيق غير «ما لقينا مطر»)
if jumpn: print(f"::notice::sudden jump (needs a newer image) {len(jumpn)}: " + " · ".join(jumpn[:20]), flush=True)
# 14 نوفمبر: «تغيّر جماعي» — إذا أغلب فياض منطقة وحدة نزلت (أو طلعت) 15 نقطة فأكثر بين صورتين، غالبًا الخلل بالصورة
# (غبار أو أرض مبلولة) مو بالربيع → ننبّه المطوّر (data/fayd-qa.md → تنبيه الجوال)
swing = []
from collections import defaultdict
byreg = defaultdict(list)
for r in rows:
    pr = PREVR.get(r[0])
    if pr and len(pr) >= 7 and r[6] != pr[6] and max(r[3] or 0, pr[3] or 0) >= 15:
        byreg[SITES[r[0]][3]].append((r[3] or 0) - (pr[3] or 0))
for reg, ds in byreg.items():
    if len(ds) < 6: continue
    dn = sum(d <= -15 for d in ds); up = sum(d >= 15 for d in ds)
    if dn >= 0.7 * len(ds) or up >= 0.7 * len(ds):
        swing.append(f"{reg}: {len(ds)} فيضة — نزلت {dn} وطلعت {up} (متوسط {sum(ds) / len(ds):+.0f} نقطة)")
if swing: print("::warning::regional swing: " + " · ".join(swing), flush=True)
rows.sort(key=lambda r: -r[1])
asof = max(s2dates) if s2dates else (dates[-1] if dates else "")
# ---- بوابة النشر: إذا عدد الفياض الخضراء تغيّر أكثر من 30% عن المنشور → ما ننشر، نحفظه للمراجعة وننبّه المطوّر ----
out = {"asof": asof, "dates": dates, "s2": len(s2dates), "n": len(SITES), "rows": rows, "farm": farm}
try: prev = json.load(open("data/fayd.json"))
except Exception: prev = None
cnt = lambda rs: sum(1 for r in rs if r[2] > 0)
pn, nn = (cnt(prev["rows"]) if prev else 0), cnt(rows)
force = "force" in sys.argv[1:]
held = prev and not force and max(pn, nn) >= 5 and abs(nn - pn) > 0.3 * max(pn, 1)
# 13 نوفمبر: الحارس حجز 56 فيضة خضراء جديدة (68 → 149) 3 أيام بعد أمطار الشمال — وهذا وقت الربيع الحقيقي.
# (1) الزيادة تنتشر إذا أغلب الجديدة (70%+) جاها مطر 8 ملم فأكثر — زيادة بعد مطر مسجّل = ربيع مو خطأ صور
# (2) وإذا انحجز يومين ورا بعض بنفس الاتجاه، اليوم الثاني ينتشر (مو خطأ عابر)
if held and nn > pn:
    pg = {r[0] for r in prev["rows"] if r[2] > 0}
    newg = [r for r in rows if r[2] > 0 and r[0] not in pg]
    wet = sum(1 for r in newg if rain.get(r[0], 0) >= 8)
    if newg and wet >= 0.7 * len(newg):
        print(f"::notice::fayd gate: +{len(newg)} new green, {wet} with rain ≥8 mm → publish", flush=True); held = False
if held:
    try:
        pp = json.load(open("data/fayd-pending.json")); ppn = cnt(pp["rows"])
        if pp.get("asof") != asof and (ppn - pn) * (nn - pn) > 0:
            print(f"::notice::fayd gate: held twice in a row ({pn} → {ppn} → {nn}) → publish", flush=True); held = False
    except Exception: pass
# 22 نوفمبر: حارس الفياض المؤكدة ميدانيًا — لو وحدة منها طاحت لـ«ما بدأ» أو نزلت درجتين مرة وحدة، ما ننشر (غالبًا خلل صور)
# ويوصل تنبيه للمطوّر يراجع. إذا النزول حقيقي (آخر الموسم) ينشر يدويًا بـ force
fdrop = []
if prev and not force:
    pr = {q[0]: q for q in prev["rows"]}
    for r in rows:
        q = pr.get(r[0])
        if q and q[5] == 5 and q[2] > 0 and r[2] < q[2] and (r[2] == 0 or q[2] - r[2] >= 2):
            fdrop.append(f"{SITES[r[0]][0]} {q[2]}→{r[2]}")
    if fdrop:
        held = True
        print("::warning::field-confirmed fayd dropped (held): " + " · ".join(fdrop[:20]), flush=True)
if held:
    json.dump(out, open("data/fayd-pending.json", "w"), separators=(",", ":"))
    open("data/fayd-qa.md", "w").write(f"تحديث الفياض {asof}: الفياض الخضراء تغيّرت من {pn} إلى {nn} — انحفظ للمراجعة في data/fayd-pending.json وما انتشر.\n\n" + (f"فياض مؤكدة ميدانيًا نزلت فجأة ({len(fdrop)}): " + " · ".join(fdrop) + "\n\n" if fdrop else "") + f"المشالة بفلتر المطر ({len(dropped)}): " + " · ".join(dropped)[:3000] + f"\n\nمطر قليل — ظاهرة مع «تحتاج تأكيد» ({len(light)}): " + " · ".join(light)[:3000] + "\n")
    print(f"::warning::fayd held: green {pn} → {nn}", flush=True)
else:
    json.dump(out, open("data/fayd.json", "w"), separators=(",", ":"))
    for f_ in ("data/fayd-pending.json", "data/fayd-qa.md"):
        try: os.remove(f_)
        except Exception: pass
    if swing:
        open("data/fayd-qa.md", "w").write(f"تحديث الفياض {asof}: تغيّر جماعي بين صورتين — راجع الصور (غبار؟ أرض مبلولة؟):\n\n" + "\n".join("- " + x for x in swing) + "\n")
print("asof", dates, "rows", len(rows), "green", sum(r[2] > 0 for r in rows))
