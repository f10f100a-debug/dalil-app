const SHELL_CACHE='dalil-shell-v699';
const LIVE_DATA='dalil-live-data-v1'; // 17 نوفمبر: آخر نسخة من الفياض والفقع ومطر الأسبوع (تشتغل بالبر بدون نت)
const OFFLINE_MAPS='dalil-offline-maps-v1'; // خرائط PMTiles المحفوظة من map2.html (تُدار من الصفحة نفسها)
const SHELL=['./','./index.html','./map.html','./map2.html','./vendor/maplibre-gl-csp.js','./vendor/maplibre-gl-csp-worker.js','./vendor/maplibre-gl.css','./vendor/pmtiles.js','./vendor/mapbox-gl-rtl-text.js','./data/maps.json','./vendor/glyphs/Noto%20Sans%20Regular/0-255.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/0-255.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/256-511.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/1536-1791.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/1792-2047.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/8192-8447.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/9472-9727.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/64256-64511.pbf','./vendor/glyphs/Dalil%20Kufi%20Bold/65024-65279.pbf','./vendor/glyphs/Noto%20Sans%20Regular/1536-1791.pbf','./vendor/glyphs/Noto%20Sans%20Regular/1792-2047.pbf','./vendor/glyphs/Noto%20Sans%20Regular/256-511.pbf','./vendor/glyphs/Noto%20Sans%20Regular/64256-64511.pbf','./vendor/glyphs/Noto%20Sans%20Regular/65024-65279.pbf','./vendor/glyphs/Noto%20Sans%20Regular/8192-8447.pbf','./vendor/glyphs/Noto%20Sans%20Regular/9472-9727.pbf','./manifest.webmanifest','./assets/icon-192.png','./data/open-places.json','./data/wadis.json','./events.js?v=32','./assets/sounds/event.m4a','./assets/sounds/rain.m4a',
  './room.js?v=40','./room-lab5.js?v=1','./privacy.html','./support.html','./mapimport.js','./vendor/sql-wasm.js','./vendor/sql-wasm.wasm','./vendor/geotiff.js','./data/region-grid.json?v=1','./fonts/Tajawal-Regular.ttf','./fonts/Tajawal-Medium.ttf','./fonts/Tajawal-Bold.ttf','./fonts/Tajawal-ExtraBold.ttf','./fonts/Tajawal-Black.ttf'];
SHELL.push(...["./v63/data/maps-v63.json", "./v63/fonts/Tajawal-Bold.ttf", "./v63/icons/man_made_water_well.png", "./v63/icons/natural_cave_entrance.png", "./v63/icons/natural_spring.png", "./v63/icons/natural_volcano_map.png", "./v63/import-bundle.js", "./v63/map-v63.html", "./v63/profiles-v63.json", "./v63/v63-layers.js", "./v63/v63-layers.json", "./v63/vendor/maplibre-gl-shared.mjs", "./v63/vendor/maplibre-gl-worker.mjs", "./v63/vendor/maplibre-gl.css", "./v63/vendor/maplibre-gl.mjs", "./v63/vendor/pmtiles.js"]);

