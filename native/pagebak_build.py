# آيفون 1.14 (27 ديسمبر 2026): نسخة احتياطية من صفحات دليل داخل التطبيق (www/app).
# تُستخدم بس لو صفحة النت ما فتحت (offline.html ← app/index.html) — الصفحات الأساسية تبقى من النت دايم.
# الملفات = نفس قائمة SHELL بملف الخدمة (sw.js) من فرع main، يعني نفس اللي يشتغل بدون نت عادة.
# الاستخدام (من مجلد المستودع، بعد: git fetch --depth=1 origin main):
#   python3 native/pagebak_build.py FETCH_HEAD native/www/app
import os, re, subprocess, sys, io, tarfile, json
from urllib.parse import unquote

ref, out = sys.argv[1], sys.argv[2]
sw = subprocess.check_output(["git", "show", ref + ":sw.js"]).decode("utf-8")
m = re.search(r"const SHELL=\[(.*?)\];", sw, re.S)
if not m: sys.exit("no SHELL in sw.js")
paths = []
for u in re.findall(r"'([^']+)'", m.group(1)):
    p = unquote(u.split("?")[0]).lstrip("./") if u not in ("./",) else "index.html"
    if p and p not in paths: paths.append(p)
# آخر نسخة من الفياض والفقع وقت البناء (ملف الخدمة يحفظها عادة) — قديمة بس أحسن من لا شي
for p in ("data/fayd.json", "data/fq.json"):
    if p not in paths: paths.append(p)
tar = subprocess.check_output(["git", "archive", "--format=tar", ref, "--"] + paths)
os.makedirs(out, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(tar)) as t:
    t.extractall(out)
# سطر يشغّل pagebak.js أول شي بالصفحتين (قبل أي سكربت ثاني)
tag = '<script src="pagebak.js"></script>'
for f in ("index.html", "map.html"):
    fp = os.path.join(out, f)
    s = open(fp, encoding="utf-8").read()
    if tag not in s:
        s2 = re.sub(r"<head([^>]*)>", lambda mm: mm.group(0) + tag, s, count=1)
        if s2 == s: sys.exit("no <head> in " + f)
        open(fp, "w", encoding="utf-8").write(s2)
here = os.path.dirname(os.path.abspath(__file__))
open(os.path.join(out, "pagebak.js"), "w", encoding="utf-8").write(open(os.path.join(here, "pagebak.js"), encoding="utf-8").read())
tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(out) for f in fs)
miss = [p for p in paths if not os.path.exists(os.path.join(out, p))]
print(json.dumps({"files": len(paths), "mb": round(tot / 1048576, 1), "missing": miss}, ensure_ascii=False))
if miss or tot < 3_000_000 or tot > 25_000_000: sys.exit("pagebak bad")
