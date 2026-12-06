# تحديث دليل المستخدم (6 ديسمبر 2026): غلاف + محتويات جديدة + فصل «الجديد في ديسمبر»، وتُدمج مع الـPDF الحالي.
# لقطات الأقسام القديمة ما هي محفوظة بالمستودع، فالصفحات القديمة تبقى كما هي والجديد يُضاف قبل «معلومات عامة».
# python3 tools/guide/update_dec.py <مجلد العمل: fonts/ shots/ icon.png>  → يكتب html/*.html
import sys, os, html, importlib.util
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("content", os.path.join(here, "content.py")); C = importlib.util.module_from_spec(spec); spec.loader.exec_module(C)
W = sys.argv[1]; os.makedirs(f"{W}/html", exist_ok=True)
AR = "٠١٢٣٤٥٦٧٨٩"; ar = lambda n: "".join(AR[int(d)] for d in str(n))
e = html.escape
UPDATED = "6 ديسمبر 2026"
css = """
@font-face{font-family:N;src:url('../fonts/Tajawal-Regular.ttf')}
@font-face{font-family:N;font-weight:700;src:url('../fonts/Tajawal-Bold.ttf')}
@font-face{font-family:N;font-weight:800;src:url('../fonts/Tajawal-ExtraBold.ttf')}
@font-face{font-family:N;font-weight:600;src:url('../fonts/Tajawal-Medium.ttf')}
@page{size:A4;margin:0}
*{box-sizing:border-box} body{margin:0;font-family:N,"Noto Color Emoji",sans-serif;color:#2A241C;direction:rtl}
.pg{width:210mm;height:297mm;padding:14mm 13mm;page-break-after:always;position:relative;overflow:hidden;background:#FBF8F2}
.cover{background:linear-gradient(170deg,#F6EEDD,#EADBBE);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.cover img{width:46mm;border-radius:10mm;box-shadow:0 6px 20px #0003} .cover h1{font-size:46pt;margin:14mm 0 2mm;font-weight:800} .cover h2{font-size:21pt;color:#8A6A3A;font-weight:700;margin:0}
.pill{display:inline-block;margin-top:9mm;background:#fff;border-radius:99px;padding:2.5mm 7mm;font-size:13pt} .by{margin-top:12mm;color:#6b5d48;font-size:11pt}
.toc h1{font-size:26pt;color:#8A6A3A;border-bottom:2px solid #E2CFA8;padding-bottom:3mm;font-weight:800} .toc .c{margin:5mm 0;font-size:15pt;font-weight:700} .toc .s{font-size:10.5pt;color:#7a6b55;font-weight:400;margin-top:1.5mm;line-height:1.7}
.toc .c.new{background:#FFF6DD;border:1px solid #F0D99A;border-radius:4mm;padding:3mm 4mm}
.chap{background:#C8964E;color:#fff;border-radius:5mm;padding:4mm 6mm;display:flex;align-items:center;gap:4mm;font-size:21pt;font-weight:800;margin-bottom:5mm}
.chap .n{width:12mm;height:12mm;border-radius:50%;background:#2A241C;display:grid;place-items:center;font-size:16pt}
.card{background:#fff;border:1px solid #E8DCC6;border-radius:5mm;padding:6mm}
.card h3{margin:0;font-size:18pt;color:#8A5A1A;display:flex;align-items:center;gap:3mm;font-weight:800} .b{font-size:9.5pt;color:#fff;background:#2F7D4A;border-radius:99px;padding:.8mm 3mm;font-weight:700} .b.m{background:#C8964E}
.intro{color:#6b5d48;font-size:11.5pt;margin:2mm 0 5mm;line-height:1.7}
.row{display:flex;gap:7mm;align-items:flex-start} .shot{flex:0 0 66mm} .shot img{width:66mm;border-radius:6mm;border:1px solid #ddd;box-shadow:0 3px 12px #0002}
ol{margin:0;padding:0;list-style:none;flex:1} li{display:flex;gap:3mm;margin-bottom:4mm;font-size:11.5pt;line-height:1.65}
li .k{flex:0 0 7mm;height:7mm;border-radius:50%;background:#2A241C;color:#E8C48A;display:grid;place-items:center;font-size:10pt;font-weight:700} li b{display:block;font-size:12pt}
.tip{margin-top:5mm;background:#FFF6DD;border:1px solid #F0D99A;border-radius:4mm;padding:3mm 4mm;font-size:11pt;line-height:1.7}
.tight li{font-size:10.5pt;line-height:1.5;margin-bottom:2.4mm}.tight li b{font-size:11pt}.tight .tip{margin-top:3mm}
.foot{position:absolute;bottom:7mm;left:13mm;right:13mm;display:flex;justify-content:space-between;font-size:8.5pt;color:#a08f74}
"""
NEW = ("الجديد في ديسمبر", [
 dict(t="🌱 طبقة الربيع على الخريطة", b="جديد", img="spring-layer", intro="شوف الربيع نفسه على الخريطة من صور الأقمار الصناعية بدقة عالية، فوق أي مكان في المملكة.", items=[
  ("زر «🌱 الربيع»", "على يمين الخريطة. يشغّل الطبقة ويطفيها."),
  ("الألوان", "أخضر فاتح = ربيع خفيف، أخضر = متوسط، أخضر غامق = كثيف. البنفسجي = خضرة دائمة (شجر أو مزارع)."),
  ("قرّب تشوف التفاصيل", "من قريب تطلع كل بقعة بحدودها الحقيقية مثل ما صوّرها القمر."),
  ("وش يعني الأخضر؟", "نبات طلع بعد المطر."),
  ("تتحدث باستمرار", "مع كل صور جديدة من القمر. تاريخ الصورة مكتوب في بطاقة أي نقطة."),
  ("اضغط أي بقعة", "تطلع لك قراءة الربيع في المكان، و«صورة أحدث» تفتح صورة القمر عشان تتأكد بعينك.")],
  tip="شغّل الطبقة وقرّب على منطقتك، وابحث عن البقع العريضة الكثيفة: هذي أكثر أماكن الربيع ثقة."),
 dict(t="🟫 خطوط النفود", b="جديد", img="nafud", intro="في الرمال تورق شجيرات الأرطى والغضا بعد المطر في ممرات الكثبان، والقمر ما يفرّق بينها وبين العشب. عشان كذا لها لون خاص.", items=[
  ("لون بني باهت", "خطوط النفود الرفيعة تطلع بني، وفي مفتاح الطبقة «نفود: شجيرات غالبًا». تبقى ظاهرة بس ما تنخدع فيها من بعيد."),
  ("اضغط على الخط", "تقول البطاقة: «ربيع أو شجيرات أورقت بعد المطر — القمر ما يفرّق بينها في النفود · بلّغ إذا كنت فيه»."),
  ("البقع العريضة خضراء", "البقع الواسعة بين الخطوط تبقى بلونها الأخضر، وهي غالبًا ربيع حقيقي."),
  ("خارج الرمال ما يتغير شي", "الفياض والروضات والشعاب والأودية بألوانها العادية."),
  ("بطاقة البر", "إذا أغلب الخضرة حولك خطوط نفود، تقول «خضرة النفود» بدل «ربيع»."),
  ("بلاغك يحسم", "إذا كنت في النفود، بلّغ «ربيع عندك؟»، فيشوف بلاغك كل من يفتح المكان بعدك.")],
  tip="البني يعني: غالبًا شجيرات، وممكن يكون معها عشب. القرار للبلاغ الميداني."),
 dict(t="📍 بطاقة النقطة", b="محسّن", img="point-card", intro="اضغط أي مكان على الخريطة، وتطلع لك بطاقة فيها كل اللي تحتاجه عنه.", items=[
  ("المسافة والاتجاه", "كم يبعد عنك وبأي جهة، وإحداثياته."),
  ("قراءة الربيع", "من طبقة الربيع الدقيقة مع تاريخ الصورة، مثل «🌱 ربيع خفيف · صورة ٣ ديسمبر»."),
  ("📍 البلاغ الميداني أولًا", "إذا أحد بلّغ عن الربيع خلال أسبوعين وعلى بعد كيلو، يطلع بلاغه فوق قراءة القمر."),
  ("🛰️ صورة أحدث", "تفتح أحدث صورة من القمر الصناعي للمكان، والدوائر الغامقة مزارع."),
  ("اسحب لتحت", "تقفل البطاقة مثل ✕، وأثناء التوجيه تصغر بدل ما تنقفل."),
  ("الأزرار", "على الخريطة · بالبوصلة · خرائط Google · حفظ في أماكني.")],
  tip="إذا ما تشوف إلا صورة قديمة (أكثر من أسبوع)، بلاغ الميدان أصدق من القمر."),
 dict(t="🌿 الفياض الخضراء — حسب قلب المكان", b="محسّن", img="fayd-core", intro="القائمة صارت تحكم على المكان نفسه: قلب القاع أو الفيضة أو الروضة، مو اللي حولها.", items=[
  ("«الفياض الخضرا»", "بس الأماكن اللي قلبها فيه ربيع متوسط أو كثيف حسب القمر."),
  ("«🌱 بدايات أولى»", "المكان اللي قلبه فيه خضرة خفيفة بس."),
  ("قلبه أجرد؟ ما يطلع", "حتى لو حوله أخضر. والربيع اللي حوله يبقى ظاهر على الخريطة."),
  ("الدرجة أدق", "ما تزيد عن اللي تشوفه طبقة الربيع الدقيقة، فما تطلع «متوسط» لمكان خفيف."),
  ("البلاغ الميداني", "إذا فيه بلاغ مؤكد من داخل المكان، يبقى ظاهر مهما قال القمر.")],
  tip="مثل الصورة: قاع وسطه ما اخضر وحوله أخضر. غالبًا فيه ماء أو طين، والعشب يطلع فيه بعد ما ينشف."),
 dict(t="✨ تحسينات أخرى", b="محسّن", img=None, intro="تحسينات وصلت للجميع في هذا التحديث.", items=[
  ("أسماء المدن أوضح", "أسماء المدن والبلدات تطلع فوق كل شي على الخريطة، حتى من بعيد."),
  ("شاشة السيارة", "على شاشات السيارات العريضة يترتب التطبيق تلقائيًا بعمودين، والآيفون والجوالات ما تتأثر."),
  ("التوجيه", "المسافة الباقية بخط كبير على بطاقة التوجيه."),
  ("تسجيل المسار", "المسار السابق يبقى باهت تحت الجديد وأنت تسجّل، ويبقى ظاهر لو قفلت التطبيق وفتحته."),
  ("بطاقة الربيع في «البر»", "تقول «بقع ربيع» وتسمّي أقربها إذا فيه ربيع حولك، بدل «جرداء»."),
  ("خرائط المناطق", "تحميلها صار أسرع وأثبت."),
  ("الجوالات القديمة", "الخريطة تشتغل في جوالات أندرويد القديمة وفي الشبكة الضعيفة.")],
  tip="إذا ما تشوف الجديد: اقفل التطبيق وافتحه مرة أو مرتين."),
])
def page(body): return f'<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>'
def write(name, body): open(f"{W}/html/{name}.html", "w").write(page(body))
write("cover", f'<div class="pg cover"><img src="../icon.png"><h1>دليل المستخدم</h1><h2>دليل — بوصلة البر</h2><div class="pill">آخر تحديث: {e(UPDATED)}</div><div class="by">تصميم وتطوير: أبو مالك اللهيبي</div></div>')
chs = list(C.CH) + [NEW]
toc = "".join(f'<div class="c{" new" if i == len(chs) - 1 else ""}">{ar(i+1)}. {e(t)}{" 🆕" if i == len(chs) - 1 else ""}<div class="s">{" · ".join(e(s["t"]) for s in secs)}</div></div>' for i, (t, secs) in enumerate(chs))
write("toc", f'<div class="pg toc"><h1>المحتويات</h1>{toc}</div>')
start = int(sys.argv[2]) if len(sys.argv) > 2 else 59
for si, s in enumerate(NEW[1]):
    badge = f'<span class="b{" m" if s["b"] == "محسّن" else ""}">{e(s["b"])}</span>'
    items = "".join(f'<li><span class="k">{ar(k+1)}</span><span><b>{e(a)}</b>{e(d)}</span></li>' for k, (a, d) in enumerate(s["items"]))
    tip = f'<div class="tip">💡 {e(s["tip"])}</div>'
    chap = f'<div class="chap"><span class="n">{ar(len(chs))}</span>{e(NEW[0])}</div>' if si == 0 else ""
    shot = f'<div class="shot"><img src="../shots/{s["img"]}.jpg"></div>' if s["img"] else ""
    write(f"new{si+1}", f'<div class="pg">{chap}<div class="card"><h3>{e(s["t"])} {badge}</h3><div class="intro">{e(s["intro"])}</div><div class="row">{shot}<ol>{items}</ol></div>{tip}</div><div class="foot"><span>دليل — بوصلة البر · دليل المستخدم</span><span>{ar(start + si)}</span></div></div>')
