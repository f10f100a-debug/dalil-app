"""⛔ موقوف (5 ديسمبر نفس اليوم — أبو مالك: «افعل ما تراه مناسبًا بأعلى دقة، الناس تبحث عن الربيع»): ما ينشغّل بالـworkflow.
السبب: بالنفود العشب الحقيقي يطلع بنفس ممرات الشجيرات وبنفس الشكل والكثافة (شجيرة + عشب = «متوسط»)، فالقاعدة قلبت
ربيع حقيقي بنفسجي (مكان ربيع 1448). نخليه مرجع لدراسة التفريق بالوقت (الشجيرات تورق وتثبت، العشب يزيد أسبوع بعد أسبوع).

خطوط الكثبان = شجيرات، مو ربيع (5 ديسمبر، أبو مالك: «زرت المكان هذا لا يوجد فيه ربيع» — نفود شمال بقعاء 28.10,42.32).
شجيرات النفود (أرطى/غضا) تورق بعد المطر وتصفّ بممرات الكثبان، فالقمر (10 م) يقراها «عشب جديد كثيف».
شكلها يفرّقها عن الربيع: خطوط نحيفة مستقيمة متوازية باتجاه واحد بمنطقتها، والربيع بقع عريضة (فياض) أو شعاب متعرجة.
- مكوّن أخضر (فئات 1–3) طوله ≥4 مربعات (80 م)، طوله/عرضه ≥2.5، عرضه ≤3.5 مربع (70 م)
- وحوله خلال 250 مربع (5 كم) ≥8 خطوط باتجاه قريب (±30°) وهي نص الخطوط هناك أو أكثر (شبكة الشعاب اتجاهاتها متفرقة)
- «حقل كثبان»: خلال 60 مربع (1.2 كم) من 6 خطوط مؤكدة أو أكثر → البقع الصغيرة (≤60 مربع) فيه شجيرات بعد
- (تعديل بعد الفحص الشامل) بس داخل الرمال (طبقة sand من خرائط المناطق maps/*.pmtiles — Overture) + 300 م حولها:
  بدونها شعاب الدوادمي (الروضة) انقلب نصها شجيرات
- (تصحيح نفس اليوم) بس الخطوط اللي ثلثها «متوسط/كثيف» — الخطوط الخفيفة ممكن عشب بالممر (28.030,42.379 ربيع حقيقي)
الناتج: الفئة 4 (البنفسجي «شجيرات اخضرّت») بدل 1–3 — ما ينحذف شي. فحص 5 ديسمبر على بيانات 4 ديسمبر:
أكثر 120 فيضة فيها ربيع: أعلى تغيير 5٪ (والوسط 0)، شعاب الحجاز 0.6٪، القصيم 0.1٪، طويق 3–4٪؛ موقع البلاغ 92٪.
الاستخدام: python3 spring_shrubs.py outd   (بعد spring_merge، قبل spring_fayd و spring_tiles)"""
import os, sys, json, time
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

D = sys.argv[1]
K = dict(Lmin=4, AR=2.5, Wmax=3.5, win=250, nmin=8, dang=30, dom=.5, zone=60, small=60, zmin=6)


