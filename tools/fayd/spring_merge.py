"""دمج أجزاء طبقة الربيع (21 نوفمبر): prev/ = فرع spring-data الحالي، parts/*/ = ناتج كل جزء (فيه part.json بحدوده)
→ out/ : القطع القديمة برا الأجزاء اللي نجحت تبقى، واللي داخلها تتبدل بالجديد. + index.json و sat.json"""
import os, sys, json, shutil, time, glob
CH = 0.25
prev, parts, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(f"{out}/sat", exist_ok=True); os.makedirs(f"{out}/nr", exist_ok=True)
J = lambda p, d: json.load(open(p)) if os.path.exists(p) else d
pi, ps = J(f"{prev}/index.json", {}), J(f"{prev}/sat.json", {})
done = []
for d in sorted(glob.glob(f"{parts}/*/")):
    m = J(f"{d}/part.json", None); ix = J(f"{d}/index.json", None)
    if not m or ix is None: print("skip", d); continue
    done.append((m["bbox"], d, ix, J(f"{d}/sat.json", {"chunks": []})))
# 12 ديسمبر (أبو مالك: «لا ترجع للوراء»): حارس — لو مصدر الصور تأخر (11 ديسمبر اختفت صور ديسمبر منه فرجع المسح لصور نوفمبر)،
#   الجزء اللي أحدث صوره أقدم من الطبقة الحالية بأكثر من 5 أيام، أو طلع فاضي والطبقة الحالية فيها ربيع بمكانه، ما يبدّل — تبقى القطع القديمة.
#   للإنتاج بس (SPRING_NOBACK=1 من الـworkflow لما الهدف spring-data)؛ التجارب تمشي بدونه.
if os.environ.get("SPRING_NOBACK") == "1" and pi.get("asof"):
    import datetime as _dt
    P0 = _dt.date.fromisoformat(pi["asof"][:10])
    def _old(b, ix):
        a = ix.get("asof", "")[:10]
        if a and _dt.date.fromisoformat(a) < P0 - _dt.timedelta(days=5): return f"صوره لين {a} والطبقة الحالية {pi['asof'][:10]}"
        if not ix.get("chunks") and any(b[0] <= c[1] + CH / 2 <= b[2] and b[1] <= c[0] + CH / 2 <= b[3] for c in pi.get("chunks", [])): return "الجزء طلع فاضي"
        return ""
    kept = []
    for t in done:
        why = _old(t[0], t[2])
        if why: print(f"::warning::لا ترجع للوراء — الجزء {t[0]} ما تبدّل ({why})")
        else: kept.append(t)
    done = kept
inside = lambda c: any(b[0] <= c[1] + CH / 2 <= b[2] and b[1] <= c[0] + CH / 2 <= b[3] for b, *_ in done)
nm = lambda c: f"{c[0]:.2f}_{c[1]:.2f}"
idx, sat, asof, pal = [], [], [pi.get("asof", "")], pi.get("pal")
for c in pi.get("chunks", []):
    if not inside(c) and os.path.exists(f"{prev}/{nm(c)}.png"): shutil.copy(f"{prev}/{nm(c)}.png", f"{out}/{nm(c)}.png"); idx.append(c)
for c in ps.get("chunks", []):
    if not inside(c) and os.path.exists(f"{prev}/sat/{nm(c)}.webp"): shutil.copy(f"{prev}/sat/{nm(c)}.webp", f"{out}/sat/{nm(c)}.webp"); sat.append(c)
# 6 ديسمبر: أقنعة «ما فيه قراءة» nr/ — نفس منطق القطع (برا الأجزاء من القديم، داخلها من الجديد)
nrl = []
for k in pi.get("nr", []):
    la, lo = map(float, k.split("_"))
    if not inside([la, lo]) and os.path.exists(f"{prev}/nr/{k}.png"): shutil.copy(f"{prev}/nr/{k}.png", f"{out}/nr/{k}.png"); nrl.append(k)
for b, d, ix, sx in done:
    for k in ix.get("nr", []):
        if os.path.exists(f"{d}/nr/{k}.png"): shutil.copy(f"{d}/nr/{k}.png", f"{out}/nr/{k}.png"); nrl.append(k)
for b, d, ix, sx in done:
    asof.append(ix.get("asof", "")); pal = ix.get("pal") or pal
    for c in ix.get("chunks", []):
        if os.path.exists(f"{d}/{nm(c)}.png"): shutil.copy(f"{d}/{nm(c)}.png", f"{out}/{nm(c)}.png"); idx.append(c)
    for c in sx.get("chunks", []):
        if os.path.exists(f"{d}/sat/{nm(c)}.webp"): shutil.copy(f"{d}/sat/{nm(c)}.webp", f"{out}/sat/{nm(c)}.webp"); sat.append(c)