# 6 ديسمبر (أبو مالك: «لا تذكر اسم قمر ولا روابط ولا مواقع حتى نحتفظ بفكرتنا»): صفحات قديمة فيها أسماء مصادر تنبني من جديد (اللقطة مقصوصة من الصورة القديمة)
FIX = {14: [("فضائي، OSM.", "فضائي، شوارع.")],
       20: [("يفتح صورة الخضرة لنفس المكان من Copernicus لآخر ١٠ أيام، تشوف بعينك.", "يفتح أحدث صورة من القمر الصناعي لنفس المكان، تشوف بعينك.")],
       36: [("أكثر الفياض اخضرارًا من صور القمر الصناعي Sentinel‑2 (دقة ١٠ م)، تتحدث كل يوم، وتشتغل بالبر بدون نت.", "أكثر الفياض اخضرارًا من صور الأقمار الصناعية، تتحدث باستمرار، وتشتغل بالبر بدون نت.")],
       41: [("من صور أقمار NASA حول أي مكان.", "من صور الأقمار الصناعية حول أي مكان.")]}
pno = 3
for ci, (ct, secs) in enumerate(C.CH):
    for si, s0 in enumerate(secs):
        if pno in FIX:
            s1 = dict(s0); fx = lambda t: [t := t.replace(a, b) for a, b in FIX[pno]][-1]
            s1["intro"] = fx(s1["intro"]); s1["tip"] = fx(s1.get("tip") or ""); s1["t"] = fx(s1["t"]); s1["items"] = [(fx(a), fx(d)) for a, d in s1["items"]]
            badge = f'<span class="b{" m" if s1.get("b") == "محسّن" else ""}">{e(s1["b"])}</span>' if s1.get("b") else ""
            items = "".join(f'<li><span class="k">{ar(k+1)}</span><span><b>{e(a)}</b>{e(d)}</span></li>' for k, (a, d) in enumerate(s1["items"]))
            tip = f'<div class="tip">💡 {e(s1["tip"])}</div>' if s1.get("tip") else ""
            chap = f'<div class="chap"><span class="n">{ar(ci+1)}</span>{e(ct)}</div>' if si == 0 else ""
            write(f"old{pno}", f'<div class="pg{" tight" if len(s1["items"]) > 7 else ""}">{chap}<div class="card"><h3>{e(s1["t"])} {badge}</h3><div class="intro">{e(s1["intro"])}</div><div class="row"><div class="shot"><img src="../shots/old{pno}.jpg"></div><ol>{items}</ol></div>{tip}</div><div class="foot"><span>دليل — بوصلة البر · دليل المستخدم</span><span>{ar(pno)}</span></div></div>')
        pno += 1