self.addEventListener('install',event=>{
  // 27 نوفمبر (تجربة dalil_lab_fastboot = sw.js?nc=1): «no-cache» يسأل الخادم «تغيّر؟» (ETag) — اللي ما تغيّر يجي من ذاكرة الجوال (304) بدل تنزيل 13 ميقا كل تحديث
  const NC=new URL(self.location.href).searchParams.get('nc')==='1';
  event.waitUntil(caches.open(SHELL_CACHE).then(cache=>cache.addAll(SHELL.map(u=>new Request(u,{cache:NC?'no-cache':'reload'})))).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  // ذاكرة صور الخريطة القديمة (dalil-map-tiles-v1) لم تعد في القائمة فتُحذف من الأجهزة.
  const keep=new Set([SHELL_CACHE,OFFLINE_MAPS,'dalil-user-maps-v1',LIVE_DATA,'dalil-spring-v1','dalil-flags']);   // 24 نوفمبر: «الربيع بدون نت» كان ينمسح مع كل تحديث للتطبيق  // خرائط المستخدم المستوردة
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>!keep.has(key)&&!/^dalil-v63-bundle-[a-z0-9-]+$/.test(key)).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  // 22 نوفمبر (تجربة dalil_lab_sproff): طبقة الربيع بدون نت — الطلبات اللي فيها o=1 بس (الجوالات اللي فاتحة التجربة)
  //   index/sat.json: الشبكة أول (6 ث) وإلا آخر نسخة محفوظة · البلاطات والقطع: المحفوظ أول وإلا الشبكة ونحفظه
  if(((url.hostname==='raw.githubusercontent.com'&&(url.pathname.startsWith('/f10f100a-debug/dalil-app/spring-data/')||url.pathname.startsWith('/f10f100a-debug/dalil-app/spring-lab/')))||url.hostname==='spring.dalilbarr.com')&&url.searchParams.get('o')==='1'){   // 7 ديسمبر: طبقة التجربة (spring-lab) ما كانت تنحفظ بدون نت
    event.respondWith(springOffline(request,url));
    return;
  }
  if(url.origin!==self.location.origin) return;
  // الفيديو يُطلب بأجزاء (Range)؛ نتركه للمتصفح مباشرة حتى يعمل على Safari.
  if(url.pathname.endsWith('.mp4')) return;
  // ملفات الخرائط تُطلب بأجزاء (Range) وتحفظها map2.html بنفسها.
  if(url.pathname.endsWith('.pmtiles')) return;
  // الفياض والفقع ومطر الأسبوع: من الشبكة أول (أحدث نسخة)، ونحفظها؛ بدون نت أو شبكة ضعيفة (8 ث) → آخر نسخة محفوظة
  if(url.pathname.endsWith('/data/fayd.json') || url.pathname.endsWith('/data/fq.json') || url.pathname.endsWith('/data/rain-week.json')){
    const key=url.origin+url.pathname;
    event.respondWith((async()=>{
      const cache=await caches.open(LIVE_DATA);
      const net=fetch(request).then(r=>{ if(r&&r.ok) cache.put(key,r.clone()); return r; });
      const timeout=new Promise(res=>setTimeout(()=>res(null),8000));
      try{ const r=await Promise.race([net,timeout]); if(r&&r.ok) return r; }catch(e){}
      const old=await cache.match(key);
      if(old) return old;
      try{ return await net; }catch(e){ return new Response('null',{status:503,headers:{'content-type':'application/json'}}); }
    })());
    return;
  }

  if(request.mode==='navigate'){
    // فتح فوري: إذا الصفحة محفوظة نعرضها مباشرة ونحدّثها في الخلفية (الشبكة الضعيفة ما تأخر فتح التطبيق).
    // أول مرة فقط (لا نسخة محفوظة) ننتظر الشبكة.
    const fromNet=fetch(request,{cache:'no-cache'}).then(response=>{
      if(response&&response.ok){const copy=response.clone();caches.open(SHELL_CACHE).then(cache=>cache.put(new Request(url.origin+url.pathname),copy))}
      return response;
    });
    event.respondWith((async()=>{
      // 29 نوفمبر (قياس الفتح): أوقات ملف الخدمة نفسه تنحفظ في dalil-flags والصفحة ترسلها مع القياس
      const T0=Date.now(),D={v:SHELL_CACHE.slice(12),t0:T0,up:Math.round(T0-SWBOOT)};
      const f1=await fastShell(request);D.a=Date.now()-T0;D.f=FAST?1:0;D.h1=f1?1:0;
      const cached=f1||await caches.match(request,{ignoreSearch:true})||await caches.match(url.pathname.endsWith('map.html')?'./map.html':url.pathname.endsWith('map2.html')?'./map2.html':(()=>{const R=new URL(self.registration.scope).pathname;return url.pathname===R||url.pathname===R+'index.html'})()?'./index.html':'__none__');   /* 30 نوفمبر: «guide/» كان يطابق «/$» ويرجع الصفحة الرئيسية بدل الدليل */
      D.b=Date.now()-T0;if(!url.pathname.endsWith('map.html')&&!url.pathname.endsWith('map2.html'))event.waitUntil(caches.open('dalil-flags').then(c=>c.put('/__diag/nav',new Response(JSON.stringify(D)))).catch(()=>{}));
      if(cached){event.waitUntil(fromNet.catch(()=>{}));return cached}
      return fromNet.catch(()=>caches.match('./index.html'));
    })());
    return;
  }
  event.respondWith((async()=>{const f=await fastOn();if(!f)return caches.match(request,{ignoreSearch:true});
      // سريع: صندوق ملفات التطبيق بس؛ ما لقيناه → الشبكة، وبدون نت → البحث القديم بكل الصناديق
      const c=await fastShell(request);if(c)return c;
      try{const r=await fetch(request);if(r){if(r.ok){const cp=r.clone();caches.open(SHELL_CACHE).then(cc=>cc.put(request,cp))}return r}}catch(e){}
      return caches.match(request,{ignoreSearch:true})})().then(cached=>{
    if(cached) return cached;
    return fetch(request).then(response=>{
      if(response&&response.ok){
        const copy=response.clone();
        caches.open(SHELL_CACHE).then(cache=>cache.put(request,copy));
      }
      return response;
    });
  }));
});