def streaks(cls, Lmin, AR, Wmax, win, nmin, dang, dom, zone, small, zmin):
    g = (cls >= 1) & (cls <= 3)
    lab, n = ndi.label(g, structure=np.ones((3, 3)))
    if n == 0: return np.zeros_like(g)
    idx = np.arange(1, n + 1)
    yy, xx = np.indices(g.shape)
    cnt = ndi.sum(g, lab, idx)
    my = ndi.sum(yy, lab, idx) / cnt; mx = ndi.sum(xx, lab, idx) / cnt
    vyy = ndi.sum(yy * yy, lab, idx) / cnt - my * my
    vxx = ndi.sum(xx * xx, lab, idx) / cnt - mx * mx
    vxy = ndi.sum(xx * yy, lab, idx) / cnt - mx * my
    tr = vxx + vyy; disc = np.sqrt(np.maximum(tr * tr / 4 - (vxx * vyy - vxy * vxy), 0))
    l1 = tr / 2 + disc; l2 = np.maximum(tr / 2 - disc, 1e-3)
    L = 4 * np.sqrt(l1); W = cnt / np.maximum(L, 1)
    ang = (np.degrees(0.5 * np.arctan2(2 * vxy, vxx - vyy)) + 180) % 180
    cand = (L >= Lmin) & (np.sqrt(l1 / l2) >= AR) & (W <= Wmax)
    ci = np.where(cand)[0]; keep = np.zeros(n, bool)
    if len(ci):
        # عدّ الجيران بشجرة لكل اتجاه (12 خانة × 15°) — بدل حلقة مربعة كانت تاخذ دقايق بالقطع الكثيفة
        P = np.stack([my[ci], mx[ci]], 1); A = ang[ci]; B = 12; bw = 180 / B
        bins = (A // bw).astype(int) % B; C = np.zeros((len(ci), B))
        for b in range(B):
            s = bins == b
            if s.any(): C[:, b] = cKDTree(P[s]).query_ball_point(P, r=win, return_length=True)
        cen = (np.arange(B) + .5) * bw
        near = np.abs(((cen[None, :] - A[:, None]) + 90) % 180 - 90) <= dang
        al = (C * near).sum(1); allc = C.sum(1)
        keep[ci] = (al >= nmin) & (al >= dom * allc)
    if zone and keep.any():
        cen = np.zeros(g.shape, "float32"); kk = np.where(keep)[0]
        np.add.at(cen, (my[kk].astype(int), mx[kk].astype(int)), 1)
        dens = ndi.uniform_filter(cen, 2 * zone + 1) * (2 * zone + 1) ** 2
        inz = ndi.minimum((dens >= zmin - .5).astype(np.uint8), lab, idx) > 0
        keep |= (cnt <= small) & inz
    m = np.zeros(n + 1, bool); m[1:] = keep
    return m[lab]


import glob, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pmt_read
from PIL import ImageDraw
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
PMS = None


def sand_mask(la, lo, N=1250, Z=10, grow=15):
    """رمال (نفود/عروق) بمربعات 20 م للقطعة (جنوبها la، غربها lo، ربع درجة) — من بلاطات z10 بكل خرائط المناطق"""
    global PMS
    if PMS is None: PMS = [pmt_read.PM(f) for f in sorted(glob.glob(f"{ROOT}/maps/*.pmtiles")) if not f.endswith("-hs.pmtiles")]
    n = 2 ** Z
    tx = lambda x: (x + 180) / 360 * n
    ty = lambda y: (1 - math.asinh(math.tan(math.radians(y))) / math.pi) / 2 * n
    img = Image.new("L", (N, N), 0); dr = ImageDraw.Draw(img)
    for X in range(int(tx(lo)), int(tx(lo + .25)) + 1):
        for Y in range(int(ty(la + .25)), int(ty(la)) + 1):
            for pm in PMS:
                try: t = pm.get(Z, X, Y)
                except Exception: t = None
                if not t: continue
                for rings, ext in pmt_read.polys(t, "sand"):
                    for r in rings:
                        if len(r) < 3: continue
                        pts = []
                        for (x, y) in r:
                            lon = (X + x / ext) / n * 360 - 180
                            lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (Y + y / ext) / n))))
                            pts.append(((lon - lo) / .0002, (la + .25 - lat) / .0002))
                        area = sum(pts[i][0] * pts[i - 1][1] - pts[i - 1][0] * pts[i][1] for i in range(len(pts)))
                        dr.polygon(pts, fill=1 if area < 0 else 0)   # الخارجي باتجاه والثقوب بعكسه
    m = np.array(img) > 0
    return ndi.binary_dilation(m, iterations=grow) if grow and m.any() else m


def one(c):
    f = f"{D}/{c[0]:.2f}_{c[1]:.2f}.png"
    if sum(c[2][:3]) < 50 or not os.path.exists(f): return None
    a = np.array(Image.open(f).convert("RGBA"))
    cls = np.zeros(a.shape[:2], np.uint8)
    for k, col in PAL.items():
        cls[(a[..., 0] == col[0]) & (a[..., 1] == col[1]) & (a[..., 2] == col[2]) & (a[..., 3] > 0)] = k
    g = int(((cls >= 1) & (cls <= 3)).sum())
    sm = sand_mask(c[0], c[1])
    if not sm.any(): return (g, 0, None)
    st = streaks(cls, **K) & sm
    # 5 ديسمبر (التصحيح، أبو مالك زار 28.030,42.379: «ربيع خفيف» صحيح والتعديل الأول قلبه شجيرات): العشب بالممرات يطلع خطوط بعد
    # بس خضرته خفيفة، والشجيرات اللي أورقت قوية — نقلب الخط بس إذا ثلثه على الأقل «متوسط/كثيف»
    if st.any():
        lb, nb = ndi.label(st, structure=np.ones((3, 3))); ii = np.arange(1, nb + 1)
        dn = ndi.sum((cls >= 2) & (cls <= 3), lb, ii) / np.maximum(ndi.sum(st, lb, ii), 1)
        kp = np.zeros(nb + 1, bool); kp[1:] = dn >= 1 / 3; st = kp[lb]
    if not st.any(): return (g, 0, None)
    a[st] = PAL[4]; Image.fromarray(a, "RGBA").save(f, optimize=True)
    cls[st] = 4
    return (g, int(st.sum()), [int((cls == k).sum()) for k in (1, 2, 3, 4)])


T0 = time.time()
ix = json.load(open(f"{D}/index.json"))
PAL = {int(k): tuple(v) for k, v in ix["pal"].items()}
if __name__ == "__main__":
    from multiprocessing import Pool
    with Pool(os.cpu_count() or 2) as pool: R = pool.map(one, ix["chunks"], chunksize=8)
    tot = moved = done = 0
    for c, r in zip(ix["chunks"], R):
        if r is None: continue
        done += 1; tot += r[0]; moved += r[1]
        if r[2]: c[2] = r[2]
    json.dump(ix, open(f"{D}/index.json", "w"), separators=(",", ":"))
    print(f"::notice::shrub streaks → class 4: {moved} cells of {tot} green ({100 * moved / max(tot, 1):.1f}%) in {done} chunks, {round(time.time() - T0)}s", flush=True)