write("info", """<div class="pg"><div class="chap"><span class="n">ℹ</span>معلومات عامة</div><div class="card"><ol style="display:block">
<li style="display:block"><b>التطبيق</b>دليل - بوصلة البر. مجاني بالكامل وبدون تسجيل حساب.</li>
<li style="display:block"><b>وين تلقاه</b>الآيفون من App Store، والأندرويد من Google Play (ابحث «دليل بوصلة البر»)، أو افتح dalilbarr.com من جوالك ويوديك للمتجر المناسب.</li>
<li style="display:block"><b>الخصوصية</b>موقعك ما يُحفظ عندنا. أماكنك في جوالك. مواقع الغرفة تنتقل بين الأعضاء ولا تُخزَّن، والرسائل الصوتية تنحذف بعد ساعة.</li>
<li style="display:block"><b>الدعم والاقتراحات</b>dalilbarr.app@gmail.com</li>
<li style="display:block"><b>البيانات</b>الربيع والأمطار والطقس من صور أقمار صناعية وبيانات طقس من مصادر معتمدة، نعالجها بطريقتنا الخاصة في دليل.</li>
</ol><div class="tip">⚠️ الطقس والرادار والفقع تقديرات تساعدك تقرر، والإنذارات الرسمية من المركز الوطني للأرصاد.</div></div></div>""")
print("ok", len(NEW[1]), "new pages + fixed", sorted(FIX), "+ info")
