// لقطات دليل المستخدم: كل شاشة وميزة في دليل (تشغَّل في GitHub Actions مع خادم محلي يدعم byte ranges).
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'guide'; fs.mkdirSync(OUT, { recursive: true });
const BASE = { lat: 27.5203, lng: 41.6960 };   // حائل
const log = (...a) => console.log(...a);
const W = 390, H = 844;
async function ctxFor(browser, o = {}) {
  return browser.newContext({ viewport: { width: W, height: o.h || H }, deviceScaleFactor: 2, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', colorScheme: o.dark ? 'dark' : 'light',
    geolocation: { latitude: o.lat || BASE.lat, longitude: o.lng || BASE.lng }, permissions: ['geolocation', 'microphone', 'clipboard-read', 'clipboard-write'],
    extraHTTPHeaders: { Referer: 'https://f10f100a-debug.github.io/' } });
}
async function open(c, o = {}) {
  const p = await c.newPage();
  p.on('dialog', d => d.accept().catch(() => {}));
  await p.addInitScript(([theme, car, places]) => {
    if (places) { const a = [], icons = ['⛺','💧','⭐','🌄','📍','⚠️'], cats = ['camp','water','fav','view','other','danger'], names = ['مخيم الربع','بئر الردة','روضة الخضاب','مطل الغروب','نفود الجبة','شعيب خطر'];
      for (let i = 0; i < 60; i++) { const k = i % 6; a.push({ id: 'g' + i, name: names[k] + (i >= 6 ? ' ' + Math.ceil(i / 6) : ''), icon: icons[k], cat: cats[k], lat: 27.52 + Math.sin(i * 1.7) * 0.5 * (i % 7 + 1) / 7, lng: 41.69 + Math.cos(i * 1.3) * 0.6 * (i % 5 + 1) / 5, createdAt: Date.now() - i * 86400e3 }); }
      localStorage.setItem('dalil_places', JSON.stringify(a));
      // مسار محفوظ للقطة القص (27 نوفمبر): من البيت للبر ورجوع
      const pts = [], t0 = Date.now() - 5 * 3600e3; for (let i = 0; i < 60; i++) pts.push({ lat: 27.52 + i * 0.004 + Math.sin(i / 4) * 0.002, lng: 41.69 + i * 0.006, t: t0 + i * 240e3 });
      let d = 0; for (let i = 1; i < pts.length; i++) { const dy = (pts[i].lat - pts[i - 1].lat) * 111320, dx = (pts[i].lng - pts[i - 1].lng) * 111320 * Math.cos(0.48); d += Math.hypot(dx, dy); }
      localStorage.setItem('dalil_tracks', JSON.stringify([{ id: 'g-trk', name: 'طلعة النفود', points: pts, dist: d, duration: 59 * 240e3, createdAt: t0 }])); }
    localStorage.setItem('dalil_permissions_ready', '1'); localStorage.setItem('dalil_theme', theme); localStorage.setItem('dalil_room_terms_v1', '1');
    if (car) localStorage.setItem('dalil_car', JSON.stringify(car === true ? { lat: 27.5232, lng: 41.7001, time: Date.now() - 3600e3 } : { lat: car[0], lng: car[1], time: Date.now() }));
  }, [o.dark ? 'dark' : 'light', o.carAt || !!o.car, !!o.places]);
  await p.route('**/data/fayd.json*', r => r.fulfill({ path: 'tools/promo/sample-fayd.json', contentType: 'application/json' }));
  await p.route('**/data/fq.json*', r => r.fulfill({ path: 'tools/promo/sample-fq.json', contentType: 'application/json' }));
  // بطاقات «نزل عندك مطر؟» و«وين نزل البرد اليوم؟» تظهر بس إذا فيه مطر/برد — بيانات مثال ثابتة للقطة
  await p.route('**/rpc/rain_near_today', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mm: 14, day: new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10) }) }));
  await p.route('**/rpc/recent_hail', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
    { lat: 27.92, lng: 41.98, t: new Date(Date.now() - 2.5 * 3600e3).toISOString(), dbz: 60, region: 'حائل', rep: 2, src: 'radar' },
    { lat: 27.31, lng: 42.42, t: new Date(Date.now() - 5 * 3600e3).toISOString(), dbz: 56, region: 'حائل', rep: 0, src: 'radar' }]) }));
  await p.goto('http://localhost:8765/index.html' + (o.q || ''));
  await p.waitForTimeout(1800);
  if (await p.isVisible('#skipPermissionsBtn').catch(() => false)) await p.click('#skipPermissionsBtn');
  await p.waitForTimeout(600);
  // بوصلة ثابتة (كأنها من الجوال) حتى لا تظهر «--°»
  await p.evaluate(() => { const f = () => window.__dalilNativeHeading && window.__dalilNativeHeading(38, 8); f(); setInterval(f, 700); }).catch(() => {});
  await p.evaluate(() => { const a = document.getElementById('navActivation'); if (a) a.style.display = 'none'; }).catch(() => {});
  await p.waitForTimeout(800);
  return p;
}
async function shot(p, n, fn) {
  try { if (fn) await fn(); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); log('ok', n); }
  catch (e) { log('FAIL', n, e.message.split('\n')[0]); }
}
// 17 نوفمبر: الترتيب الجديد — الإعدادات من ⚙️ (التبويب مخفي) و«البر» تبويب مستقل: نضغط بالكود
const tab = (p, s) => p.evaluate(s => { const t = s === 'barr' ? document.querySelector('.tab[data-barr]') : document.querySelector(`.tab[data-screen="${s}"]`); t && t.click(); }, s);
const barr = (p, k) => p.evaluate(k => { const b = document.querySelector(`[data-barrb="${k}"]`); b && b.click(); }, k);
// الصفحة مقفولة (المحتوى يتمرر داخل main) — نرجّع كل الحاويات لأعلى
const toTop = p => p.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('main, .screen, .screen *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
const frame = p => p.frameLocator('#trackMapFrame');
const later = async p => { await frame(p).getByText('لاحقًا', { exact: true }).first().click({ timeout: 2500 }).catch(() => {}); };
const mapGo = (p, lat, lng, zz) => p.frames().find(f => f.url().includes('map.html')).evaluate(([lat, lng, zz]) => {
  z = zz; setView('free'); const [wx, wy] = world(lat, lng); cx = wx + innerWidth / 2 - originX; cy = wy + innerHeight / 2 - originY; render();
}, [lat, lng, zz]);

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // 1) صفحة البداية
  { const c = await ctxFor(browser); const p = await c.newPage(); await p.addInitScript(() => localStorage.setItem('dalil_theme', 'light'));
    await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(2000); await shot(p, '01-onboarding'); await c.close(); }

  const c = await ctxFor(browser); const p = await open(c, { car: true, places: true });

  // 2) البوصلة
  await shot(p, '02-compass');
  await shot(p, '03-compass-lower', () => p.evaluate(() => document.getElementById('emergencyBtn').scrollIntoView({ block: 'end' })));
  await toTop(p);
  await shot(p, '03d-rain-banner', () => p.evaluate(() => window.__rainBarDemo && window.__rainBarDemo()));
  await p.evaluate(() => { const b = document.getElementById('rainBar'); if (b) b.classList.remove('on'); }).catch(() => {});

  // 3) الأماكن
  await tab(p, 'places'); await p.waitForTimeout(2500);
  await shot(p, '04-places');
  await shot(p, '04b-places-mine', async () => { await p.click('#plSeg [data-pltab="mine"]'); await p.waitForTimeout(1200); });
  await p.click('#plSeg [data-pltab="near"]').catch(() => {});
  await shot(p, '05-places-search', async () => { await p.fill('#placeSearch', 'بنزين'); await p.waitForTimeout(3000); });
  // توجّه لأول نتيجة
  await p.locator('#screen-places >> text=توجّه').first().click({ timeout: 4000 }).catch(e => log('nav fail', e.message.split('\n')[0]));
  await p.waitForTimeout(2500);
  await shot(p, '06-compass-target');
  await p.fill('#placeSearch', '').catch(() => {});
  await tab(p, 'places'); await p.waitForTimeout(800);
  await shot(p, '07-add-place', async () => { await p.click('#addPlaceBtn'); await p.waitForTimeout(1200); });
  await shot(p, '07b-add-place-ddm', async () => { await p.click('[data-coord-input="ddm"]'); await p.waitForTimeout(600); await p.evaluate(() => document.getElementById('coordFieldsDDM').scrollIntoView({ block: 'center' })); });
  await p.keyboard.press('Escape').catch(() => {});
  await p.evaluate(() => { document.querySelectorAll('.overlay.show, .modal.show, .sheet.show').forEach(x => x.classList.remove('show')); }).catch(() => {});

  // 4) الخريطة
  await tab(p, 'track'); await p.waitForTimeout(5000); await later(p);
  await mapGo(p, 27.52, 41.69, 12); await p.waitForTimeout(5000);
  await shot(p, '08-map');
  await shot(p, '08b-map-clusters', async () => { await mapGo(p, 27.52, 41.69, 9); await p.waitForTimeout(4000); });
  await mapGo(p, 27.52, 41.69, 12); await p.waitForTimeout(2000);
  await shot(p, '09-map-layers', async () => { await frame(p).locator('#layersBtn').click(); await p.waitForTimeout(1200); });
  await frame(p).locator('#lpClose').click().catch(() => {});
  // المسطرة: من الأدوات ← نقطتين والخريطة تتحرك
  await shot(p, '38-ruler', async () => {
    await p.click('#trackToolsToggle'); await p.waitForTimeout(600);
    await p.locator('#trackToolsPanel >> text=المسطرة').first().click(); await p.waitForTimeout(1200);
    await mapGo(p, 27.535, 41.71, 13); await p.waitForTimeout(800);
    await frame(p).locator('#rlBar .rl-add').click().catch(() => {}); await p.waitForTimeout(500);
    await mapGo(p, 27.55, 41.69, 13); await p.waitForTimeout(1500); });
  await p.frames().find(f => f.url().includes('map.html')).evaluate(() => { const x = document.querySelector('#rlBar .rl-x'); if (x) x.click(); }).catch(() => {});
  await p.waitForTimeout(800); await mapGo(p, 27.52, 41.69, 12); await p.waitForTimeout(1500);
  // إحداثيات وسط الخريطة: الفقاعة ← كل الصيغ
  await shot(p, '39-coords', async () => { await p.frames().find(f => f.url().includes('map.html')).evaluate(() => { const x = document.querySelector('.cx-pill'); if (x) { x.style.visibility = ''; x.click(); } }); await p.waitForTimeout(1200); });
  await p.keyboard.press('Escape').catch(() => {});
  await p.frames().find(f => f.url().includes('map.html')).evaluate(() => { document.querySelectorAll('.cx-sheet, .cx-menu, [class*="cx-pop"]').forEach(e => e.remove()); }).catch(() => {});
  await shot(p, '10-map-sat', async () => { await frame(p).locator('#onlineMode').click(); await p.waitForTimeout(7000); });
  await frame(p).locator('#localMode').click().catch(() => {});
  await mapGo(p, 27.6, 41.75, 9); await p.waitForTimeout(1500);
  await shot(p, '11-map-spring', async () => { await frame(p).locator('[data-q="ndvi"]').click(); await p.waitForTimeout(7000); });
  // بطاقة الفيضة على الخريطة (حالتها + صورة القمر الصناعي اليوم) و«ربيع عندك؟»
  const mf = () => p.frames().find(f => f.url().includes('map.html'));
  await shot(p, '11b-map-fayd-card', async () => { await mf().evaluate(() => { targetPoint = { lat: 27.1679, lng: 41.7884 }; navName.textContent = 'روضة ابو نمر'; updateNavigation(); render(); }); await p.waitForTimeout(2500); });
  await frame(p).locator('#navClose').click().catch(() => {});
  await shot(p, '11c-map-spring-ask', async () => { await frame(p).locator('#springAsk').click(); await p.waitForTimeout(900); });
  await frame(p).locator('#springSheet [data-sp="x"]').click().catch(() => {});
  await frame(p).locator('[data-q="ndvi"]').click().catch(() => {});
  await shot(p, '12-map-terrain', async () => { await frame(p).locator('[data-q="topo"]').click(); await mapGo(p, 27.55, 41.62, 12); await p.waitForTimeout(6000); });
  await frame(p).locator('[data-q="topo"]').click().catch(() => {});
  await shot(p, '13-map-radar', async () => { await frame(p).locator('[data-q="rain"]').click(); await p.waitForTimeout(8000); });
  await shot(p, '13b-radar-info', async () => { await frame(p).locator('#rlInfo').click(); await p.waitForTimeout(800); });
  await frame(p).locator('#rlInfo').click().catch(() => {});
  await shot(p, '13c-map-fullscreen', async () => { await frame(p).locator('#fsBtn').click(); await p.waitForTimeout(2500); });
  await frame(p).locator('#fsBtn').click().catch(() => {}); await p.waitForTimeout(1200);
  await frame(p).locator('[data-q="rain"]').click().catch(() => {});
  await shot(p, '14-track-tools', async () => { await p.evaluate(() => document.getElementById('trackToolsToggle').click()); await p.waitForTimeout(800); await p.evaluate(() => document.getElementById('trackToolsPanel').scrollIntoView({ block: 'center' })); });
  await shot(p, '14b-track-trim', async () => { await p.evaluate(() => { const b = document.querySelector('[data-track-trim]'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } }); await p.waitForTimeout(900);
    await p.evaluate(() => { const a = document.getElementById('trimA'), b = document.getElementById('trimB'); if (a) { a.value = 6; a.dispatchEvent(new Event('input', { bubbles: true })); } if (b) { b.value = 4; b.dispatchEvent(new Event('input', { bubbles: true })); } }); });
  await p.evaluate(() => { const x = document.getElementById('trimX'); if (x) x.click(); const o = document.getElementById('trimOv'); if (o) o.remove(); }).catch(() => {});
  await toTop(p);

  // 5) الأجواء
  await tab(p, 'weather'); await p.waitForTimeout(5000);
  // البطاقتين تنتظر الموقع والبيانات — نطلب تحميلها ونستنى لين تظهر
  await p.evaluate(() => window.__dalilShowAlerts && window.__dalilShowAlerts()).catch(() => {});
  await p.waitForSelector('#rainAskCard:not([hidden])', { timeout: 20000 }).catch(() => log('rain-ask card hidden'));
  await p.waitForSelector('#hailCard:not([hidden])', { timeout: 20000 }).catch(() => log('hail card hidden'));
  await shot(p, '03b-rain-ask', () => p.evaluate(() => { const e = document.getElementById('rainAskCard'); if (e) e.scrollIntoView({ block: 'center' }); }));
  await shot(p, '03c-hail', () => p.evaluate(() => { window.__wxlShow && window.__wxlShow('hail'); const e = document.getElementById('hailCard'); if (e) e.scrollIntoView({ block: 'center' }); }));
  await p.evaluate(() => window.__wxlShow && window.__wxlShow(null));
  await shot(p, '15-weather', () => toTop(p));
  await shot(p, '15c-weather-alerts', () => p.evaluate(() => { const e = document.getElementById('alertsCard'); if (e && !e.hidden) e.scrollIntoView({ block: 'center' }); }));
  await toTop(p);
  await shot(p, '16-prayer', () => p.evaluate(() => { window.__wxlShow && window.__wxlShow('pray'); document.getElementById('prayerCard').scrollIntoView({ block: 'center' }); }));
  await p.evaluate(() => window.__wxlShow && window.__wxlShow(null));
  await toTop(p);
  // مستشار الطلعة (رد حقيقي من السيرفر)
  await shot(p, '36-advisor', async () => {
    await p.evaluate(() => window.__wxlShow && window.__wxlShow('adv'));
    await p.waitForSelector('#advCard:not([hidden])', { timeout: 20000 });
    await p.click('#advDays [data-advday="1"]'); await p.click('#advAsk');
    for (let i = 0; i < 40; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => { const o = document.getElementById('advOut'); return !!o && !o.hidden && !/يقرأ/.test(o.textContent); })) break; }   // waitForFunction ممنوع بسياسة CSP
    await p.evaluate(() => document.getElementById('advCard').scrollIntoView({ block: 'start' }));
  });
  await toTop(p);
  for (const [k, n] of [['wind', '17-wind'], ['spring', '18-spring'], ['ev', '19-events']]) {
    if (k === 'spring') {
      await tab(p, 'barr'); await p.waitForTimeout(5000);
      await shot(p, '40-where', async () => { await p.evaluate(() => { const b = document.querySelector('[data-wh-open]'); if (b) b.click(); }); await p.waitForTimeout(1500); });
      await shot(p, '18-spring', async () => { await p.click('#faydChips [data-fy="all"]').catch(() => {}); await p.waitForTimeout(800); await p.evaluate(() => document.getElementById('faydCard').scrollIntoView({ block: 'start' })); });
      await shot(p, '48-fayd-regions', async () => { await p.click('#faydChips [data-fy="west"]').catch(() => {}); await p.waitForTimeout(1200); await p.evaluate(() => { const c = document.getElementById('faydChips'); c.scrollLeft = -9999; c.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); }); });
      await p.click('#faydChips [data-fy="all"]').catch(() => {});
      await shot(p, '41-fayd-report', async () => { await p.click('[data-fyr="open"]'); await p.waitForTimeout(500); await p.evaluate(() => document.getElementById('fyReport').scrollIntoView({ block: 'center' })); });
      await p.click('[data-fyr="open"]').catch(() => {});
      // بقع ربيع كبيرة (27 نوفمبر) — من blobs.json
      await p.click('#faydChips [data-fy="all"]').catch(() => {});
      for (let i = 0; i < 15; i++) { if (await p.evaluate(() => !!document.querySelector('[data-blob-i]'))) break; await p.waitForTimeout(1000); }
      await shot(p, '18d-spring-blobs', () => p.evaluate(() => { const b = document.querySelector('[data-blob-i]'); if (b) { const s = b.parentElement.parentElement; (s.previousElementSibling || s).scrollIntoView({ block: 'start' }); } }));
      await shot(p, '18b-spring-fq', async () => { await barr(p, 'fq'); await p.waitForTimeout(2500); await toTop(p); });
      await shot(p, '18c-spring-around', async () => { await barr(p, 'fayd'); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('#springPane .sp-card').scrollIntoView({ block: 'start' })); await p.waitForTimeout(6000); });
      await toTop(p);
      await tab(p, 'weather'); await p.waitForTimeout(1500);
      continue;
    }
    if (k === 'ev') { await tab(p, 'barr'); await p.waitForTimeout(1500); await shot(p, n, async () => { await barr(p, 'ev'); await p.waitForTimeout(4000); await toTop(p); }); await tab(p, 'weather'); await p.waitForTimeout(1500); continue; }
    await shot(p, n, async () => { await p.click(`[data-wxpane="${k}"]`); await p.waitForTimeout(4000); });
    if (k === 'wind') {
      await shot(p, '17b-wind-chart', () => p.evaluate(() => { const e = document.getElementById('windChart'); if (e) e.scrollIntoView({ block: 'center' }); }));
      await shot(p, '17c-wind-week', () => p.evaluate(() => { const e = document.getElementById('windWeek'); if (e) e.scrollIntoView({ block: 'start' }); }));
      await toTop(p);
    }
  }
  await p.click('[data-wxpane="wx"]').catch(() => {});
  await shot(p, '15b-weather-hours', () => p.evaluate(() => { const e = document.getElementById('wxHours'); if (e) e.scrollIntoView({ block: 'center' }); }));
  await toTop(p);

  // اسأل دليل (رد حقيقي)
  await shot(p, '37-ask', async () => {
    await p.locator('.ask-btn:visible').first().click();
    await p.waitForTimeout(1200);
    await p.fill('#askInput', 'كيف أحفظ مكان سيارتي؟');
    await p.press('#askInput', 'Enter');
    await p.waitForTimeout(12000);
  });
  await p.keyboard.press('Escape').catch(() => {});
  await p.evaluate(() => { const o = document.getElementById('askOverlay'); if (o) o.classList.remove('show'); }).catch(() => {});

  // 6) الإعدادات
  await tab(p, 'settings'); await p.waitForTimeout(1500);
  await shot(p, '20-settings');
  await shot(p, '44-settings-look', () => p.evaluate(() => { const b = [...document.querySelectorAll('#screen-settings button')].find(x => /شكل البوصلة/.test(x.textContent)); if (b) b.scrollIntoView({ block: 'center' }); }));
  await toTop(p);
  await shot(p, '21-settings-maps', () => p.evaluate(() => document.getElementById('importCatalogBtn').scrollIntoView({ block: 'center' })));
  await shot(p, '22-settings-push', () => p.evaluate(() => document.getElementById('pushTitle').scrollIntoView({ block: 'start' })));
  await shot(p, '22b-settings-near', () => p.evaluate(() => { const r = document.getElementById('nearRow'); if (r) { r.hidden = false; r.scrollIntoView({ block: 'center' }); } }));
  await c.close();

  // 7) العرض الثلاثي
  { const c3 = await ctxFor(browser, { lat: 27.86, lng: 42.03 }); const p3 = await c3.newPage();
    await p3.goto('http://localhost:8765/map2.html?mode=3d&lat=27.86&lng=42.03&z=13&tLat=28.06&tLng=41.98&tName=' + encodeURIComponent('نقطة في النفود'));
    await p3.waitForTimeout(12000);
    await p3.evaluate(() => document.querySelector('[data-mode="road"]').click()); await p3.waitForTimeout(8000);
    await p3.evaluate(() => document.getElementById('tdFollow').click()); await p3.waitForTimeout(500);
    await p3.evaluate(() => window.__map3 && window.__map3.jumpTo({ zoom: 11.3, pitch: 50, bearing: -10 })); await p3.waitForTimeout(8000);
    await shot(p3, '23-3d'); await c3.close(); }

  // 8) غرفة الرحلة: فهد وسالم وسعود
  const people = [{ n: 'فهد', la: 27.86, ln: 42.05, car: true }, { n: 'سالم', la: 27.8675, ln: 42.056, car: true }, { n: 'سعود', la: 27.891, ln: 42.032 }];
  const R = [];
  for (const u of people) { const cc = await ctxFor(browser, { lat: u.la, lng: u.ln }); const pp = await open(cc, { car: false, carAt: u.car ? [u.la - 0.002, u.ln + 0.002] : null });
    await pp.waitForTimeout(1500); if (await pp.isVisible('#skipPermissionsBtn').catch(() => false)) await pp.click('#skipPermissionsBtn');
    await pp.evaluate(() => { const f = () => window.__dalilNativeHeading && window.__dalilNativeHeading(38, 8); f(); setInterval(f, 700); const a = document.getElementById('navActivation'); if (a) a.style.display = 'none'; });
    R.push(pp); }
  const [fahd, salem, saud] = R;
  await fahd.click('[data-h2="room"]'); await fahd.waitForSelector('#rmName');
  await fahd.click('[data-rm="tab-create"]');
  await fahd.fill('#rmName', 'فهد'); await fahd.fill('#rmTrip', 'كشتة النفود'); await fahd.fill('#rmPin', '2026');
  await shot(fahd, '24-room-create');
  await fahd.check('#rmTerms'); await fahd.click('#rmGo'); await fahd.waitForSelector('.rm-code', { timeout: 20000 });
  const code = (await fahd.textContent('.rm-code')).trim();
  for (const [pp, u] of [[salem, people[1]], [saud, people[2]]]) {
    await pp.click('[data-h2="room"]'); await pp.waitForSelector('#rmName');
    await pp.fill('#rmName', u.n); await pp.fill('#rmCode', code); await pp.fill('#rmPin', '2026');
    if (u.n === 'سالم') await shot(pp, '25-room-join');
    await pp.check('#rmTerms'); await pp.click('#rmGo');
    await pp.waitForSelector('.rm-code', { timeout: 30000 }).catch(async () => { log('join fail', u.n, (await pp.textContent('#roomSheet, .rm-sheet, body')).replace(/\s+/g, ' ').slice(0, 300)); await pp.screenshot({ path: `${OUT}/x-join-${u.n}.png` }); });
  }
  await fahd.waitForTimeout(10000);
  const box = await salem.locator('#rmPtt').boundingBox();
  await salem.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await salem.mouse.down();
  await salem.waitForTimeout(1500); await shot(salem, '26-room-recording'); await salem.waitForTimeout(1200); await salem.mouse.up();
  for (let i = 0; i < 20; i++) { await fahd.waitForTimeout(1000); if ((await fahd.textContent('#rmVoice')).includes('سالم')) break; }
  await salem.click('[data-rm="rally-set"]'); await salem.click('[data-mm="rally-here"]');
  for (let i = 0; i < 15; i++) { await fahd.waitForTimeout(1000); if ((await fahd.textContent('#rmRally')).includes('سالم')) break; }
  await fahd.waitForTimeout(2000);
  await shot(fahd, '27-room-main');
  await shot(fahd, '28-room-members', () => fahd.evaluate(() => document.querySelector('#rmMembers').scrollIntoView({ block: 'start' })));
  await shot(fahd, '29-room-voice', () => fahd.evaluate(() => document.querySelector('#rmVoice').scrollIntoView({ block: 'center' })));
  await shot(fahd, '30-member-menu', async () => { await fahd.click('#rmMembers [data-rm="menu"]'); await fahd.waitForTimeout(600); });
  await fahd.click('[data-mm="x"]').catch(() => {});
  await shot(fahd, '31-room-map', async () => { await fahd.click('[data-rm="map"]'); await fahd.waitForTimeout(6000); await later(fahd); await fahd.waitForTimeout(2500); });
  await saud.locator('#rmSos').scrollIntoViewIfNeeded();
  const sb = await saud.locator('#rmSos').boundingBox();
  await saud.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await saud.mouse.down(); await saud.waitForTimeout(1400); await saud.mouse.up();
  await fahd.click('.tab[data-screen="compass"]'); await fahd.waitForTimeout(4000);
  await shot(fahd, '32-room-sos');
  await fahd.click('#rmSosAlert [data-sos="go"]').catch(() => {}); await fahd.waitForTimeout(2500);
  await shot(fahd, '33-compass-to-member');
  await fahd.click('#rmSosAlert [data-sos="x"]').catch(() => {});


  // 9) ترحيب المستخدم الجديد + سؤال التنبيهات وقت المطر + رسالة الخريطة المقفلة (27 نوفمبر)
  { const cn = await ctxFor(browser); const pn = await open(cn, { car: true });
    await shot(pn, '45-welcome-tour', async () => { await pn.evaluate(() => window.__dalilTour && window.__dalilTour()); await pn.waitForTimeout(900); });
    await pn.evaluate(() => { const o = document.getElementById('tourOv'); if (o) o.remove(); }); await pn.waitForTimeout(800);
    await shot(pn, '46-push-rain', async () => { await pn.evaluate(() => window.__dalilPushCtx && window.__dalilPushCtx()); await pn.waitForTimeout(600); });
    await cn.close(); }
  { const cg = await ctxFor(browser); const pg = await cg.newPage(); await pg.addInitScript(() => localStorage.setItem('dalil_theme', 'light'));
    await pg.goto('http://localhost:8765/map.html?nogltest=1'); await pg.waitForTimeout(2500); await shot(pg, '47-map-nogl'); await cg.close(); }

  // 10) الوضع الليلي
  { const cd = await ctxFor(browser, { dark: true }); const pd = await open(cd, { dark: true, car: true }); await shot(pd, '35-dark'); await cd.close(); }
  await browser.close();
})().catch(e => { console.log('FATAL', e.message); process.exit(1); });
