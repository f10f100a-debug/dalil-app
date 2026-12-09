// فحص «مسار البر» (10 ديسمبر، أبو مالك: «ليش ما اختار هذا الطريق؟» + «41 كم مرة 22 د ومرة 52 د»)
// يشغّل كود المسار نفسه من map.html (بدون نسخ) على ملفات الدروب الحقيقية، لرحلات ثابتة في tools/qa/route_cases.json.
// كل تعديل على المسار أو السرعات يمر على نفس الرحلات: يصلّح مكان وما يخرّب مكان ثاني.
//
// التشغيل:
//   git fetch --depth=1 --filter=blob:none origin roads-data:refs/remotes/origin/roads-data
//   node tools/qa/route_check.js                 → يقرأ الملفات من فرع roads-data (git show)
//   node tools/qa/route_check.js <مجلد الدروب>   → أو من مجلد فيه index.json و r/ و s/
//   ROUTE_SNAPSHOT=1 node tools/qa/route_check.js → يحفظ النتائج الحالية كمرجع (route_snapshot.json) للمقارنة بعدين
const fs = require('fs'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'map.html'), 'utf8');
const DIR = process.argv[2];
const readData = p => {
  if (DIR) { const f = path.join(DIR, p); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; }
  try { return execFileSync('git', ['-C', ROOT, 'show', 'origin/roads-data:' + p], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; }
};

// نطلّع كود المسار من map.html: من «const brName» لين نهاية سطر brCum، ومعه دوال المسافة والاتجاه
const cut = (a, b) => { const i = html.indexOf(a); if (i < 0) throw new Error('ما لقيت ' + a + ' في map.html'); const j = html.indexOf('\n', html.indexOf(b, i)); return html.slice(i, j); };
const helpers = ['function distanceMeters', 'function targetBearing'].map(n => cut(n, n)).join('\n');
const block = cut('const brName=', 'function brCum(r){');

function makeCtx(o) {
  const ctx = {
    Math, Date, Number, JSON, Map, Set, Float64Array, Promise, Infinity, NaN, isFinite, console,
    navigator: { onLine: true }, caches: { open: async () => ({ match: async () => null, put: async () => {}, keys: async () => [] }) },
    localStorage: { getItem: k => (o.labs || {})[k] || null },
    iso: x => x, BR_ON: true, gps: o.from, targetPoint: o.to, gpsCourse: o.course == null ? null : o.course,
    __driving: !!o.driving,
  };
  vm.createContext(ctx);
  vm.runInContext(helpers + '\nfunction fmtDistance(d){return d>=1000?(d/1000).toFixed(1)+" كم":Math.round(d)+" م"}\nfunction isDriving(){return __driving}\n' +
    'let barRoute=null,brBusy=false,brIndex=null;\n' +
    'async function brGet(p){const t=__read(p.split("?")[0]);return t?JSON.parse(t):null}\n' + block +
    '\nthis.__api={compute:async m=>{brMode=m;brECache=null;const x=await barRouteCompute();if(!x.err)brCum(x);return x},brEta,brLeft0:null,setGps:g=>{gps=g}};', Object.assign(ctx, { __read: readData }));
  return ctx;
}

const km = m => +(m / 1000).toFixed(1), mins = s => Math.round(s / 60);
const near = (path, p, r) => { const cl = Math.cos(p.lat * Math.PI / 180); return path.some(q => Math.hypot((q[0] - p.lat) * 111320, (q[1] - p.lng) * 111320 * cl) <= r); };

async function main() {
  if (!readData('index.json')) { console.log('ما لقيت ملفات الدروب — شغّل: git fetch --depth=1 --filter=blob:none origin roads-data:refs/remotes/origin/roads-data'); process.exit(2); }
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'route_cases.json'), 'utf8')).cases;
  const snapF = path.join(__dirname, 'route_snapshot.json'), snap = fs.existsSync(snapF) ? JSON.parse(fs.readFileSync(snapF, 'utf8')) : {};
  const out = {}; let fail = 0;
  for (const c of cases) {
    const ctx = makeCtx(c), api = ctx.__api, r = await api.compute(c.mode || 'fast');
    if (r.err) { console.log(`✗ ${c.id}: ${r.err}`); if (!c.expect || !c.expect.err) fail++; continue; }
    const tot = r.paved + r.dirt + r.head + r.tail, res = { km: km(tot), min: mins(r.sec), dirtKm: km(r.dirt) };
    const bad = [], e = c.expect || {};
    if (e.maxKm && res.km > e.maxKm) bad.push(`المسافة ${res.km} كم > ${e.maxKm}`);
    for (const p of e.via || []) if (!near(r.path, p, p.r || 150)) bad.push(`ما مر من ${p.name || p.lat + ',' + p.lng}`);
    for (const p of e.avoid || []) if (near(r.path, p, p.r || 150)) bad.push(`مر من ${p.name || p.lat + ',' + p.lng} (المفروض يتجنبه)`);
    // الوقت الباقي: نمشي على المسار بسرعة الطريق نفسها — لازم ينقص بانتظام ويطابق الوقت الكلي، وما يتأثر بسرعتك اللحظية
    if (ctx.localStorage.getItem('dalil_lab_eta') === '1' && r.tc) {
      const n = r.path.length, i = Math.floor(n / 2), lf = { left: r.cum[n - 1] - r.cum[i] + r.tail, bi: i, bt: 0 }, eta = api.brEta(r, lf), exp = r.tc[n - 1] - r.tc[i] + r.tail / (15 / 3.6);
      res.etaHalfMin = mins(eta);
      if (Math.abs(eta - exp) > 30) bad.push(`الوقت الباقي بنص الطريق ${mins(eta)} د والمتوقع ${mins(exp)} د`);
      if (Math.abs(api.brEta(r, { left: tot, bi: 0, bt: 0 }) - (r.tc[n - 1] + r.tail / (15 / 3.6))) > 30) bad.push('الوقت من البداية ما يطابق مجموع القطع');
    }
    const prev = snap[c.id], diff = prev ? ` (قبل: ${prev.km} كم · ${prev.min} د)` : '';
    console.log(`${bad.length ? '✗' : '✓'} ${c.id}: ${res.km} كم · ${res.min} د · ترابي ${res.dirtKm} كم${res.etaHalfMin != null ? ' · الباقي بالنص ' + res.etaHalfMin + ' د' : ''}${diff}${bad.length ? '\n    ' + bad.join('\n    ') : ''}`);
    if (bad.length) fail++;
    out[c.id] = res;
  }
  if (process.env.ROUTE_SNAPSHOT === '1') { fs.writeFileSync(snapF, JSON.stringify(out, null, 1) + '\n'); console.log('حفظنا المرجع:', path.relative(ROOT, snapF)); }
  console.log(fail ? `\n${fail} رحلة فيها مشكلة` : '\nكل الرحلات سليمة');
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(3); });