// تنبيهات الأحداث (سيول، أمطار، إعلانات) المرسلة من لوحة الإدارة.
self.addEventListener('push',event=>{
  let d={};
  try{ d=event.data?event.data.json():{}; }catch(e){ d={title:'دليل',body:event.data?event.data.text():''}; }
  const title=String(d.title||'دليل — بوصلة البر').slice(0,80);
  const url=typeof d.url==='string'?d.url:'./';
  // نوع الطنّة: مطر (يفتح الرادار) أو حدث
  const kind=/screen=track/.test(url)?'rain':/^event-/.test(d.tag||'')?'event':'';
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    // الصفحة مفتوحة قدامه: نطلب طنّة دليل منها ونخلي التنبيه بدون صوت الجوال (عشان ما يتكرر الصوت)
    const open=kind&&!d.silent?list.filter(c=>c.visibilityState==='visible'):[];
    open.forEach(c=>c.postMessage({type:'dalil-tone',kind}));
    return self.registration.showNotification(title,{
      body:String(d.body||'').slice(0,200),
      tag:d.tag||undefined,
      lang:'ar', dir:'rtl',
      silent:!!d.silent||open.length>0,   // ساعات الهدوء (12 الليل–6 الصبح): التنبيه يوصل بدون صوت
      data:{url}
    });
  }));
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  // نفتح روابط التطبيق نفسه فقط.
  let target=new URL('./',self.registration.scope).href;
  try{
    const u=new URL(event.notification.data&&event.notification.data.url||'./',self.registration.scope);
    if(u.origin===self.location.origin&&u.pathname.startsWith(new URL(self.registration.scope).pathname)){
      // تنبيه مطر: نمرّر نصه للصفحة عشان يطلع فوق الخريطة (قبل كان يختفي بعد الضغط)
      if(/screen=track/.test(u.search)){u.searchParams.set('alert','1');u.searchParams.set('nt',(event.notification.title||'').slice(0,200));u.searchParams.set('nb',(event.notification.body||'').slice(0,400))}
      target=u.href}
  }catch(e){}
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){ if('navigate' in c){ return c.navigate(target).then(w=>(w||c).focus()); } }
    return self.clients.openWindow(target);
  }));
});

// 29 نوفمبر (تجربة dalil_lab_fastnav، أبو مالك: «لازم نعرف سبب تأخر الدخول»): القياس طلّع 2.8 ث في البحث عن الصفحة المحفوظة —
//   caches.match بدون اسم صندوق يدوّر بكل الصناديق (الربيع المحفوظ آلاف البلاطات) والآيفون يقارنها وحدة وحدة. السريع: صندوق ملفات التطبيق مباشرة.
//   التجربة تنحفظ من الصفحة في صندوق صغير dalil-flags (ملف الخدمة ما يقرأ localStorage)
let FAST=null,FASTAT=0;const SWBOOT=Date.now();
async function fastOn(){if(FAST!==null&&Date.now()-FASTAT<30000)return FAST;try{const c=await caches.open('dalil-flags');FAST=!!(await c.match('/__flag/fastnav'))}catch(e){FAST=false}FASTAT=Date.now();return FAST}
async function fastShell(request){try{if(!(await fastOn()))return null;const c=await caches.open(SHELL_CACHE);return (await c.match(request))||(await c.match(request,{ignoreSearch:true}))||null}catch(e){return null}}

