"""خطوط خضرة النفود — علامة شك، مو تصنيف (5 ديسمبر، أبو مالك: «ممكن ناس تأتي من بعيد تظن انه ربيع؟»).
بالنفود الشجيرات (أرطى/غضا) تورق بعد المطر بممرات الكثبان، والعشب يطلع بنفس الممرات — القمر (10 م) ما يفرّق.
ما نغيّر الطبقة ولا حساب الفياض: نكتب قناع منفصل nf/{قطعة}.png (أبيض = خلية خضراء على خط كثبان داخل الرمال)
والخريطة (تجربة dalil_lab_nafud) تفتّح هالخلايا وتكتب بالبطاقة «ربيع أو شجيرات أورقت».
الكشف نفسه من spring_shrubs.py (خطوط نحيفة متوازية + داخل الرمال) بدون شرط «ثلثها متوسط/كثيف».
الاستخدام: python3 spring_nafud.py outd   (بعد spring_merge)"""
import os, sys, json, time
import numpy as np
from PIL import Image

sys.argv += [] if len(sys.argv) > 1 else ["outd"]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import spring_shrubs as S   # streaks() و sand_mask() — السكربت نفسه ما يشتغل (الدالة الرئيسية تحت __main__)

D = sys.argv[1]


def one(c):
    nm = f"{c[0]:.2f}_{c[1]:.2f}"; f = f"{D}/{nm}.png"
    if sum(c[2][:3]) < 50 or not os.path.exists(f): return None
    a = np.array(Image.open(f).convert("RGBA"))
    cls = np.zeros(a.shape[:2], np.uint8)
    for k, col in S.PAL.items():
        cls[(a[..., 0] == col[0]) & (a[..., 1] == col[1]) & (a[..., 2] == col[2]) & (a[..., 3] > 0)] = k
    sm = S.sand_mask(c[0], c[1])
    if not sm.any(): return None
    st = S.streaks(cls, **S.K) & sm
    if not st.any(): return None
    os.makedirs(f"{D}/nf", exist_ok=True)
    # صورة بلونين: شفاف + فيروزي (لون «غير مؤكد» مستقل: لا يبان «كثيف» ولا يختفي — أبو مالك: الباهت خلّى ربيعه الحقيقي كأنه لا شي)
    from scipy import ndimage as ndi
    # 5 ديسمبر: RGBA صريح — نسخة «P» مع optimize ضيّعت اللوحة بعد التوسيع وطلعت الخطوط سوداء عند الكل
    # التوسيع يمشي على الخلايا الخضراء بس (خطوتين، 40 م): يغطي حواف الخط الخضراء وما يمتد على الرمل
    #   (23:08 — أبو مالك: التوسيع بكل الاتجاهات ضاعف مساحة الفيروزي فوق الرمل)
    gr = (cls >= 1) & (cls <= 3)
    dm = ndi.binary_dilation(st, iterations=2, mask=gr) | st
    o = np.zeros(st.shape + (4,), np.uint8); o[dm] = (92, 168, 150, 255)
    Image.fromarray(o, "RGBA").save(f"{D}/nf/{nm}.png", optimize=True)
    return nm, int(st.sum()), int(((cls >= 1) & (cls <= 3)).sum())


if __name__ == "__main__":
    T0 = time.time()
    ix = json.load(open(f"{D}/index.json"))
    from multiprocessing import Pool
    with Pool(os.cpu_count() or 2) as pool: R = [r for r in pool.map(one, ix["chunks"], chunksize=8) if r]
    ix["nf"] = sorted(r[0] for r in R); ix["nfv"] = 2   # 2 = RGBA فيروزي (الخريطة ما ترسم القناع الأسود القديم)
    json.dump(ix, open(f"{D}/index.json", "w"), separators=(",", ":"))
    m = sum(r[1] for r in R); g = sum(r[2] for r in R)
    print(f"::notice::nafud streak mask: {m} cells ({100 * m / max(g, 1):.1f}% of green in those chunks) in {len(R)} chunks, {round(time.time() - T0)}s", flush=True)
