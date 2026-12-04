// فحص بطاقة «حالة الربيع حولك» (4 ديسمبر، بعد ما ظهرت «جرداء 0٪» على جوال أبو مالك والطبقة ما وصلت على 4G):
//   1) لو صور طبقة الربيع ما وصلت، البطاقة ما تقول «جرداء» عن مكان ما قرأناه
//   2) سطر «أقرب الفياض» بالبطاقة ما يناقض القائمة تحتها (فيضة بـ«بدايات أولى» والبطاقة تقول «ما اخضرّت»)
//   ملاحظة: يشغّل تجربة dalil_lab_sprcard — بعد التعميم يبقى نفس الفحص (المفتاح يصير بلا أثر)
//   BASE=http://localhost:8804 OUT=qa-out node tools/qa/spring_card_check.js   → exit 1 إذا فيه خطأ، والتقرير في OUT/spring-qa.md
const {chromium, devices} = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8804', OUT = process.env.OUT || 'qa-out';
const SPOTS = [['حائل (وادي طلب)', 27.502, 41.99], ['بقعاء', 27.92, 42.36], ['الرياض', 24.71, 46.67]];
fs.mkdirSync(OUT, {recursive: true});
const BARE = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAACX0lEQVR42u3UQQEAIAjAQDG/cQxBKyhAA+4i7LHI/+oAK10JwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMADAAAADAAwAMAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwAMAAAAMADAAwADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAwAAAAwAMADAAYNLyTAUH5P8vlAAAAABJRU5ErkJggg==';   // صورة ناسا 256×256 لون تراب (ما فيها خضرة)
const sleep = ms=>new Promise(r=>setTimeout(r, ms));
(async()=>{
  const browser = await chromium.launch(process.env.CHROME ? {executablePath:process.env.CHROME, args:['--no-sandbox']} : {}); const fails = [], notes = [];
  for(const [name, lat, lng] of SPOTS){
    try{
      const ctx = await browser.newContext({...devices['iPhone 13'], geolocation:{latitude:lat, longitude:lng}, permissions:['geolocation'], locale:'ar', serviceWorkers:'block'});
      await ctx.addInitScript(()=>{ try{ ['dalil_install_guide_seen', 'dalil_permissions_ready', 'dalil_tour_done', 'dalil_first_open', 'dalil_lab_sprcard'].forEach(k=>localStorage.setItem(k, '1')); }catch(e){} });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e=>errs.push(e.message));
      // صور ناسا توصل (أرض جرداء) وطبقة الربيع ما توصل — نفس اللي صار على جوال أبو مالك: البطاقة كانت ترجع لناسا وتقول «جرداء»
      await p.route(/gibs\.earthdata\.nasa\.gov/, r=>r.fulfill({status:200, contentType:'image/png', body:Buffer.from(BARE, 'base64')}));
      await p.route(u=>!String(u).startsWith(BASE) && !/gibs\.earthdata/.test(String(u)), r=>r.abort());
      await p.goto(BASE + '/index.html', {waitUntil:'load'}); await sleep(2500);
      await p.evaluate(()=>{ const t = document.querySelector('.tab[data-screen="weather"]'); t && t.click(); }); await sleep(400);
      await p.evaluate(()=>{ const b = document.querySelector('[data-barr]'); b && b.click(); }); await sleep(9000);
      const r = await p.evaluate(()=>({lv:(document.getElementById('fsLevel') || document.getElementById('springBody') || {innerText:''}).innerText,
        near:(document.querySelector('.fs-near') || {innerText:''}).innerText,
        early:[...document.querySelectorAll('#faydList .fs-e .fs-card b')].map(b=>b.innerText.trim())}));
      if(/جرداء/.test(r.lv)) fails.push(`${name}: الطبقة ما وصلت والبطاقة قالت «جرداء» — لازم «جارٍ قراءة الربيع» أو آخر قراءة صحيحة`);
      const m = r.near.match(/أقرب الفياض:\s*(.+?)\s+[\d.]+\s*كم\s*—\s*ما اخضرّت/);
      if(m && r.early.some(n=>n.startsWith(m[1]))) fails.push(`${name}: البطاقة تقول «${m[1]} — ما اخضرّت» والقائمة تحتها تحطها في «بدايات أولى»`);
      for(const e of [...new Set(errs)]) fails.push(`${name}: خطأ برمجي: ${e.slice(0, 160)}`);
      notes.push(`${name}: ${r.lv.split('\n')[0] || '—'}`);
      await p.screenshot({path:path.join(OUT, `spring-${name}.png`)}); await ctx.close();
    }catch(e){ fails.push(`${name}: تعذّر الفحص: ${String(e).slice(0, 160)}`); }
  }
  await browser.close();
  const rep = (fails.length ? `فحص بطاقة الربيع ${new Date().toISOString().slice(0, 10)}: ${fails.length} مشكلة\n\n` + fails.map(x=>'- ' + x).join('\n') : 'فحص بطاقة الربيع: سليم') + '\n\n' + notes.map(x=>'- ' + x).join('\n');
  fs.writeFileSync(path.join(OUT, 'spring-qa.md'), rep); console.log(rep);
  process.exit(fails.length ? 1 : 0);
})();