const SPRING_CACHE='dalil-spring-v1';let springPuts=0;
// 29 نوفمبر (تجربة dalil_lab_sprdb، أبو مالك: «لازم نعرف سبب تأخر الدخول»): القياس طلّع إن صندوق الربيع (13 ألف قطعة) يأخر فتح التطبيق 2.7 ث —
//   الآيفون يجهّز فهرس كل صناديق caches وقت الفتح. IndexedDB ما يتجهز كله: نقرأ القطعة اللي نحتاجها بس. المفتاح = مسار القطعة بدون الموقع والاستعلام
const SDB={db:null};
function sdbOpen(){if(SDB.db)return Promise.resolve(SDB.db);return new Promise((ok,no)=>{const q=indexedDB.open('dalil-spring',1);q.onupgradeneeded=()=>{const s=q.result.createObjectStore('t');s.createIndex('at','at')};q.onsuccess=()=>{SDB.db=q.result;SDB.db.onclose=()=>{SDB.db=null};ok(SDB.db)};q.onerror=()=>no(q.error)})}
function sdbKey(url){return url.pathname.replace('/f10f100a-debug/dalil-app/spring-data','')}
async function sdbGet(k){const db=await sdbOpen();return new Promise((ok,no)=>{const r=db.transaction('t').objectStore('t').get(k);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>no(r.error)})}
async function sdbPut(k,v){const db=await sdbOpen();return new Promise((ok,no)=>{const tx=db.transaction('t','readwrite');tx.objectStore('t').put(v,k);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)})}
async function sdbTrim(){try{const db=await sdbOpen();const n=await new Promise(ok=>{const r=db.transaction('t').objectStore('t').count();r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(0)});if(n<=32000)return;let del=n-30000;
  await new Promise(ok=>{const tx=db.transaction('t','readwrite');const c=tx.objectStore('t').index('at').openCursor();c.onsuccess=()=>{const cu=c.result;if(cu&&del-->0){cu.delete();cu.continue()}};tx.oncomplete=ok;tx.onerror=ok})}catch(e){}}
const sdbResp=v=>new Response(v.b,{status:200,headers:{'content-type':v.t||'application/octet-stream','x-dalil':'sdb'}});
let SPRDB=null,SPRDBAT=0;
self.addEventListener('message',e=>{if(e.data&&e.data.type==='dalil-flags'){SPRDB=null;FAST=null;SPRNET=null}});
// 7 ديسمبر (تجربة dalil_lab_sprnet — أبو مالك: «النت ضعيف ما يظهر الربيع»): عندنا نسخة محفوظة والنت ما رد خلال 4 ث → المحفوظة فورًا والجديدة تكمل بالخلفية
let SPRNET=null,SPRNETAT=0,SPRFAST=false,SPRWEAK=false;   // 8 ديسمبر: تجربة dalil_lab_sprfast = مهلة 1.5 ث بدل 4
async function sprnetOn(){if(SPRNET!==null&&Date.now()-SPRNETAT<30000)return SPRNET;try{const c=await caches.open('dalil-flags');SPRNET=!!(await c.match('/__flag/sprnet'));SPRFAST=!!(await c.match('/__flag/sprfast'));SPRWEAK=!!(await c.match('/__flag/sprweak'))}catch(e){SPRNET=false}SPRNETAT=Date.now();return SPRNET}
async function sprdbOn(){if(SPRDB!==null&&Date.now()-SPRDBAT<30000)return SPRDB;try{const c=await caches.open('dalil-flags');SPRDB=!!(await c.match('/__flag/sprdb'))}catch(e){SPRDB=false}SPRDBAT=Date.now();return SPRDB}
// 9 ديسمبر (تجربة dalil_lab_sprweak — أبو مالك: «الشبكة ضعيفة والربيع ما وصل» وهو محمّل من قبل): فهرس الطبقة كان ينتظر النت 6 ث حتى لو عندنا نسخة —
//   مع التجربة: عندنا نسخة والنت ما رد خلال 2 ث → المحفوظة فورًا (وعليها علامة x-dalil-old عشان الخريطة تقول «من آخر نسخة محفوظة») والجديدة تنحفظ بالخلفية للفتحة الجاية
const SPRWEAK_MS=2000;
function oldMark(r){try{const h=new Headers(r.headers);h.set('x-dalil-old','1');return new Response(r.body,{status:200,headers:h})}catch(e){return r}}
async function weakIndex(request,old,save){if(!old||/[?&]dl=1/.test(request.url))return null;await sprnetOn();if(!SPRWEAK)return null;
  const fp=fetch(request).then(x=>{if(x&&x.ok)save(x);return x}).catch(()=>null);
  const w=await Promise.race([fp,new Promise(ok=>setTimeout(()=>ok('T'),SPRWEAK_MS))]);
  if(w!=='T'&&w&&w.ok)return w;return oldMark(old)}