# 22 نوفمبر: قطعة أكثر من ربعها «ربيع» = غالبًا خلل (جبال/حرّات) — ما تنعرض. وصورة القمر لأكثر 120 قطعة ربيع بس (الحجم)
N2 = (CH / 0.0002) ** 2
# 23 نوفمبر (الفحص الشامل): بعد إرجاع ربيع الشمال، أكثف قطعه (أم قيصوم، الشويرعات، الشمشول…) عدّت الربع فانخفت —
# الربع للغرب بس (الحجاز/عسير/المدينة/تبوك الجنوبية: نفس منطقة الإزاحة في springlayer.py)، وباقي المناطق 60٪
west = lambda la, lo: (lo < 38 and la < 28) or (lo < 42 and la < 24.5)
bad = {(c[0], c[1]) for c in idx if sum(c[2][:3]) / N2 > (.25 if west(c[0], c[1]) else .6)}
# 7 ديسمبر (أبو مالك: «عمم… دون أخطاء»): قاعدة الجيران — قطعة عدّت 60٪ وجيرانها الظاهرين متوسطهم ≥20٪ = ربيع واسع حقيقي (أم قيصوم، الشويرعات…) ترجع تنعرض.
#   بس برا الغرب وبرا الحرّات المعروفة والمزارع الشتوية (القصيم) — هناك الخضرة الواسعة غالبًا خداع (صخر بركاني/قمح شتوي) فتبقى مظللة «غير مؤكدة»
LAVA = [(30.0, 32.25, 36.75, 39.5),   # حرة الحرة (القريات/الجوف الغربي)
        (25.0, 28.0, 36.5, 39.0),     # حرة عويرض/الرحا/لونيير
        (24.75, 26.75, 38.75, 40.75), # حرة خيبر
        (21.0, 24.75, 39.0, 41.75),   # حرة رهط/كشب/المدينة
        (17.5, 21.5, 40.5, 42.75),    # حرات الجنوب الغربي
        (26.5, 27.25, 41.75, 42.75),  # حرة هتيمة
        (25.5, 26.75, 43.25, 44.5)]   # مزارع القصيم (قمح شتوي)
inbox = lambda la, lo: any(a <= la < b and c <= lo < d for a, b, c, d in LAVA)
frac = {(c[0], c[1]): sum(c[2][:3]) / N2 for c in idx}
def nbavg(la, lo):
    v = [frac[(la + a * CH, lo + b * CH)] for a in (-1, 0, 1) for b in (-1, 0, 1) if (a, b) != (0, 0) and (la + a * CH, lo + b * CH) in frac and (la + a * CH, lo + b * CH) not in bad]
    return sum(v) / len(v) if len(v) >= 3 else 0
back = {k for k in bad if not west(*k) and not inbox(*k) and frac[k] <= .9 and nbavg(*k) >= .2}
print("unc: neighbour rule restores", sorted(back))
bad -= back
idx = [c for c in idx if (c[0], c[1]) not in bad]
# 6 ديسمبر (أبو مالك: المربع المخفي كان يبان أجرد): القطع المخفية تنعرض مظللة «قراءة غير مؤكدة» — صورة وحدة unc.png لكلها
unc = sorted(nm(list(k)) for k in bad)
try:
    import numpy as np
    from PIL import Image
    yy, xx = np.indices((1250, 1250)); st = ((yy + xx) % 9) < 2
    o = np.zeros((1250, 1250, 4), "uint8"); o[:] = (120, 120, 130, 40); o[st] = (105, 105, 118, 170)
    Image.fromarray(o, "RGBA").save(f"{out}/unc.png", optimize=True)
except Exception as e: print("unc.png", e); unc = []
spc = {(c[0], c[1]): sum(c[2][:3]) for c in idx}
sat = [c for c in sat if (c[0], c[1]) in spc]   # الاختيار (أكثر 150) بعدين في spring_satpick.py حسب ربيع الفياض نفسها
keep = {f"{c[0]:.2f}_{c[1]:.2f}.webp" for c in sat}
for f in os.listdir(f"{out}/sat"):
    if f not in keep: os.remove(f"{out}/sat/{f}")
print(f"::notice::hidden implausible chunks {len(bad)}")
# 22 نوفمبر: مقارنة قبل/بعد لكل جزء — تغيّر كبير مرة وحدة (×3 أو ÷3) أو قطع مخفية كثيرة = تنبيه للمطوّر يراجع (ما يوقف النشر)
qa = []
if len(bad) > 50: qa.append(f"قطع مخفية (أكثر من ربعها أخضر) كثيرة: {len(bad)}")
old = {(c[0], c[1]): sum(c[2][:3]) for c in pi.get("chunks", [])}
for bb, d, ix, sx in done:
    inb = lambda c: bb[0] <= c[1] + CH / 2 <= bb[2] and bb[1] <= c[0] + CH / 2 <= bb[3]
    o = sum(v for k, v in old.items() if inb(k)); n = sum(v for k, v in spc.items() if inb(k))
    km = lambda x: round(x * 0.0004)   # مربع 20 م = 0.0004 كم²
    if o > 0 and max(o, n) > 500000 and (n > 3 * o or n < o / 3):
        qa.append(f"الجزء {bb}: الربيع {km(o)} كم² → {km(n)} كم²")
if qa:
    open("spring-qa.md", "w").write("طبقة الربيع " + time.strftime("%Y-%m-%d") + ": تغيّر كبير يحتاج مراجعة (انتشر عادي)\n\n" + "\n".join("- " + x for x in qa) + "\n")
    print("::warning::spring layer QA: " + " · ".join(qa)[:1500])
gen = int(time.time()); a = max(asof)
json.dump({"v": 2, "gen": gen, "asof": a, "res": 0.0002, "ch": CH, "pal": pal, "chunks": sorted(idx), "nr": sorted(set(nrl)), "unc": unc}, open(f"{out}/index.json", "w"), ensure_ascii=False)
json.dump({"v": 1, "gen": gen, "asof": a, "res": 0.0001, "ch": CH, "chunks": sorted(sat)}, open(f"{out}/sat.json", "w"))
print(f"::notice::merged parts {len(done)} · spring chunks {len(idx)} · sat chunks {len(sat)} · asof {a}")
