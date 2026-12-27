// روابط دليل القصيرة على dalilbarr.com (Cloudflare Worker)
//   dalilbarr.com/r/789014/0000  → صفحة دعوة غرفة الرحلة (بطاقة واتساب + زر يفتح التطبيق)
//   dalilbarr.com                → صفحة التطبيق في App Store (والأندرويد → Google Play)
//   dalilbarr.com/t#…           → صفحة مسار مشترك (18 نوفمبر)
//   /.well-known/apple-app-site-association → لفتح التطبيق مباشرة من 1.5 فما فوق
//   /.well-known/assetlinks.json → نفس الشي للأندرويد (4 ديسمبر)
const APP = "https://f10f100a-debug.github.io/dalil-app/";
const STORE = "https://apps.apple.com/app/id6822651903";
const PLAY = "https://play.google.com/store/apps/details?id=com.alluhaybi.dalil";   // 29 نوفمبر: دليل للأندرويد نزل على Google Play
const GUIDE = "https://f10f100a-debug.github.io/dalil-app/guide/";   // 30 نوفمبر: صفحات خفيفة بدل PDF 15.7 ميجا (الـPDF من زر فوق)
const OG_IMG = APP + "assets/og-room.jpg", ICON = APP + "assets/icon-192.png";
// 13 ديسمبر (تجربة dalil_lab_satlink): /s?lat=&lng= → صورة أحدث للنقطة. العنوان سر بإعدادات السيرفر (SAT_BASE) من المستودع الخاص — ما هو بالكود العام
//   (كان يتعبّى بالكود وقت النشر، بس نشر Cloudflare التلقائي من GitHub يرجّع الكود الخام فيضيع — السر يبقى)
function satGo(url, env) {
  const SAT_BASE = (env && env.SAT_BASE) || "";
  const la = parseFloat(url.searchParams.get("lat")), lo = parseFloat(url.searchParams.get("lng"));
  if (!/^https:\/\//.test(SAT_BASE) || !(la > 10 && la < 35 && lo > 30 && lo < 60)) return new Response("", { status: 404 });
  const d = (t) => new Date(t).toISOString().slice(0, 10), u = new URL(SAT_BASE);
  u.searchParams.set("zoom", "14"); u.searchParams.set("lat", la.toFixed(5)); u.searchParams.set("lng", lo.toFixed(5));
  u.searchParams.set("fromTime", d(Date.now() - 14 * 864e5) + "T00:00:00.000Z"); u.searchParams.set("toTime", d(Date.now()) + "T23:59:59.999Z");
  // صفحة صغيرة بدل التحويل المباشر: تبين «جاري الفتح» وزر يدوي (سفاري بالآيفون كان يعلق على صفحة بيضا)
  const t = u.toString().replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="1;url=' + t + '"><title>دليل</title></head>'
    + '<body style="font-family:-apple-system,system-ui,sans-serif;background:#F2EFE9;color:#3b2f1e;text-align:center;padding:60px 20px">'
    + '<p style="font-size:18px">جاري فتح صورة النقطة…</p><p style="font-size:14px;opacity:.7">الموقع ثقيل شوي، ممكن ياخذ ثواني</p>'
    + '<a href="' + t + '" rel="noreferrer" style="display:inline-block;margin-top:18px;padding:14px 26px;border-radius:14px;background:#2E7D52;color:#fff;text-decoration:none;font-size:17px">افتح الصورة</a>'
    + '</body></html>';
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
// 15 ديسمبر (تجربة dalil_lab_satimg): صورة النقطة داخل دليل — من سيرفرنا، بدون رابط أو اسم مصدر
//   /img/l?lat=&lng=      → آخر صور صافية للنقطة (تواريخ)
//   /img/p?id=&lat=&lng=  → الصورة نفسها (مربع ~2.2 كم حول النقطة)
//   الإعدادات (العناوين) سر بالسيرفر IMG_CFG من المستودع الخاص — ما هي بالكود العام
// ألوان «الخضرة»: الجرداء بيج رملي، والأخضر يبدأ مع العشب (0–255 بعد التدريج)
const GSTOPS = [[0, 236, 224, 196], [45, 230, 216, 178], [62, 214, 226, 160], [110, 150, 200, 110], [170, 70, 150, 75], [215, 30, 110, 55], [255, 10, 70, 35]];
const GCM = (() => { const iv = []; for (let i = 0; i < 256; i += 8) { const c = (v) => { for (let k = 0; k < GSTOPS.length - 1; k++) { const a = GSTOPS[k], b = GSTOPS[k + 1]; if (v >= a[0] && v <= b[0]) { const t = (v - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * t)).concat(255); } } return [10, 70, 35, 255]; }; iv.push([[i, i + 8], c(i + 4)]); } return "&colormap=" + encodeURIComponent(JSON.stringify(iv)); })();
const ll = (url) => { const la = parseFloat(url.searchParams.get("lat")), lo = parseFloat(url.searchParams.get("lng")); return la > 10 && la < 35 && lo > 30 && lo < 60 ? [la, lo] : null; };
async function imgRoute(req, url, env, ctx) {
  let C = null; try { C = JSON.parse((env && env.IMG_CFG) || ""); } catch (e) {}
  const P = ll(url); if (!C || !P) return new Response("", { status: 404 });
  const cache = caches.default, ck = new Request(url.toString(), req); const hit = await cache.match(ck); if (hit) return hit;
  const [la, lo] = P; let res;
  if (url.pathname === "/img/l") {
    const to = new Date(), from = new Date(Date.now() - 30 * 864e5);
    const body = { collections: [C.col], intersects: { type: "Point", coordinates: [lo, la] }, datetime: from.toISOString() + "/" + to.toISOString(), limit: 24, sortby: [{ field: "datetime", direction: "desc" }], query: { [C.cc]: { lt: 60 } } };
    const r = await fetch(C.stac, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!r || !r.ok) return new Response(JSON.stringify({ imgs: [], err: 1 }), { status: 502, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
    const j = await r.json(), seen = new Set(), imgs = [];
    for (const f of j.features || []) { const d = String((f.properties || {}).datetime || "").slice(0, 10); if (!d || seen.has(d)) continue; seen.add(d); imgs.push({ id: f.id, d, cc: Math.round((f.properties || {})[C.cc] || 0) }); if (imgs.length >= 6) break; }
    res = new Response(JSON.stringify({ imgs }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=10800", "access-control-allow-origin": "*" } });
  } else if (url.pathname === "/img/p") {
    const id = url.searchParams.get("id") || ""; if (!/^[A-Za-z0-9_.-]{10,80}$/.test(id)) return new Response("", { status: 404 });
    const dy = 0.0135, dx = dy / Math.cos(la * Math.PI / 180), b = [lo - dx, la - dy, lo + dx, la + dy].map((v) => v.toFixed(5)).join(",");
    // m=g «الخضرة»: مؤشر النبات ملوّن (أخضر = عشب) · غيره: ألوان طبيعية مع تباين أوضح للبر
    const G = url.searchParams.get("m") === "g", E = encodeURIComponent;
    const base = "collection=" + E(C.col) + "&item=" + E(id), tail = "&nodata=0";
    const qs = G ? [base + C.green + GCM + tail, base + C.green + "&colormap_name=ylgn" + tail] : [base + "&assets=" + E(C.assets) + "&asset_bidx=" + E(C.bidx) + "&color_formula=" + E(C.cf || "") + tail];
    let r = null;
    const why = [];
    outer: for (const q of qs) for (const u of [C.data + "/item/bbox/" + b + "/400x400.png?" + q, C.data + "/item/crop/" + b + ".png?" + q + "&width=400&height=400"]) { r = await fetch(u).catch((e) => (why.push("x:" + String(e).slice(0, 80)), null)); if (r && r.ok && /image/.test(r.headers.get("content-type") || "")) break outer; if (r) why.push(r.status + ":" + (await r.text().catch(() => "")).slice(0, 120)); r = null; }
    if (!r) return new Response(url.searchParams.get("dbg") ? JSON.stringify(why) : "", { status: 502, headers: { "cache-control": "no-store" } });
    res = new Response(r.body, { headers: { "content-type": "image/png", "cache-control": "public, max-age=2592000, immutable", "access-control-allow-origin": "*" } });
  } else return new Response("", { status: 404 });
  ctx && ctx.waitUntil && ctx.waitUntil(cache.put(ck, res.clone()));
  return res;
}
// 4 ديسمبر: Android App Links — بصمة شهادة توقيع التطبيق في Google Play (Play Console ← توقيع التطبيق)
const ASSETLINKS = [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.alluhaybi.dalil",
  sha256_cert_fingerprints: ["9B:8C:2F:99:D6:27:97:79:14:41:21:D4:08:FC:76:19:BE:BD:AB:62:1F:11:E3:5F:DF:08:03:1D:F9:EB:5E:08"] } }];
// زر «افتح في دليل» على الأندرويد: intent:// يفتح التطبيق، وإذا ما هو مثبّت (أو نسخة قديمة) يروح لـ Google Play
const andIntent = (path) => "intent://" + path + "#Intent;scheme=dalil;package=com.alluhaybi.dalil;S.browser_fallback_url=" + encodeURIComponent(PLAY) + ";end";
const AASA = {
  applinks: { details: [{ appIDs: ["M3FNP2GR5Z.com.alluhaybi.dalil"], components: [{ "/": "/r/*" }, { "/": "/t", "comment": "مسار مشترك" }, { "/": "/t/*" }, { "/": "/p/*", "comment": "أرسل موقعي (1.11)" }, { "/": "/f/*", "comment": "رابط فيضة (محجوز)" }] }] },
};

// 27 ديسمبر (أبو مالك): اشتراك الطقس التجاري — ممر للجوالات (تجربة dalil_lab_ompx)
//   /om/f?… = التوقعات، /om/a?… = جودة الهوا. المفتاح سر بالوركر (OPEN_METEO_KEY) ما يطلع للصفحة.
//   لو المفتاح ناقص أو الرابط المدفوع فشل ← المجاني كما كان. ذاكرة 10 دقايق لنفس الطلب.
const OM_ORIG = new Set(["https://f10f100a-debug.github.io", "https://dalilbarr.com", "capacitor://localhost", "http://localhost:8765"]);
async function omRoute(req, url, env, ctx) {
  const o = req.headers.get("origin") || "";
  const cors = { "access-control-allow-origin": OM_ORIG.has(o) ? o : "https://f10f100a-debug.github.io", "vary": "Origin" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "GET", "access-control-max-age": "86400" } });
  if (req.method !== "GET" || !OM_ORIG.has(o)) return new Response("", { status: 403, headers: cors });
  const sp = new URLSearchParams(url.search); sp.delete("apikey");
  const q = sp.toString();
  if (!q || q.length > 6000 || !sp.get("latitude") || !sp.get("longitude")) return new Response("", { status: 400, headers: cors });
  const air = url.pathname === "/om/a";
  const free = (air ? "https://air-quality-api.open-meteo.com/v1/air-quality?" : "https://api.open-meteo.com/v1/forecast?") + q;
  const cache = caches.default, ck = new Request("https://dalilbarr.com/om-cache/" + (air ? "a" : "f") + "?" + q);
  const hit = await cache.match(ck);
  if (hit) { const h = new Headers(hit.headers); for (const k in cors) h.set(k, cors[k]); h.set("x-om", (h.get("x-om") || "") + "-c"); return new Response(hit.body, { status: hit.status, headers: h }); }
  const key = (env && env.OPEN_METEO_KEY) || "";
  let r = null, how = "free";
  if (key) {
    const paid = (air ? "https://customer-air-quality-api.open-meteo.com/v1/air-quality?" : "https://customer-api.open-meteo.com/v1/forecast?") + q + "&apikey=" + encodeURIComponent(key);
    r = await fetch(paid, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (r && r.ok) how = "paid"; else r = null;
  }
  if (!r) r = await fetch(free).catch(() => null);
  if (!r) return new Response("", { status: 502, headers: cors });
  const body = await r.arrayBuffer();
  const res = new Response(body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store", "x-om": how, ...cors } });
  if (r.ok) { const c = new Response(body, { headers: { "content-type": res.headers.get("content-type"), "cache-control": "public, max-age=600", "x-om": how } }); ctx.waitUntil(cache.put(ck, c)); }
  return res;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.hostname.startsWith("www.")) { url.hostname = url.hostname.slice(4); return Response.redirect(url.toString(), 301); }
    const p = url.pathname;
    if (p === "/.well-known/apple-app-site-association" || p === "/apple-app-site-association")
      return new Response(JSON.stringify(AASA), { headers: { "content-type": "application/json", "cache-control": "max-age=3600" } });
    if (p === "/om/f" || p === "/om/a") return omRoute(req, url, env, ctx);
    if (p === "/s") return satGo(url, env);
    if (p === "/img/l" || p === "/img/p") return imgRoute(req, url, env, ctx);
    if (p === "/gm") return gmResolve(url);   // 4 ديسمبر: رابط قوقل ماب المختصر → إحداثيات
    if (p === "/.well-known/assetlinks.json")
      return new Response(JSON.stringify(ASSETLINKS), { headers: { "content-type": "application/json", "cache-control": "max-age=3600" } });
    const m = p.match(/^\/r\/(\d{4,8})(?:\/([0-9A-Za-z]{1,12}))?\/?$/);
    // الرمز من المسار أو ?p= — أرقام وحروف إنجليزية فقط، وإلا يُتجاهل (حماية من حقن الصفحة)
    if (m) { const pin = m[2] || url.searchParams.get("p") || ""; return room(m[1], /^[0-9A-Za-z]{1,12}$/.test(pin) ? pin : ""); }
    // 18 نوفمبر: مسار مشترك dalilbarr.com/t#… → صفحة المسار (المتصفح ينقل اللي بعد # مع التحويل، والمسار ما يوصل السيرفر أبد)
    // نعرض الصفحة نفسها من dalilbarr.com (العنوان يبقى dalilbarr.com — أوثق للناس من github.io)
    // 19 نوفمبر: رابط المسار القصير dalilbarr.com/t/ID (7 حروف) — المسار محفوظ 30 يوم في Supabase (share_track/get_track)
    const tm = p.match(/^\/t\/([2-9A-Za-z]{7})\/?$/);
    if (tm) return shortTrack(tm[1]);
    if (p === "/t" || p === "/t/") {
      const r = await fetch(APP + "t/?v=677", { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
      if (r && r.ok) return new Response(await r.text(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=3600" } });
      return new Response(null, { status: 302, headers: { location: APP + "t/" } });
    }
    // 19 نوفمبر: «أرسل موقعي» dalilbarr.com/p/lat,lng → صفحة فيها: افتح في دليل · قوقل ماب · حمّل دليل (عند اللي ما عنده دليل 1.11)
    // الرابط القصير dalilbarr.com/p/k9Fz2Qxa1 (9 حروف = الإحداثيات بدقة ~1 م) أو الطويل /p/lat,lng
    const ps = p.match(/^\/p\/([0-9A-Za-z]{9})\/?$/);
    if (ps) { const d = pDec(ps[1]); if (d && Math.abs(d[0]) <= 90 && Math.abs(d[1]) <= 180) return place(d[0].toFixed(5), d[1].toFixed(5), ps[1]); }
    const pm = p.match(/^\/p\/(-?\d{1,2}(?:\.\d{1,7})?),(-?\d{1,3}(?:\.\d{1,7})?)\/?$/);
    if (pm) { const la = +pm[1], lo = +pm[2]; if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) return place(pm[1], pm[2]); }
    // 30 نوفمبر (أبو مالك: «روابط مختصرة للمتجرين»): dalilbarr.com/ios و dalilbarr.com/android
    if (/^\/(ios|iphone|apple)\/?$/i.test(p)) return Response.redirect(STORE, 302);
    if (/^\/(android|play|google)\/?$/i.test(p)) return Response.redirect(PLAY, 302);
    if (p === "/" || p === "") return Response.redirect(/Android/i.test(req.headers.get("user-agent") || "") ? PLAY : STORE, 302);
    // 18 ديسمبر (أبو مالك: رابط «الخصوصية» بشاشة دليل بلس يطلع «الرابط غير صحيح»): نعرض صفحة الخصوصية من dalilbarr.com نفسه — أبل تفتح هذا الرابط بالمراجعة
    if (/^\/privacy(\.html)?\/?$/i.test(p)) {
      const r = await fetch(APP + "privacy.html", { cf: { cacheTtl: 3600, cacheEverything: true } }).catch(() => null);
      if (r && r.ok) return new Response(await r.text(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=3600" } });
      return new Response(null, { status: 302, headers: { location: APP + "privacy.html" } });
    }
    // 27 ديسمبر (قوقل بلاي يطلب رابط «بنود الخدمة»): نفس طريقة الخصوصية لصفحة الشروط والدعم (روابطها الداخلية)
    const tsm = p.match(/^\/(terms|support)(\.html)?\/?$/i);
    if (tsm) {
      const pg = tsm[1].toLowerCase() + ".html";
      const r = await fetch(APP + pg, { cf: { cacheTtl: 3600, cacheEverything: true } }).catch(() => null);
      if (r && r.ok) return new Response(await r.text(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=3600" } });
      return new Response(null, { status: 302, headers: { location: APP + pg } });
    }
    // دليل المستخدم (PDF على Google Drive) — نغيّر الرابط هنا فقط إذا تحدّث الدليل
    if (/^\/(guide|dalil|manual|دليل)\/?$/i.test(decodeURIComponent(p))) return Response.redirect(GUIDE, 302);
    return new Response("الرابط غير صحيح", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  },
};

function room(code, pin) {
  const q = "room=" + code + (pin ? "&pin=" + encodeURIComponent(pin) : "");
  const web = APP + "?" + q, scheme = "dalil://room?code=" + code + (pin ? "&pin=" + encodeURIComponent(pin) : "");
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>دليل — دعوة لغرفة الرحلة</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="دليل — بوصلة البر">
<meta property="og:title" content="🏕️ تعال انضم لنا في غرفة الرحلة"><meta property="og:description" content="اضغط هنا وتدخل الغرفة على طول — نتكلم بالصوت مثل اللاسلكي ونشوف مواقع بعض في البر">
<meta property="og:image" content="${OG_IMG}"><meta property="og:image:width" content="800"><meta property="og:image:height" content="800">
<meta property="og:url" content="https://dalilbarr.com/r/${code}${pin ? "/" + pin : ""}"><meta name="twitter:card" content="summary_large_image">
<meta name="apple-itunes-app" content="app-id=6822651903, app-argument=${web}">
<meta name="theme-color" content="#F2EFE9">
<style>
:root{--bg:#F2EFE9;--card:#fff;--ink:#2B2620;--dim:#7A6F62;--gold:#B8872E;--line:#E4DCCF}
@media (prefers-color-scheme:dark){:root{--bg:#1C1915;--card:#26221C;--ink:#F2EDE4;--dim:#B3A794;--line:#3A342B}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--ink);font:17px/1.6 -apple-system,"SF Arabic","Segoe UI",Tahoma,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px 16px}
.c{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:24px;padding:28px 22px;text-align:center}
img{width:96px;height:96px;border-radius:22px}h1{font-size:23px;margin:14px 0 4px}p{color:var(--dim);margin:0 0 20px}
.code{display:inline-block;background:var(--bg);border-radius:12px;padding:6px 14px;margin-bottom:20px;font-weight:700;letter-spacing:1px}
a.b{display:block;text-decoration:none;border-radius:16px;padding:15px;font-weight:700;margin-top:10px}
.g{background:var(--gold);color:#fff}.w{border:1px solid var(--line);color:var(--ink)}small{display:block;color:var(--dim);margin-top:16px;font-size:13px}
</style></head><body><main class="c">
<img src="${ICON}" alt="دليل">
<h1>🏕️ دعوة لغرفة الرحلة</h1>
<p>نتكلم بالصوت مثل اللاسلكي ونشوف مواقع بعض في البر</p>
<div class="code">رقم الغرفة ${code}${pin ? " · الرمز " + pin : ""}</div>
<a class="b g" href="${web}">ادخل الغرفة في تطبيق دليل</a>
<a class="b w" id="op" href="${scheme}">عندي التطبيق وما انفتح؟ اضغط هنا</a>
<a class="b w" id="dl" href="${STORE}">ما عندي التطبيق — حمّله مجانًا</a>
<script>if(/Android/i.test(navigator.userAgent)){document.getElementById("dl").href="${PLAY}";document.getElementById("op").href=${JSON.stringify(andIntent(scheme.slice(8)))}}</script>
<small>دليل — بوصلة البر</small>
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=300" } });
}

function place(lat, lng, code) {
  const g = "https://www.google.com/maps?q=" + lat + "," + lng, scheme = "dalil://p?lat=" + lat + "&lng=" + lng;
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>دليل — موقع مُرسَل</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="دليل — بوصلة البر">
<meta property="og:title" content="📍 موقع مُرسَل لك — افتحه في دليل"><meta property="og:description" content="اضغط وتوجّه له بالبوصلة حتى بدون شبكة في البر">
<meta property="og:image" content="${APP}assets/og-place.jpg"><meta property="og:image:width" content="800"><meta property="og:image:height" content="800">
<meta property="og:url" content="https://dalilbarr.com/p/${code || lat + "," + lng}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F2EFE9">
<style>
:root{--bg:#F2EFE9;--card:#fff;--ink:#2B2620;--dim:#7A6F62;--gold:#B8872E;--line:#E4DCCF}
@media (prefers-color-scheme:dark){:root{--bg:#1C1915;--card:#26221C;--ink:#F2EDE4;--dim:#B3A794;--line:#3A342B}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--ink);font:17px/1.6 -apple-system,"SF Arabic","Segoe UI",Tahoma,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px 16px}
.c{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:24px;padding:28px 22px;text-align:center}
img{width:96px;height:96px;border-radius:22px}h1{font-size:23px;margin:14px 0 4px}p{color:var(--dim);margin:0 0 18px}
.code{display:inline-block;background:var(--bg);border-radius:12px;padding:6px 14px;margin-bottom:18px;font-weight:700;direction:ltr}
a.b{display:block;text-decoration:none;border-radius:16px;padding:15px;font-weight:700;margin-top:10px}
.g{background:var(--gold);color:#fff}.w{border:1px solid var(--line);color:var(--ink)}small{display:block;color:var(--dim);margin-top:16px;font-size:13px}
</style></head><body><main class="c">
<img src="${ICON}" alt="دليل">
<h1>📍 موقع مُرسَل لك</h1>
<p>توجّه له بالبوصلة في دليل — يشتغل حتى بدون شبكة في البر</p>
<div class="code">${lat}, ${lng}</div>
<a class="b g" id="op" href="${scheme}">عندي دليل — افتح الموقع فيه</a>
<a class="b w" href="${g}">افتحه في خرائط قوقل</a>
<a class="b w" id="dl" href="${STORE}">ما عندي دليل — حمّله مجانًا</a>
<script>if(/Android/i.test(navigator.userAgent)){document.getElementById("dl").href="${PLAY}";document.getElementById("op").href=${JSON.stringify(andIntent(scheme.slice(8)))}}</script>
<small>دليل — بوصلة البر</small>
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=3600" } });
}

const P62='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function pEnc(lat,lng){let n=Math.round((+lat+90)*1e5)*36000001+Math.round((+lng+180)*1e5),s='';for(let i=0;i<9;i++){s=P62[n%62]+s;n=Math.floor(n/62)}return s}
function pDec(s){if(!/^[0-9A-Za-z]{9}$/.test(s))return null;let n=0;for(const c of s)n=n*62+P62.indexOf(c);const b=n%36000001,a=(n-b)/36000001;return [+(a/1e5-90).toFixed(5),+(b/1e5-180).toFixed(5)]}

const SB = "https://penhpgvjtxytgyrhmetg.supabase.co", SBK = "sb_publishable_WUbfRD9na71sHZ1rxFwImQ_JGzDOyXw";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function shortTrack(id) {
  let t = null;
  try {
    const r = await fetch(SB + "/rest/v1/rpc/get_track", { method: "POST", headers: { apikey: SBK, authorization: "Bearer " + SBK, "content-type": "application/json" }, body: JSON.stringify({ p_id: id }) });
    if (r.ok) t = await r.json();
  } catch (e) {}
  if (!t || !t.code || !/^T1[A-Za-z0-9_-]+$/.test(t.code)) return new Response("الرابط انتهى (المسارات تنحفظ 30 يوم) — اطلب من صاحبه يرسله مرة ثانية", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const page = await fetch(APP + "t/?v=677", { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
  if (!page || !page.ok) return Response.redirect("https://dalilbarr.com/t#" + t.code, 302);
  const title = "🧭 مسار «" + (t.name || "مسار") + "»" + (t.km ? " · " + t.km + " كم" : "") + " — افتحه في دليل";
  let html = await page.text();
  html = html.replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(title) + '"><meta property="og:url" content="https://dalilbarr.com/t/' + id + '">')
             .replace("<head>", "<head><script>if(!location.hash)history.replaceState(null,'','#'+" + JSON.stringify(t.code) + ")</script>");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "max-age=600" } });
}

// 4 ديسمبر (أبو مالك: «لصق موقع من قوقل»): maps.app.goo.gl ما فيه إحداثيات — نتبع التحويلات (روابط قوقل فقط) ونطلع الدبوس
const GM_OK = h => h === "maps.app.goo.gl" || h === "goo.gl" || /(^|\.)google\.[a-z.]+$/.test(h);
function gmPick(s) {
  let t = String(s); try { t = decodeURIComponent(t); } catch (e) {}
  const N = "(-?\\d{1,3}\\.\\d+)";
  const ok = (a, b) => { const la = +a, ln = +b; return Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180 && (la || ln) ? { lat: la, lng: ln } : null; };
  let m;
  if ((m = t.match(new RegExp("!3d" + N + "!4d" + N)))) return ok(m[1], m[2]);
  if ((m = t.match(new RegExp("[?&](?:q|query|ll|center|daddr|destination)=(?:loc:)?\\s*" + N + "\\s*,\\s*\\+?" + N)))) return ok(m[1], m[2]);
  if ((m = t.match(new RegExp("/(?:search|place|dir/[^/]*)/" + N + ",\\s*\\+?" + N)))) return ok(m[1], m[2]);
  if ((m = t.match(new RegExp("@" + N + "," + N)))) return ok(m[1], m[2]);
  return null;
}
// 20 ديسمبر (أبو مالك «نعم»): قوقل أحياناً يحوّل الرابط المختصر لـ«رمز موقع» مختصر + اسم البلدة (q=43X9+CP+…المسيجيد) بدل الإحداثيات،
// والصفحة اللي بعدها يرفضها لسيرفرنا (429). نفك الرمز بأنفسنا والمرجع = البلدة من data/gmt/ (tools/links/gm_towns.py بالخاص).
const OLC = "23456789CFGHJMPQRVWX";
function olcDecode(code) {
  const c = code.replace("+", "").toUpperCase().replace(/0+$/, "");
  let la = -90, lo = -180, r = 20, last = 20;
  for (let i = 0; i + 1 < Math.min(c.length, 10); i += 2) {
    const a = OLC.indexOf(c[i]), b = OLC.indexOf(c[i + 1]); if (a < 0 || b < 0) return null;
    la += a * r; lo += b * r; last = r; r /= 20;
  }
  return { lat: la + last / 2, lng: lo + last / 2 };
}
function olcRecover(short, rlat, rlng) {
  const sep = short.indexOf("+"), pad = 8 - sep; if (sep < 2 || pad <= 0 || pad % 2) return null;
  const res = Math.pow(20, 2 - pad / 2), half = res / 2;
  let la = Math.min(Math.max(rlat, -90), 89.999999) + 90, lo = ((rlng + 180) % 360 + 360) % 360, pre = "", r = 20;
  for (let i = 0; i < pad / 2; i++) { const a = Math.floor(la / r), b = Math.floor(lo / r); pre += OLC[a] + OLC[b]; la -= a * r; lo -= b * r; r /= 20; }
  const d = olcDecode(pre + short); if (!d) return null;
  let { lat, lng } = d;
  if (rlat + half < lat && lat - res >= -90) lat -= res; else if (rlat - half > lat && lat + res <= 90) lat += res;
  if (rlng + half < lng) lng -= res; else if (rlng - half > lng) lng += res;
  return { lat, lng };
}
const GM_SH = new Map();
async function gmTown(n) {
  const b = n.startsWith("ال") && n.length > 2 ? n.slice(2) : n, h = b.codePointAt(0).toString(16);
  if (!GM_SH.has(h)) {
    const r = await fetch(APP + "data/gmt/" + h + ".json", { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    // 20 ديسمبر: لو تعثّر التحميل ما نحفظ شي (يعيد المحاولة بالطلب الجاي)
    if (!j || typeof j !== "object") return null;
    GM_SH.set(h, j);
  }
  const v = GM_SH.get(h)[n];
  // الاسم الوحيد [lat,lng] ← [[lat,lng]]؛ المكرر [[lat,lng,منطقة,عدد],...]
  return Array.isArray(v) && v.length ? (Array.isArray(v[0]) ? v : [v]) : null;
}
const GM_RG = ["جازان", "حائل", "الحدود الشماليه", "الجوف", "عسير", "مكه", "الشرقيه", "نجران", "الباحه", "تبوك", "المدينه", "القصيم", "الرياض"];
// 20 ديسمبر (مراجعة الوكيل): اسم البلدة المكرر بأكثر من مكان — نختار بس لو فيه دليل، وإلا ما نعطي نقطة (أحسن من نقطة غلط)
function gmOne(c, i, C, parts) {
  if (c.length === 1) return c[0];
  const near = (a, b) => Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;
  const others = C.filter((x, j) => j !== i && x && x.length === 1).map(x => x[0]);
  let h = c.filter(a => others.some(o => near(a, o))); if (h.length === 1) return h[0];
  const rg = new Set(); parts.forEach((p, j) => { if (j === i) return; const q = p.replace(/^منطقه /, ""); GM_RG.forEach((r, k) => { if (q === r || q.startsWith(r + " ")) rg.add(k); }); });
  if (rg.size) { h = c.filter(a => rg.has(a[2])); if (h.length === 1) return h[0]; }
  const top = Math.max(...c.map(a => a[3] || 0)); h = c.filter(a => (a[3] || 0) === top);
  return top >= 2 && h.length === 1 ? h[0] : null;
}
function gmNorm(t) { return String(t || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[0-9٠-٩]/g, "").replace(/\s+/g, " ").trim(); }
async function gmPlus(u) {
  let raw = String(u); const qi = raw.search(/[?&]q=/); if (qi < 0) return null;
  let q = raw.slice(qi + 3).split("&")[0].replace(/%2B/gi, "+");
  const m = q.match(/^([23456789CFGHJMPQRVWX]{2,8})\+([23456789CFGHJMPQRVWX]{0,3})(?:\+|%20|$)(.*)$/i); if (!m) return null;
  const code = (m[1] + "+" + m[2]).toUpperCase();
  const ok = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) } : null;
  if (m[1].length === 8) return ok(olcDecode(code));
  let rest = ""; try { rest = decodeURIComponent(m[3].replace(/\+/g, " ")); } catch (e) { return null; }
  const parts = rest.split(/[،,]/).map(gmNorm).filter(Boolean).reverse();
  const C = []; for (const p of parts) C.push(await gmTown(p));
  for (let i = 0; i < parts.length; i++) {
    if (!C[i]) continue;
    const ref = gmOne(C[i], i, C, parts); if (!ref) return null;
    return ok(olcRecover(code, ref[0], ref[1]));
  }
  return null;
}
function gmHtml(h) {
  let m;
  if ((m = h.match(/center=(-?\d{1,3}\.\d+)(?:%2C|,)(-?\d{1,3}\.\d+)/))) return gmPick("@" + m[1] + "," + m[2]);
  if ((m = h.match(/\[null,null,(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)\]/))) return gmPick("@" + m[1] + "," + m[2]);
  return null;
}
async function gmResolve(url) {
  const H = { "access-control-allow-origin": "*", "content-type": "application/json; charset=utf-8" };
  const out = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: Object.assign({ "cache-control": o.lat != null ? "max-age=86400" : "no-store" }, H) });
  const u = url.searchParams.get("u") || "";
  if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\/[A-Za-z0-9_\-\/?=&.%]+$/.test(u)) return out({ err: "bad" }, 400);
  let cur = u; const dbg = url.searchParams.get("dbg") === "1", hops = [];
  try {
    for (let i = 0; i < 6; i++) {
      if (!GM_OK(new URL(cur).hostname)) return out({ err: "host" });
      const r = await fetch(cur, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "accept-language": "ar,en;q=0.8" } });
      const loc = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && loc) {
        let n = new URL(loc, cur).toString();
        if (/^https:\/\/consent\.google\./.test(n)) { const c = new URL(n).searchParams.get("continue"); if (c) n = c; }
        cur = n; if (dbg) hops.push(r.status + " " + cur.slice(0, 300));
        const ll = gmPick(cur); if (ll) return out(Object.assign({ via: "url" }, ll));
        const pc = await gmPlus(cur); if (pc) return out(Object.assign({ via: "pc" }, pc));
        continue;
      }
      const body = (await r.text()).slice(0, 1500000);
      const ll = gmPick(cur) || gmHtml(body);
      if (dbg) { const i = body.search(/-?\d{1,2}\.\d{4,},\s*-?\d{1,3}\.\d{4,}|center=|staticmap|APP_INITIALIZATION_STATE/); return out({ hops, st: r.status, ll, len: body.length, at: i, snip: i >= 0 ? body.slice(Math.max(0, i - 120), i + 300) : body.slice(0, 600) }); }
      if (!ll) { const pc = await gmPlus(cur); if (pc) return out(Object.assign({ via: "pc" }, pc)); }
      return out(ll ? Object.assign({ via: "page" }, ll) : { err: "nocoords", st: r.status });
    }
  } catch (e) { return out({ err: "fetch" }); }
  return out({ err: "loop" });
}