async function springIdb(request,url){
  const k=sdbKey(url),q=url.search.replace(/&dl=1$/,'');let v=null;try{v=await sdbGet(k)}catch(e){}
  const save=r=>{r.clone().blob().then(b=>sdbPut(k,{b,t:r.headers.get('content-type')||'',q,at:Date.now()})).then(()=>{if(++springPuts%200===0)sdbTrim()}).catch(()=>{})};
  // القديم (لين يخلص النقل): صندوق caches — نفتحه بس إذا ما لقينا بـIndexedDB
  const legacy=async(ign)=>{try{if(!(await caches.has(SPRING_CACHE)))return null;const c=await caches.open(SPRING_CACHE);return await c.match(request,ign?{ignoreSearch:true}:undefined)||await c.match(altSpring(url),ign?{ignoreSearch:true}:undefined)||null}catch(e){return null}};
  if(/\/(index|sat)\.json$/.test(url.pathname)){
    try{await sprnetOn();if(SPRWEAK){const wk=await weakIndex(request,v?sdbResp(v):await legacy(true),save);if(wk)return wk}}catch(e){}
    try{const r=await Promise.race([fetch(request),new Promise((_,no)=>setTimeout(()=>no(0),6000))]);if(r&&r.ok){save(r);return r}}catch(e){}
    if(v)return sdbResp(v);const o=await legacy(true);if(o)return o;return fetch(request);
  }
  if(v&&v.q===q)return sdbResp(v);
  if(!v){const h=await legacy(false);if(h)return h}
  let r=null;
  if(!/[?&]dl=1/.test(request.url)&&await sprnetOn()){   /* 8 ديسمبر: تنزيل المناطق (dl=1) ينتظر النت كامل، ما ياخذ المحفوظ القديم */const old=v?null:await legacy(true);if(v||old){const fp=fetch(request).then(x=>{if(x&&x.ok)save(x);return x}).catch(()=>null);const w=await Promise.race([fp,new Promise(ok=>setTimeout(()=>ok('T'),1500))]);
    if(w!=='T'&&w&&w.ok)return w;if(v)return sdbResp(v);return old}}
  try{r=await fetch(request)}catch(e){r=null}
  if(r&&r.ok){save(r);return r}
  if(v)return sdbResp(v);const o=await legacy(true);if(o)return o;
  if(r)return r;throw new TypeError('offline');
}
async function springOffline(request,url){
  if(await sprdbOn())return springIdb(request,url);
  const c=await caches.open(SPRING_CACHE);
  if(/\/(index|sat)\.json$/.test(url.pathname)){
    const key=url.origin+url.pathname;
    try{await sprnetOn();if(SPRWEAK){const o0=await c.match(key)||await c.match(altSpring(url).split('?')[0]);const wk=await weakIndex(request,o0,x=>{c.put(key,x.clone()).catch(()=>{})});if(wk)return wk}}catch(e){}
    try{const r=await Promise.race([fetch(request),new Promise((_,no)=>setTimeout(()=>no(0),6000))]);if(r&&r.ok){c.put(key,r.clone());return r}}catch(e){}
    const old=await c.match(key);if(old)return old;
    const ak=altSpring(url);const old2=await c.match(ak.split('?')[0]);if(old2)return old2;
    return fetch(request);
  }
  const hit=await c.match(request)||await c.match(altSpring(url));if(hit)return hit;
  let r=null;try{r=await fetch(request)}catch(e){r=null}
  if(r&&r.ok){c.put(request,r.clone()).then(()=>{if(++springPuts%200===0)springTrim(c)}).catch(()=>{});return r}
  // بدون نت (أو فشل): نسخة أقدم من نفس المربع — القطع اللي ما تغيّرت ما تنعاد تنحمل
  const old=await c.match(request,{ignoreSearch:true})||await c.match(altSpring(url),{ignoreSearch:true});if(old)return old;
  if(r)return r;throw new TypeError('offline');
}
// 24 نوفمبر (أبو مالك: «طفيت النت وما اشتغلت»): الطبقة صارت تنزل من Cloudflare، والمحفوظ من قبل محفوظ بعنوان GitHub —
// بدون نت كان يدور بعنوان Cloudflare بس فما يلقاه. الحين يدور بالعنوانين (نفس الملف بالضبط)
function altSpring(url){if(url.pathname.indexOf('/spring-lab/')>=0)return url.href;const GH='https://raw.githubusercontent.com/f10f100a-debug/dalil-app/spring-data';
  return url.hostname==='spring.dalilbarr.com'?GH+url.pathname+url.search:'https://spring.dalilbarr.com'+url.pathname.replace('/f10f100a-debug/dalil-app/spring-data','')+url.search}
// حد المساحة: ~32000 ملف (~90 ميقا تقريبًا، البلاطة ~2.7 ك.ب) — الأقدم ينمسح أول
async function springTrim(c){try{const ks=await c.keys();if(ks.length>32000)for(const k of ks.slice(0,ks.length-30000))await c.delete(k)}catch(e){}}
