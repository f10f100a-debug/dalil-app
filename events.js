// «الأحداث»: معرض صور حيّ للمطر والسيول والربيع… مع تنبيهات الجوال.
// يُحمَّل عند الحاجة فقط، ولا يلمس البوصلة أو بيانات المستخدم المحفوظة.
(function(){
  'use strict';
  const B = window.DalilBridge;
  if(!B || window.DalilEvents) return;

  const SB = 'https://penhpgvjtxytgyrhmetg.supabase.co';
  const KEY = 'sb_publishable_WUbfRD9na71sHZ1rxFwImQ_JGzDOyXw';
  const VAPID = 'BGsDbPWMKyka54W4sadiQ-VGojUnqvMzC0Kg_EIdiSR6-LeX5G7iiGOXk3Sa0AAb4883sQDdA11aPVpiARfeol0';
  const FN = SB + '/functions/v1/';
  const PUB = SB + '/storage/v1/object/public/events/';
  const KINDS = [
    {id:'rain',   name:'مطر',       ico:'rain'},
    {id:'flood',  name:'سيل',       ico:'drop'},
    {id:'spring', name:'ربيع',      ico:'leaf'},
    {id:'dust',   name:'غبار',      ico:'dust'},
    {id:'road',   name:'حالة طريق', ico:'car'},
    {id:'other',  name:'أخرى',      ico:'camera'}
  ];
  const KIND = Object.fromEntries(KINDS.map(k=>[k.id, k]));
  const REGIONS = ['الرياض','مكة','المدينة','القصيم','الشرقية','عسير','تبوك','حائل','الحدود الشمالية','جازان','نجران','الباحة','الجوف'];
  const LS = {device:'dalil_device_id', nick:'dalil_nickname', seen:'dalil_events_seen', pushRegion:'dalil_push_region', blocked:'dalil_blocked_posters', terms:'dalil_ugc_terms_v1'};
  const esc = B.escapeHtml, ico = B.ico;
  const lsGet = k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const lsSet = (k, v)=>{ try{ localStorage.setItem(k, v); }catch(e){} };
  // طنّة داخل التطبيق: «نقرتين» لحدث جديد و«طنّة صافية» لتنبيه المطر (تُقفل من الإعدادات)
  const toneAt = {};
  // كل نوع له مفتاح (رنة التنبيهات / رنة الأحداث)، وإذا ما انضبط نرجع للإعداد القديم الموحّد dalil_tone
  const toneOff = kind=>{ const k = lsGet(kind === 'rain' ? 'dalil_tone_alert' : 'dalil_tone_event'); return k !== null ? k === '0' : lsGet('dalil_tone') === '0'; };
  function tone(kind, test){
    if(!test && (toneOff(kind) || document.visibilityState !== 'visible')) return;
    if(!test && Date.now() - (toneAt[kind] || 0) < 60000) return;   // ما نكرر نفس الرنة خلال دقيقة
    toneAt[kind] = Date.now();
    try{ const a = new Audio('assets/sounds/' + (kind === 'rain' ? 'rain' : 'event') + '.m4a'); a.volume = 0.9; a.play().catch(()=>{}); }catch(e){}
  }
  window.__dalilTone = tone;
  // منطقة التنبيهات: «auto» (الافتراضي) = منطقتك الحالية من الموقع وتتبعك إذا سافرت، '' = كل المناطق، أو منطقة ثابتة.
  // من لم يختر شيئًا سابقًا (المفتاح غير موجود) يُعامل كتلقائي.
  const AUTO = 'auto', LS_AUTO_REG = 'dalil_push_auto_region', LS_SENT_REG = 'dalil_push_sent_region';
  const regionPref = ()=>{ const v = lsGet('dalil_push_region'); return v === null ? AUTO : v; };
  const autoRegion = ()=>lsGet(LS_AUTO_REG) || '';
  // المنطقة الفعلية للاشتراك (تلقائي بدون موقع معروف = كل المناطق مؤقتًا)
  const effRegion = ()=>{ const p = regionPref(); return p === AUTO ? autoRegion() : p; };

  // الناشرون المحظورون (بصمة مجهولة من الخادم) — لا تظهر صورهم لهذا المستخدم
  const blocked = new Set((()=>{ try{ return JSON.parse(lsGet(LS.blocked) || '[]'); }catch(e){ return []; } })());
  const visible = list=>list.filter(e=>!e.poster || !blocked.has(e.poster));
  const st = {photoGps:null, events:[], loadedAt:0, loading:null, error:'', filter:'all', draft:null, sending:false, reported:new Set(), pendingOpen:null};
  const $ = id=>document.getElementById(id);

  function deviceId(){
    let id = lsGet(LS.device);
    if(!id){ id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); lsSet(LS.device, id); }
    return id;
  }
  // ---------- عدد المشاهدات (13 نوفمبر، طلب المشتركين) ----------
  // يظهر من 10 مشاهدات فأكثر (العدد الصغير ما يفيد ويحبط). صاحب الحدث يشوف عدده دايمًا + سطر شكر.
  const viewsTxt = n=>n >= 1000 ? (Math.round(n / 100) / 10) + ' ألف' : String(n);
  let myPoster = lsGet('dalil_my_poster') || '';
  function ensureMyPoster(){
    if(myPoster) return;
    const dev = lsGet(LS.device); if(!dev) return;
    fetch(SB + '/rest/v1/rpc/my_poster', {method:'POST', headers:{apikey:KEY, 'Content-Type':'application/json'}, body:JSON.stringify({p_dev:dev})})
      .then(r=>r.ok ? r.json() : '').then(v=>{ if(typeof v === 'string' && v){ myPoster = v; lsSet('dalil_my_poster', v); } }).catch(()=>{});
  }
  const isMine = e=>!!(myPoster && e.poster && e.poster === myPoster);
  setTimeout(ensureMyPoster, 3000);
  function countView(e){
    fetch(SB + '/rest/v1/rpc/event_view', {method:'POST', headers:{apikey:KEY, 'Content-Type':'application/json'}, body:JSON.stringify({p_id:e.id, p_dev:deviceId()})})
      .then(r=>r.ok ? r.json() : null).then(v=>{ if(typeof v !== 'number') return; e.views = v; const el = document.querySelector('#evViewer [data-ev-views="' + e.id + '"]'); if(el) el.outerHTML = viewsLine(e); }).catch(()=>{});
  }
  function viewsLine(e){
    const n = Number(e.views) || 0, mine = isMine(e);
    if(!mine && n < 10) return `<span data-ev-views="${esc(e.id)}"></span>`;
    return `<div data-ev-views="${esc(e.id)}">${n >= 10 || mine ? `<p class="ev-v-meta">👁 ${esc(viewsTxt(n))} مشاهدة</p>` : ''}${mine && n > 0 ? `<p class="ev-v-own">🙌 ${esc(viewsTxt(n))} ${n === 1 ? 'شخص شاف' : 'شخص شافوا'} حدثك — شكرًا لك</p>` : ''}</div>`;
  }
  function ago(iso){
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if(s < 60) return 'الآن';
    const m = Math.round(s / 60); if(m < 60) return 'قبل ' + m + ' د';
    const h = Math.round(m / 60); if(h < 24) return 'قبل ' + h + ' س';
    const d = Math.round(h / 24); return d === 1 ? 'أمس' : 'قبل ' + d + ' أيام';
  }
  function distText(e){
    const pos = B.getPos();
    if(!pos || e.lat == null || e.lng == null) return '';
    return B.fmtDist(B.haversine(pos.lat, pos.lng, e.lat, e.lng));
  }
  const kindBadge = k=>`<span class="ev-kind ev-k-${esc(k)}">${ico((KIND[k]||KIND.other).ico)}${esc((KIND[k]||KIND.other).name)}</span>`;

  // ---------- قراءة الأحداث ----------
  function fetchEvents(force){
    if(st.loading) return st.loading;
    if(!force && Date.now() - st.loadedAt < 60000) return Promise.resolve(st.events);
    const cols = 'id,created_at,expires_at,kind,caption,nickname,region,lat,lng,photo_path,thumb_path,width,height,poster,video_path,video_dur,views';
    st.loading = fetch(`${SB}/rest/v1/events?select=${cols}&order=created_at.desc&limit=120`, {headers:{apikey:KEY}, cache:'no-store'})
      .then(r=>{ if(!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(list=>{ const before = st.loadedAt ? newestAt() : 0; st.events = visible(Array.isArray(list) ? list : []); if(before && newestAt() > before) tone('event'); st.loadedAt = Date.now(); st.error = ''; updateNewDot(); return st.events; })
      .catch(()=>{ st.error = navigator.onLine === false ? 'offline' : 'failed'; return st.events; })
      .finally(()=>{ st.loading = null; });
    return st.loading;
  }
  function newestAt(){ return st.events.length ? new Date(st.events[0].created_at).getTime() : 0; }
  function updateNewDot(){
    const seen = Number(lsGet(LS.seen) || 0);
    const hasNew = newestAt() > seen && !paneVisible();
    B.setEventsDot(hasNew);
  }
  function markSeen(){ if(newestAt()) lsSet(LS.seen, String(newestAt())); B.setEventsDot(false); }
  const paneVisible = ()=>{ const p = $('evPane'); return !!p && !p.hidden && $('screen-weather').classList.contains('active'); };

  // ---------- العرض ----------
  function render(){
    const pane = $('evPane'); if(!pane) return;
    const list = st.filter === 'all' ? st.events : st.events.filter(e=>e.kind === st.filter);
    const chips = [{id:'all', name:'الكل'}, ...KINDS].map(k=>
      `<button type="button" class="chip${st.filter === k.id ? ' active' : ''}" data-ev-filter="${k.id}">${esc(k.name)}</button>`).join('');
    let body;
    if(!st.loadedAt && st.loading) body = `<div class="ev-grid">${'<div class="ev-tile ev-skel"></div>'.repeat(4)}</div>`;
    else if(!st.events.length && st.error) body = `<div class="pl-empty"><span class="cp-ic">${ico('cloud')}</span><b>${st.error === 'offline' ? 'لا يوجد اتصال بالإنترنت' : 'تعذّر تحميل الأحداث'}</b><span>الأحداث تحتاج اتصالًا. باقي التطبيق يعمل بدونه.</span><button type="button" class="cp-btn cp-btn-white ev-retry" data-ev-act="reload">إعادة المحاولة</button></div>`;
    else if(!list.length) body = `<div class="pl-empty"><span class="cp-ic">${ico('camera')}</span><b>${st.filter === 'all' ? 'لا توجد أحداث في آخر 3 أيام' : 'لا توجد صور من هذا النوع الآن'}</b><span>شاهدت مطرًا أو سيلًا أو ربيعًا؟ كن أول من يشارك الصورة.</span></div>`;
    else body = `<div class="ev-grid">${list.map(tile).join('')}</div>`;
    pane.innerHTML = `
      <div class="ev-head">
        <button type="button" class="cp-btn cp-btn-gold ev-add" data-ev-act="compose">${ico('camera')}أضف حدثًا</button>
        <button type="button" class="cp-icon-btn" data-ev-act="reload" aria-label="تحديث">${ico('refresh')}</button>
      </div>
      ${pushBanner()}
      <div class="chips ev-chips">${chips}</div>
      ${body}
      ${B.adHtml ? B.adHtml('events') : ''}
      <p class="ev-note">الصور من المشتركين، تُراجع قبل نشرها وتُحذف تلقائيًا بعد 3 أيام. يمكنك الإبلاغ عن أي صورة أو حظر ناشرها من داخلها. لا تصوّر وأنت تقود.${blocked.size ? ` <button type="button" class="ev-unblock" data-ev-act="unblock">إلغاء حظر ${blocked.size.toLocaleString('ar-SA-u-nu-latn')} ناشر</button>` : ''}</p>`;
    if(paneVisible()) markSeen();
  }
  function tile(e){
    const d = distText(e);
    const meta = [e.region, d].filter(Boolean).map(esc).join(' · ');
    return `<button type="button" class="ev-tile" data-ev-open="${esc(e.id)}" aria-label="${esc((KIND[e.kind]||KIND.other).name + ' ' + (e.caption || ''))}">
      <img src="${esc(PUB + e.thumb_path)}" alt="" loading="lazy" decoding="async">
      ${e.video_path ? `<span class="ev-play" aria-hidden="true">▶${e.video_dur ? `<small>${Math.round(e.video_dur)}ث</small>` : ''}</span>` : ''}
      <span class="ev-tile-top">${kindBadge(e.kind)}<span class="ev-ago">${esc(ago(e.created_at))}</span></span>
      ${(Number(e.views) || 0) >= 10 ? `<span class="ev-views">👁 ${esc(viewsTxt(Number(e.views)))}</span>` : ''}
      <span class="ev-tile-txt">${e.caption ? `<b>${esc(e.caption)}</b>` : ''}${meta ? `<small>${meta}</small>` : ''}</span>
    </button>`;
  }

  // ---------- عارض الصورة ----------
  function openViewer(id){
    const e = st.events.find(x=>x.id === id);
    if(!e){ B.toast('انتهت صلاحية هذه الصورة أو حُذفت'); return; }
    const v = $('evViewer');
    const d = distText(e);
    const hasLoc = e.lat != null && e.lng != null;
    v.innerHTML = `
      <div class="ev-v-bar">
        <button type="button" class="ev-v-close" data-ev-act="close" aria-label="رجوع"><b>✕</b>رجوع</button>
        ${kindBadge(e.kind)}<span class="ev-ago">${esc(ago(e.created_at))}</span>
      </div>
      <div class="ev-v-img">${e.video_path
        // الفيديو لا يتحمّل إلا عند الضغط على تشغيل (توفير باقة المستخدم والخطة المجانية)
        ? `<video src="${esc(PUB + e.video_path)}" poster="${esc(PUB + e.photo_path)}" controls playsinline preload="none"></video>`
        : `<img src="${esc(PUB + e.photo_path)}" alt="${esc(e.caption || (KIND[e.kind]||KIND.other).name)}">`}</div>
      <div class="ev-v-info">
        ${e.caption ? `<p class="ev-v-cap">${esc(e.caption)}</p>` : ''}
        <p class="ev-v-meta">${[e.region, d ? 'يبعد ' + d : '', e.nickname ? 'بعدسة ' + e.nickname : ''].filter(Boolean).map(esc).join(' · ')}</p>
        ${viewsLine(e)}
        ${hasLoc ? `<div class="ev-v-actions">
          <button type="button" class="cp-btn cp-btn-gold" data-ev-act="go" data-id="${esc(e.id)}">${ico('nav')}توجّه بالبوصلة</button>
          <button type="button" class="cp-btn cp-btn-white" data-ev-act="map" data-id="${esc(e.id)}">${ico('map')}على الخريطة</button>
        </div>` : '<p class="ev-v-meta">لم يُرفق المشترك موقع الصورة.</p>'}
        <button type="button" class="ev-report" data-ev-act="report" data-id="${esc(e.id)}"${st.reported.has(e.id) ? ' disabled' : ''}>${ico('flag')}${st.reported.has(e.id) ? 'تم الإبلاغ' : 'إبلاغ عن صورة غير مناسبة'}</button>
        ${e.poster ? `<button type="button" class="ev-report" data-ev-act="block" data-id="${esc(e.id)}">${ico('sos')}حظر هذا الناشر</button>` : ''}
      </div>`;
    v.classList.add('show');
    v.setAttribute('aria-hidden', 'false');
    countView(e); ensureMyPoster();
    // زر الرجوع في الأندرويد (وسحبة الرجوع) يسكّر العارض بدل ما يطلع من الصفحة
    try{ if(!(history.state && history.state.evViewer)) history.pushState({ evViewer: 1 }, ''); }catch(err){}
  }
  function closeViewer(fromBack){ if(fromBack !== true){ try{ if(history.state && history.state.evViewer) history.back(); }catch(err){} } const v = $('evViewer'); const vid = v.querySelector('video'); if(vid){ try{ vid.pause(); vid.removeAttribute('src'); vid.load(); }catch(e){} } v.classList.remove('show'); v.setAttribute('aria-hidden', 'true'); v.innerHTML = ''; }
  function eventPlace(e){
    const k = (KIND[e.kind]||KIND.other).name;
    return {id:'__event_' + e.id, name:k + (e.region ? ' — ' + e.region : '') + (e.caption ? ': ' + e.caption.slice(0, 40) : ''), icon:'📷', cat:'event', lat:e.lat, lng:e.lng, alt:null};
  }
  async function report(id){
    if(st.reported.has(id)) return;
    if(!confirm('الإبلاغ عن هذه الصورة؟ تُخفى تلقائيًا إذا أبلغ عنها أكثر من شخص.')) return;
    try{
      const r = await fetch(FN + 'dalil-public?a=report', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id})});
      if(!r.ok && r.status !== 429) throw new Error();
      st.reported.add(id);
      B.toast('شكرًا، وصل البلاغ وسنراجعه');
      openViewer(id);
    }catch(e){ B.toast('تعذّر إرسال البلاغ، حاول لاحقًا'); }
  }

  // حظر الناشر: تختفي كل صوره عند هذا المستخدم، ويُبلَّغ عن الصورة للمراجعة
  function block(id){
    const e = st.events.find(x=>x.id === id); if(!e || !e.poster) return;
    if(!confirm('حظر هذا الناشر؟ لن تظهر لك صوره بعد الآن، ويُرسل بلاغ عن هذه الصورة للمراجعة.')) return;
    blocked.add(e.poster); lsSet(LS.blocked, JSON.stringify([...blocked]));
    if(!st.reported.has(id)) fetch(FN + 'dalil-public?a=report', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id})}).then(()=>st.reported.add(id)).catch(()=>{});
    st.events = visible(st.events);
    closeViewer(); render();
    B.toast('تم حظر الناشر — لن تظهر لك صوره');
  }
  function unblockAll(){
    if(!confirm('إلغاء حظر كل الناشرين المحظورين (' + blocked.size + ')؟')) return;
    blocked.clear(); lsSet(LS.blocked, '[]'); fetchEvents(true).then(render); B.toast('أُلغي الحظر');
  }

  // ---------- إضافة حدث ----------
  function openComposer(){
    const s = $('evSheet');
    st.draft = null; st.photoGps = null;
    $('evPhotoPreview').innerHTML = `<span class="cp-ic">${ico('camera')}</span><b>اختر صورة أو فيديو</b><small>الفيديو حتى ${VMAX} ثوانٍ · يُصغَّر تلقائيًا قبل الرفع</small>`;
    $('evPhotoPreview').classList.remove('has');
    $('evCaption').value = '';
    $('evNick').value = lsGet(LS.nick) || '';
    // شروط النشر (متطلب أبل 1.2): تُطلب مرة واحدة ثم تُحفظ على الجهاز.
    const agreed = lsGet(LS.terms) === '1';
    $('evTerms').checked = agreed; $('evTermsRow').hidden = agreed;
    $('evKinds').innerHTML = KINDS.map(k=>`<button type="button" class="chip" data-ev-kind="${k.id}">${esc(k.name)}</button>`).join('');
    const pos = B.getPos();
    // لا نُرفق أي موقع افتراضيًا: يُحدَّد بعد قراءة وقت التصوير من الصورة نفسها.
    $('evLocRow').hidden = true;
    $('evAttachLoc').checked = false;
    $('evRegion').innerHTML = '<option value="">اختر المنطقة</option>' + REGIONS.map(r=>`<option>${esc(r)}</option>`).join('');
    if(pos) B.nearestRegion(pos.lat, pos.lng).then(r=>{ if(r && !$('evRegion').value) $('evRegion').value = r; });
    setStatus('');
    updateSendBtn();
    s.classList.add('show');
  }
  function closeComposer(){ $('evSheet').classList.remove('show'); dropDraft(); st.draft = null; }
  function dropDraft(){ if(!st.draft) return; if(st.draft.url) URL.revokeObjectURL(st.draft.url); if(st.draft.vurl) URL.revokeObjectURL(st.draft.vurl); }
  function selectedKind(){ const c = document.querySelector('#evKinds .chip.active'); return c ? c.dataset.evKind : ''; }
  function updateSendBtn(){ $('evSend').disabled = st.sending || !st.draft || !selectedKind() || !$('evTerms').checked; }
  // pct (0–1) يرسم شريط تقدم تحت النص
  function setStatus(t, err, pct){
    const el = $('evStatus'); el.textContent = t; el.classList.toggle('err', !!err);
    if(typeof pct === 'number'){ const b = document.createElement('span'); b.className = 'ev-prog'; b.innerHTML = '<i style="width:' + Math.round(Math.max(0.03, Math.min(1, pct)) * 100) + '%"></i>'; el.appendChild(b); }
  }

  function loadImage(file){
    return new Promise((resolve, reject)=>{
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = ()=>resolve({img, url});
      img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
  function toJpeg(img, maxSide, q){
    const w0 = img.naturalWidth || img.videoWidth, h0 = img.naturalHeight || img.videoHeight;
    const s = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(img, 0, 0, w, h);
    // إعادة الرسم على لوحة جديدة تحذف بيانات EXIF (الموقع الدقيق ونوع الجهاز) من الملف.
    return new Promise(res=>c.toBlob(b=>res({blob:b, w, h}), 'image/jpeg', q));
  }
  // قراءة وقت التصوير وموقعه (إن وُجد) من بيانات EXIF للصورة الأصلية، قبل حذفها.
  async function readExif(file){
    try{
      const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
      if(buf.getUint16(0) !== 0xFFD8) return {};
      let off = 2;
      while(off + 4 < buf.byteLength){
        const marker = buf.getUint16(off), len = buf.getUint16(off + 2);
        if(marker === 0xFFE1 && buf.getUint32(off + 4) === 0x45786966){ // "Exif"
          const t = off + 10, le = buf.getUint16(t) === 0x4949;
          const u16 = o=>buf.getUint16(t + o, le), u32 = o=>buf.getUint32(t + o, le);
          const ifd = o=>{ const n = u16(o), m = {}; for(let i = 0; i < n; i++){ const e = o + 2 + i * 12; m[u16(e)] = {type:u16(e + 2), count:u32(e + 4), val:e + 8}; } return m; };
          const str = en=>{ const p = en.count > 4 ? u32(en.val) : en.val; let r = ''; for(let i = 0; i < en.count - 1; i++) r += String.fromCharCode(buf.getUint8(t + p + i)); return r; };
          const rats = en=>{ const p = u32(en.val), a = []; for(let i = 0; i < en.count; i++) a.push(u32(p + i * 8) / (u32(p + i * 8 + 4) || 1)); return a; };
          const out = {};
          const ifd0 = ifd(u32(4));
          if(ifd0[0x8769]){
            const ex = ifd(u32(ifd0[0x8769].val));
            const dt = ex[0x9003] || ex[0x9004];
            if(dt){ const m = str(dt).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/); if(m) out.taken = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); }
          }
          if(ifd0[0x8825]){
            const g = ifd(u32(ifd0[0x8825].val));
            if(g[2] && g[4]){
              const dms = a=>a[0] + a[1] / 60 + a[2] / 3600;
              let lat = dms(rats(g[2])), lng = dms(rats(g[4]));
              if(g[1] && str(g[1]) === 'S') lat = -lat;
              if(g[3] && str(g[3]) === 'W') lng = -lng;
              if(Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.gps = {lat, lng};
            }
          }
          return out;
        }
        if(marker === 0xFFDA || (marker & 0xFF00) !== 0xFF00) break;
        off += 2 + len;
      }
    }catch(e){}
    return {};
  }
  // يحدد موقع الحدث: موقع التصوير المخزّن في الصورة، أو موقعك الآن إن كانت الصورة ملتقطة للتو فقط.
  function decideLocation(exif){
    const pos = B.getPos(), row = $('evLocRow'), box = $('evAttachLoc'), txt = $('evLocText');
    const fresh = exif.taken && Math.abs(Date.now() - exif.taken) < 30 * 60e3;
    st.photoGps = exif.gps || null;
    if(exif.gps){
      row.hidden = false; box.checked = true;
      txt.textContent = 'إرفاق موقع التصوير المحفوظ في الصورة ليتمكن الآخرون من التوجّه إليه';
    }else if(pos){
      row.hidden = false; box.checked = !!fresh;
      txt.textContent = fresh
        ? 'التُقطت الآن — إرفاق موقعي الحالي ليتمكن الآخرون من التوجّه إليه'
        : 'الصورة من مكاني الحالي (فعّلها فقط إذا كنت في مكان الحدث الآن)';
    }else{
      row.hidden = true; box.checked = false;
    }
    const g = st.photoGps || pos;
    if(g) B.nearestRegion(g.lat, g.lng).then(r=>{ if(r) $('evRegion').value = r; });
  }
  // ---------- الفيديو: حتى 10 ثوانٍ، يُعاد ضغطه في الجوال (~640 بكسل، ~1 ميقابت/ث) قبل الرفع ----------
  const VMAX = 10, VMAX_BYTES = 3 * 1024 * 1024;
  // 22 نوفمبر (أبو مالك: «صور الفيديو في الأحداث ضعيفة»): تجربة dalil_lab_vhq = 720p (1280×720) و1.7 ميقابت (~2.5 ميقا لعشر ثواني، تحت حد السيرفر 3)
  // والعادي 480 بكسل و0.9 ميقابت. إذا طلع أكبر من الحد يرجع للعادي تلقائيًا.
  const VQ_STD = {px:480, wc:900000, mr:650000, keep:1.3 * 1024 * 1024}, VQ_HQ = {px:1280, wc:1700000, mr:1800000, keep:2.4 * 1024 * 1024};
  const VQ = lsGet('dalil_lab_vhq') === '1' ? VQ_HQ : VQ_STD, VKEEP_BYTES = VQ.keep;
  function recMime(){
    if(!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'].find(t=>{ try{ return MediaRecorder.isTypeSupported(t); }catch(e){ return false; } }) || '';
  }
  function loadVideo(file){
    // آيفون: الفيديو لازم يكون داخل الصفحة ويتشغّل لحظة حتى يفك أول إطار (وإلا ما توصل loadeddata)
    return new Promise((resolve, reject)=>{
      const url = URL.createObjectURL(file), v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto';
      v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
      document.body.appendChild(v);
      let done = false;
      const fail = why=>{ if(done) return; done = true; clearTimeout(to); v.remove(); URL.revokeObjectURL(url); reject(new Error(why)); };
      const ok = ()=>{ if(done) return; done = true; clearTimeout(to); resolve({v, url}); };
      const to = setTimeout(()=>fail('timeout'), 20000);
      v.onloadedmetadata = ()=>{
        if(!v.videoWidth) return;
        const p = v.play(); if(p && p.then) p.then(()=>{ v.pause(); ok(); }).catch(()=>ok()); else ok();
      };
      v.onerror = ()=>fail('decode ' + (v.error ? v.error.code : ''));
      v.src = url; v.load();
    });
  }
  const seek = (v, t)=>new Promise(res=>{ const done = ()=>{ v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 3000); });
  async function recompress(v, dur, onProgress, q = VQ){
    const mime = recMime(); if(!mime) return null;
    const s = Math.min(1, q.px / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s / 2) * 2; c.height = Math.round(v.videoHeight * s / 2) * 2;
    const x = c.getContext('2d'), stream = c.captureStream(24);
    // الصوت (صوت السيل مهم) — إذا رفض المتصفح تشغيل الصوت نكمل بدونه
    let ac = null;
    try{
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const src = ac.createMediaElementSource(v), dest = ac.createMediaStreamDestination();
      src.connect(dest); dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
      v.muted = false;
    }catch(e){ ac = null; v.muted = true; }
    await seek(v, 0);
    try{ if(ac) await ac.resume(); await v.play(); }
    catch(e){ v.muted = true; await v.play(); }
    const rec = new MediaRecorder(stream, {mimeType:mime, videoBitsPerSecond:q.mr, audioBitsPerSecond:48000});
    const parts = [];
    rec.ondataavailable = e=>{ if(e.data && e.data.size) parts.push(e.data); };
    const stopped = new Promise(res=>rec.onstop = res);
    rec.start(500);
    await new Promise(res=>{
      // نوقف التسجيل بالضبط عند نهاية المقطع (المقاطع الأقصر من 10 ثوانٍ ما تنمد بصورة ثابتة)
      const end = Math.min(dur, VMAX);
      let fin = false;
      const finish = ()=>{ if(fin) return; fin = true; v.removeEventListener('ended', finish); clearTimeout(guard); res(); };
      v.addEventListener('ended', finish);
      const draw = ()=>{
        if(fin) return;
        x.drawImage(v, 0, 0, c.width, c.height);
        onProgress(Math.min(1, v.currentTime / end));
        if(v.currentTime >= end - 0.03 || v.ended || v.paused){ finish(); return; }
        v.requestVideoFrameCallback ? v.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
      };
      draw();
      const guard = setTimeout(finish, (end + 3) * 1000);
    });
    v.pause(); rec.stop(); await stopped;
    stream.getTracks().forEach(t=>t.stop()); if(ac) ac.close().catch(()=>{});
    return new Blob(parts, {type:'video/mp4'});
  }
  // 8 نوفمبر: تسجيل الشاشة (MediaRecorder) في أندرويد يطلع ملف مقطّع: الصورة توقف قبل الصوت (7.7 ث مقابل 12.8)
  // وتوقيتات مكررة، فالمقطع يشتغل شوي ويوقف. الحين: ضغط إطار إطار (WebCodecs) بتوقيت كل إطار الحقيقي،
  // والصوت من الملف نفسه، في MP4 عادي (fast start). الأجهزة اللي ما تدعمه ترجع للطريقة القديمة.
  let muxerP = null;
  function loadMuxer(){
    if(window.Mp4Muxer) return Promise.resolve(true);
    if(!muxerP) muxerP = new Promise(res=>{ const sc = document.createElement('script'); sc.src = 'vendor/mp4-muxer.min.js?v=1'; sc.onload = ()=>res(!!window.Mp4Muxer); sc.onerror = ()=>{ muxerP = null; res(false); }; document.head.appendChild(sc); });
    return muxerP;
  }
  async function decodeAudio(file, end){
    let ac = null;
    try{
      const C = window.AudioContext || window.webkitAudioContext; if(!C) return null;
      try{ ac = new C({sampleRate:48000}); }catch(e){ ac = new C(); }
      const buf = await new Promise((res, rej)=>{ file.arrayBuffer().then(ab=>{ const p = ac.decodeAudioData(ab, res, rej); if(p && p.then) p.then(res, rej); }, rej); });
      return buf && buf.length ? buf : null;
    }catch(e){ return null; }
    finally{ if(ac && ac.close) ac.close().catch(()=>{}); }
  }
  async function pickAudioCodec(sr, ch){
    if(!window.AudioEncoder) return null;
    for(const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]){
      try{ const r = await AudioEncoder.isConfigSupported({codec, sampleRate:sr, numberOfChannels:ch, bitrate:64000}); if(r && r.supported) return {codec, mux}; }catch(e){}
    }
    return null;
  }
  async function recompressWC(file, v, dur, onProgress, q = VQ){
    if(!window.VideoEncoder || !window.VideoFrame || !v.requestVideoFrameCallback) return null;
    if(!(await loadMuxer())) return null;
    const end = Math.min(dur, VMAX);
    const s = Math.min(1, q.px / Math.max(v.videoWidth, v.videoHeight));
    const W = Math.round(v.videoWidth * s / 2) * 2, H = Math.round(v.videoHeight * s / 2) * 2;
    const vcfg = {codec:'avc1.42E01F', width:W, height:H, bitrate:q.wc, framerate:24, avc:{format:'avc'}};
    try{ const r = await VideoEncoder.isConfigSupported(vcfg); if(!r || !r.supported) return null; }catch(e){ return null; }
    // الصوت: من الملف كامل (ما يعتمد على التشغيل)، ونقصّه على نفس طول الصورة
    const ab = await decodeAudio(file, end);
    const ch = ab ? Math.min(2, ab.numberOfChannels) : 0;
    const acodec = ab ? await pickAudioCodec(ab.sampleRate, ch) : null;
    if(ab && !acodec) return null;   // فيه صوت والجهاز ما يقدر يضغطه → الطريقة القديمة (صوت السيل مهم)
    const M = window.Mp4Muxer;
    const muxer = new M.Muxer({target:new M.ArrayBufferTarget(), fastStart:'in-memory', firstTimestampBehavior:'offset',
      video:{codec:'avc', width:W, height:H}, ...(acodec ? {audio:{codec:acodec.mux, sampleRate:ab.sampleRate, numberOfChannels:ch}} : {})});
    let err = null;
    const venc = new VideoEncoder({output:(c, m)=>muxer.addVideoChunk(c, m), error:e=>{ err = e; }});
    venc.configure(vcfg);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    v.muted = true;
    await seek(v, 0);
    let lastTs = -1, lastKey = -1e9, frames = 0;
    await new Promise(res=>{
      let fin = false;
      const finish = ()=>{ if(fin) return; fin = true; v.removeEventListener('ended', finish); clearTimeout(guard); res(); };
      v.addEventListener('ended', finish);
      const grab = (now, meta)=>{
        if(fin || err) return finish();
        const t = meta && Number.isFinite(meta.mediaTime) ? meta.mediaTime : v.currentTime;
        if(t > end + 0.02){ finish(); return; }
        const ts = Math.round(t * 1e6);
        if(ts > lastTs){
          x.drawImage(v, 0, 0, W, H);
          const f = new VideoFrame(c, {timestamp:ts});
          const key = ts - lastKey >= 2e6; if(key) lastKey = ts;
          // المشفّر متأخر (جوال ضعيف)؟ نتخطى الإطار بدل ما يتكدس — التوقيت يبقى صحيح
          if(venc.encodeQueueSize < 6 || key) venc.encode(f, {keyFrame:key}); f.close();
          lastTs = ts; frames++;
        }
        onProgress(Math.min(1, t / end));
        if(t >= end - 0.03 || v.ended){ finish(); return; }
        v.requestVideoFrameCallback(grab);
      };
      v.requestVideoFrameCallback(grab);
      const guard = setTimeout(finish, (end + 4) * 1000);
      const p = v.play(); if(p && p.catch) p.catch(()=>finish());
    });
    v.pause();
    await venc.flush(); venc.close();
    if(err || frames < 3) return null;
    if(acodec){
      const sr = ab.sampleRate, n = Math.min(ab.length, Math.round((lastTs / 1e6 + 1 / 24) * sr));
      const aenc = new AudioEncoder({output:(c, m)=>muxer.addAudioChunk(c, m), error:e=>{ err = e; }});
      aenc.configure({codec:acodec.codec, sampleRate:sr, numberOfChannels:ch, bitrate:64000});
      const chans = [...Array(ch)].map((_, k)=>ab.getChannelData(k));
      const STEP = 4800;
      for(let i = 0; i < n && !err; i += STEP){
        const len = Math.min(STEP, n - i), data = new Float32Array(len * ch);
        for(let k = 0; k < ch; k++) data.set(chans[k].subarray(i, i + len), k * len);
        const ad = new AudioData({format:'f32-planar', sampleRate:sr, numberOfFrames:len, numberOfChannels:ch, timestamp:Math.round(i / sr * 1e6), data});
        aenc.encode(ad); ad.close();
      }
      await aenc.flush(); aenc.close();
      if(err) return null;
    }
    muxer.finalize();
    return new Blob([muxer.target.buffer], {type:'video/mp4'});
  }
  // للفحص الآلي فقط (tools/test/video.cjs): يضغط ملف ويرجّع النتيجة بدون رفع
  window.__dalilVideoTest = async (file, old)=>{ const {v, url} = await loadVideo(file); try{ return old ? await recompress(v, v.duration, ()=>{}) : await recompressWC(file, v, v.duration, ()=>{}); } finally{ v.pause(); v.remove(); URL.revokeObjectURL(url); } };
  async function prepareVideo(file){
    setStatus('جارٍ تجهيز الفيديو…');
    const {v, url} = await loadVideo(file);
    try{
      const dur = v.duration;
      if(!Number.isFinite(dur) || dur <= 0.3) throw new Error('decode');
      await seek(v, Math.min(0.6, dur / 2));
      const full = await toJpeg(v, 1280, 0.72), thumb = await toJpeg(v, 420, 0.7);
      if(!full.blob || !thumb.blob) throw new Error('encode');
      let vid = null;
      if(/mp4/.test(file.type) && file.size <= VKEEP_BYTES && dur <= VMAX + 0.5) vid = file;   // صغير أصلًا
      else {
        const prog = p=>setStatus('جارٍ تجهيز الفيديو… ' + Math.round(p * 100) + '٪ — خلّ الشاشة مفتوحة', false, p);
        try{ vid = await recompressWC(file, v, dur, prog); }catch(e){ vid = null; if(window.__dalilReport) window.__dalilReport('video wc: ' + (e && (e.message || e.name)), ''); }
        if(!vid) vid = await recompress(v, dur, prog);
        if(vid && vid.size > VMAX_BYTES && VQ !== VQ_STD){   // الجودة العالية طلعت كبيرة: نعيد بالعادي
          let v2 = null;
          try{ v2 = await recompressWC(file, v, dur, prog, VQ_STD); }catch(e){ v2 = null; }
          if(!v2) v2 = await recompress(v, dur, prog, VQ_STD);
          if(v2) vid = v2;
        }
      }
      if(!vid) throw Object.assign(new Error('nosupport'), {msg:'جهازك لا يدعم ضغط الفيديو. جرّب مقطعًا أقصر (أقل من 3 ميقا) أو أرسل صورة.'});
      if(vid.size > VMAX_BYTES) throw Object.assign(new Error('big'), {msg:'الفيديو كبير بعد الضغط. جرّب مقطعًا أقصر.'});
      dropDraft();
      st.draft = {photo:full.blob, thumb:thumb.blob, w:full.w, h:full.h, url:URL.createObjectURL(full.blob), video:vid, vdur:Math.min(dur, VMAX), vurl:URL.createObjectURL(vid)};
      const p = $('evPhotoPreview');
      p.classList.add('has');
      p.innerHTML = `<video src="${st.draft.vurl}" poster="${st.draft.url}" muted playsinline autoplay loop></video><small>🎬 ${Math.round(st.draft.vdur)} ث · ${(vid.size / 1048576).toFixed(1)} ميقا${dur > VMAX + 0.5 ? ' · أول ' + VMAX + ' ثوانٍ' : ''} · اضغط لتغييره</small>`;
      setStatus(selectedKind() ? '' : 'اختر نوع الحدث');
    }finally{ v.pause(); v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); }
  }
  async function preparePhoto(file){
    if(!file) return;
    if(/^video\//.test(file.type) || /\.(mov|mp4|m4v)$/i.test(file.name || '')){
      try{ st.photoGps = null; $('evLocRow').hidden = true; await prepareVideo(file); decideLocation({taken:file.lastModified}); }
      catch(e){ st.draft = null; if(window.__dalilReport) window.__dalilReport('video: ' + (e && (e.message || e.name)), (file.type || '?') + ' ' + Math.round(file.size / 1048576) + 'MB'); setStatus(e.msg || 'تعذّر قراءة الفيديو. جرّب مقطعًا آخر. (' + String(e && (e.message || e.name) || e).slice(0, 60) + ')', true); }
      updateSendBtn(); return;
    }
    if(!/^image\//.test(file.type || 'image/')){ setStatus('الملف ليس صورة', true); return; }
    setStatus('جارٍ تجهيز الصورة…');
    try{
      const exif = await readExif(file);
      const {img, url} = await loadImage(file);
      let full = await toJpeg(img, 1280, 0.72);
      if(full.blob && full.blob.size > 850 * 1024) full = await toJpeg(img, 1080, 0.6);
      const thumb = await toJpeg(img, 420, 0.7);
      URL.revokeObjectURL(url);
      if(!full.blob || !thumb.blob) throw new Error('encode');
      dropDraft();
      st.draft = {photo:full.blob, thumb:thumb.blob, w:full.w, h:full.h, url:URL.createObjectURL(full.blob)};
      const p = $('evPhotoPreview');
      p.classList.add('has');
      p.innerHTML = `<img src="${st.draft.url}" alt="معاينة الصورة"><small>${Math.round(full.blob.size / 1024)} ك.ب · اضغط لتغييرها</small>`;
      decideLocation(exif);
      setStatus(selectedKind() ? '' : 'اختر نوع الحدث');
    }catch(e){
      st.draft = null;
      setStatus('تعذّر قراءة الصورة. جرّب صورة أخرى.', true);
    }
    updateSendBtn();
  }
  // رفع بـ XHR عشان نعرف النسبة (fetch ما يعطي تقدم الرفع)
  function upload(fd){
    return new Promise((resolve, reject)=>{
      const x = new XMLHttpRequest(), t0 = Date.now();
      x.open('POST', FN + 'dalil-public?a=submit');
      x.timeout = 180000;
      x.upload.onprogress = e=>{
        if(!e.lengthComputable) return;
        const p = e.loaded / e.total, secs = (Date.now() - t0) / 1000, left = p > 0.05 ? Math.round(secs / p - secs) : null;
        setStatus(p >= 0.995 ? 'تم الرفع، جارٍ الحفظ…' : 'جارٍ الرفع ' + Math.round(p * 100) + '٪' + (left != null && left > 2 ? ' · باقي تقريبًا ' + (left > 90 ? Math.round(left / 60) + ' د' : left + ' ث') : '') + ' · ' + (e.total / 1048576).toFixed(1) + ' ميقا', false, p);
      };
      x.onload = ()=>{ let j = {}; try{ j = JSON.parse(x.responseText); }catch(e){} resolve({ok:x.status >= 200 && x.status < 300, status:x.status, json:j}); };
      x.onerror = x.ontimeout = ()=>reject(Object.assign(new Error('net'), {offline:navigator.onLine === false}));
      x.send(fd);
    });
  }
  async function send(){
    if(st.sending || !st.draft || !selectedKind() || !$('evTerms').checked) return;
    lsSet(LS.terms, '1');
    const pos = B.getPos();
    const fd = new FormData();
    fd.append('photo', st.draft.photo, 'photo.jpg');
    fd.append('thumb', st.draft.thumb, 'thumb.jpg');
    if(st.draft.video){ fd.append('video', st.draft.video, 'video.mp4'); fd.append('vdur', String(st.draft.vdur)); }
    fd.append('kind', selectedKind());
    fd.append('caption', $('evCaption').value.trim().slice(0, 140));
    fd.append('region', $('evRegion').value);
    const nick = $('evNick').value.trim().slice(0, 24);
    lsSet(LS.nick, nick);
    fd.append('nickname', nick);
    fd.append('device', deviceId());
    fd.append('w', String(st.draft.w)); fd.append('h', String(st.draft.h));
    const loc = st.photoGps || pos;
    if(loc && $('evAttachLoc').checked && !$('evLocRow').hidden){ fd.append('lat', String(loc.lat)); fd.append('lng', String(loc.lng)); }
    st.sending = true; updateSendBtn(); setStatus('جارٍ الرفع…', false, 0);
    try{
      let r = null;
      for(let attempt = 0; attempt < 4 && !r; attempt++){
        if(attempt){
          for(let w = 5 * attempt; w > 0; w--){ setStatus('الشبكة ضعيفة — نعيد المحاولة بعد ' + w + ' ث…'); await new Promise(z=>setTimeout(z, 1000)); }
        }
        r = await upload(fd).catch(e=>{ if(e && e.offline && attempt === 3) throw e; return null; });
      }
      if(!r) throw new Error('net');
      const j = r.json;
      if(!r.ok){
        const msg = {rate_limited:'وصلت للحد اليومي للمشاركات. حاول غدًا.', too_large:'الملف كبير جدًا.', bad_image:'صيغة الصورة غير مدعومة.', bad_video:'صيغة الفيديو غير مدعومة.', busy:'الخدمة مشغولة الآن، حاول بعد قليل.'}[j.error] || 'تعذّر الإرسال، حاول مرة أخرى.';
        setStatus(msg, true);
        return;
      }
      const wasVideo = !!st.draft.video;
      closeComposer();
      B.toast(wasVideo ? 'شكرًا! سيظهر الفيديو بعد مراجعته' : 'شكرًا! ستظهر صورتك بعد مراجعتها');
    }catch(e){
      setStatus(navigator.onLine === false ? 'لا يوجد اتصال. أرسلها عندما تتوفر الشبكة.' : 'تعذّر الإرسال، حاول مرة أخرى.', true);
    }finally{
      st.sending = false; updateSendBtn();
    }
  }

  // ---------- التنبيهات ----------
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = ()=>window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const NATIVE = !!window.DALIL_NATIVE_PUSH;
  const PN = ()=>{ const C = window.Capacitor; return (C.Plugins && C.Plugins.PushNotifications) || C.registerPlugin('PushNotifications'); };
  const LS_TOKEN = 'dalil_apns_token';
  const pushSupported = ()=>NATIVE || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  // تطبيق الآيفون (1.2+): تنبيهات أبل الأصلية بدل تنبيهات المتصفح
  function nativeToken(){
    return new Promise(async (resolve, reject)=>{
      const p = PN(); const hs = [];
      const done = (fn, v)=>{ hs.forEach(h=>h && h.remove && h.remove()); fn(v); };
      hs.push(await p.addListener('registration', t=>{ const v = String(t.value || ''); done(resolve, /^[0-9a-f]+$/i.test(v) ? v.toLowerCase() : v); }));   // رمز أبل hex (صغير)، رمز أندرويد (FCM) حساس لحالة الحروف
      hs.push(await p.addListener('registrationError', e=>done(reject, new Error((e && e.error) || 'registration'))));
      setTimeout(()=>done(reject, new Error('timeout')), 20000);
      if(window.DALIL_ANDROID){ try{ await p.createChannel({id:'dalil', name:'تنبيهات دليل', description:'المطر والسيول والفياض', importance:5, visibility:1, vibration:true}); }catch(e){} }   // قناة عالية: يطلع التنبيه فوق الشاشة مع صوت
      try{ await p.register(); }catch(e){ done(reject, e); }
    });
  }
  async function nativeSubscribe(region){
    let perm = await PN().checkPermissions();
    if(perm.receive !== 'granted') perm = await PN().requestPermissions();
    if(perm.receive !== 'granted') throw Object.assign(new Error('denied'), {denied:true});
    const token = await nativeToken();
    // أندرويد (رمز فايربيس): يتسجّل عبر دالة قاعدة البيانات push_android_sub
    const and = !/^[0-9a-f]+$/.test(token);
    const r = and ? await fetch(SB + '/rest/v1/rpc/push_android_sub', {method:'POST', headers:{'Content-Type':'application/json', apikey:KEY, authorization:'Bearer ' + KEY}, body:JSON.stringify({p_token:token, p_region:region || ''})})
      : await fetch(FN + 'dalil-public?a=subscribe_native', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({token, region})});
    if(!r.ok) throw new Error('subscribe ' + r.status);
    if(and){ const j = await r.json().catch(()=>({})); if(!j.ok) throw new Error('subscribe ' + (j.error || 'fail')); }
    lsSet(LS_TOKEN, token); lsSet(LS_SENT_REG, region || '');
  }
  // سريع: يطلب الإذن فقط ويرجع فورًا، والتسجيل (رمز Apple + سيرفرنا) يكمل في الخلفية مع إعادة المحاولة
  async function nativePermission(){
    let perm = await PN().checkPermissions();
    if(perm.receive !== 'granted') perm = await PN().requestPermissions();
    return perm.receive === 'granted';
  }
  let bgSub = null;
  function nativeSubscribeBg(region, onDone){
    if(bgSub) return bgSub;
    const waits = [0, 5000, 20000, 60000];
    bgSub = (async()=>{
      for(let i = 0; i < waits.length; i++){
        if(waits[i]) await new Promise(r=>setTimeout(r, waits[i]));
        if(!navigator.onLine) await new Promise(r=>addEventListener('online', r, {once:true}));
        try{ await nativeSubscribe(region); await refreshPushState(); onDone && onDone(true); return true; }catch(e){ if(e && e.denied) break; }
      }
      onDone && onDone(false); return false;
    })().finally(()=>{ bgSub = null; });
    return bgSub;
  }
  async function nativeUnsubscribe(){
    const token = lsGet(LS_TOKEN);
    if(token && !/^[0-9a-f]+$/.test(token)) fetch(SB + '/rest/v1/rpc/push_android_unsub', {method:'POST', headers:{'Content-Type':'application/json', apikey:KEY, authorization:'Bearer ' + KEY}, body:JSON.stringify({p_token:token})}).catch(()=>{});
    else if(token) fetch(FN + 'dalil-public?a=unsubscribe_native', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({token})}).catch(()=>{});
    try{ localStorage.removeItem(LS_TOKEN); localStorage.removeItem('dalil_fayd_synced'); }catch(e){}
    try{ await PN().unregister(); }catch(e){}
  }
  // تنبيه وصل والصفحة مفتوحة (الموقع): الخدمة تعرضه بدون صوت الجوال وتطلب الطنّة هنا
  if(!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e=>{
    const d = e.data || {}; if(d.type === 'dalil-tone') tone(d.kind);
  });
  if(NATIVE){
    // الضغط على التنبيه يفتح الصفحة المرتبطة به (الحدث أو الأجواء)
    PN().addListener('pushNotificationActionPerformed', a=>{
      const n = a && a.notification, url = n && n.data && n.data.url;
      // نص التنبيه يُحفظ قبل الفتح، فيطلع فوق الخريطة (قبل كان يختفي)
      if(n && (n.title || n.body)) lsSet('dalil_last_alert', JSON.stringify({t:n.title || '', b:n.body || '', at:Date.now()}));
      if(url){ try{ const u = new URL(url, location.href); if(/screen=track/.test(u.search)) u.searchParams.set('alert', '1'); if(u.origin === location.origin) location.href = u.href; }catch(e){} }
    });
    PN().addListener('pushNotificationReceived', n=>{ toneAt.event = toneAt.rain = Date.now(); if(n && (n.title || n.body)) B.toast('🔔 ' + [n.title, n.body].filter(Boolean).join(' — ')); });
    // تحديث الرمز بصمت عند كل فتح (قد يتغير بعد تحديث النظام)
    if(lsGet(LS_TOKEN)) PN().checkPermissions().then(p=>{ if(p.receive === 'granted') nativeSubscribe(effRegion()).catch(()=>{}); });
  }
  function b64uToU8(s){ const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c=>c.charCodeAt(0)); }
  async function currentSub(){
    if(!pushSupported()) return null;
    try{ const reg = await navigator.serviceWorker.getRegistration(); return reg ? await reg.pushManager.getSubscription() : null; }catch(e){ return null; }
  }
  let pushOn = false, nativeDenied = false;
  // يحدّث «منطقتي الحالية» من الموقع (محليًا — الموقع لا يُرسل)
  async function syncAuto(){
    if(regionPref() !== AUTO) return;
    try{ const r = await B.myRegion(); if(r) lsSet(LS_AUTO_REG, r); }catch(e){}
  }
  // قبل تسجيل الاشتراك: ننتظر الموقع لين 8 ثواني (قبل كان ينحفظ على «كل المناطق» إذا ما تحدد الموقع بعد)
  async function ensureRegion(){
    if(regionPref() !== AUTO || autoRegion()) return;
    for(let i = 0; i < 4 && !autoRegion(); i++){ await syncAuto(); if(!autoRegion()) await new Promise(r=>setTimeout(r, 2000)); }
  }
  function noRegionHint(){
    if(regionPref() === AUTO && !autoRegion()) setTimeout(()=>B.toast('ما قدرنا نحدد منطقتك — اختر منطقتك من الإعدادات ← التنبيهات عشان توصلك تنبيهات المطر'), 2500);
  }
  // التلقائي يتبعك: إذا تغيّرت منطقتك (سفر/رحلة) نحدّث اشتراك التنبيهات بصمت
  let following = false;
  async function followRegion(){
    if(following || regionPref() !== AUTO) return;
    following = true;
    try{
      await syncAuto();
      const r = autoRegion();
      if(!r || !pushOn || lsGet(LS_SENT_REG) === r) return;
      const first = !lsGet(LS_SENT_REG);
      if(NATIVE) await nativeSubscribe(r);
      else{ const sub = await currentSub(); if(!sub) return; await postSub(sub, r); }
      B.toast(first ? '🔔 صارت تنبيهاتك لمنطقة ' + r + ' حسب موقعك — تقدر تغيّرها من الإعدادات' : '🔔 تنبيهاتك صارت لمنطقة ' + r + ' (منطقتك الحالية)');
    }catch(e){}
    finally{ following = false; renderPushSettings(); }
  }
  async function refreshPushState(){
    if(NATIVE){ let g = false; try{ g = (await PN().checkPermissions()).receive === 'granted'; }catch(e){} pushOn = g && !!lsGet(LS_TOKEN); nativeDenied = !g && !!lsGet('dalil_apns_asked'); renderPushSettings(); syncFayd(); syncNear(); return; }
    if(window.DALIL_NATIVE){ renderPushSettings(); return; } pushOn = !!(await currentSub()) && Notification.permission === 'granted'; renderPushSettings(); syncFayd(); syncNear(); }
  function pushBanner(){
    if(pushOn || (window.DALIL_NATIVE && !NATIVE)) return '';
    return `<div class="ev-push"><span class="cp-ic">${ico('bell')}</span><span><b>نبّهني عند السيول والأمطار</b><small>تصلك صور منطقتك فور نشرها</small></span><button type="button" class="cp-btn cp-btn-white" data-ev-act="push-settings">تفعيل</button></div>`;
  }
  function renderPushSettings(){
    const box = $('pushBox'); if(!box) return;
    if(window.DALIL_NATIVE && !NATIVE){ const t=$('pushTitle'); if(t) t.hidden=true; box.hidden=true; return; }
    if(NATIVE){ const t=$('pushTitle'); if(t) t.hidden=false; box.hidden=false; }
    const sel = $('pushRegion');
    if(sel && !sel.options.length){
      sel.innerHTML = '<option value="auto">منطقتي الحالية (تلقائي)</option><option value="">كل المناطق (صور الأحداث فقط)</option>' + REGIONS.map(r=>`<option>${esc(r)}</option>`).join('');
    }
    if(sel){
      sel.value = regionPref();
      const o = sel.querySelector('option[value="auto"]'); if(o) o.textContent = 'منطقتي الحالية (تلقائي)' + (autoRegion() ? ' — ' + autoRegion() : '');
    }
    const status = $('pushStatus'), btn = $('pushToggle');
    if(!pushSupported()){
      if(window.DALIL_NATIVE){ const t=$('pushTitle'); if(t) t.hidden=true; box.hidden=true; return; }   // تطبيق الآيفون: تنبيهات الويب غير متاحة داخله
      status.textContent = isIOS && !standalone()
        ? 'على الآيفون: افتح دليل في Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، ثم افتحه من الأيقونة وفعّل التنبيهات من هنا.'
        : 'هذا المتصفح لا يدعم التنبيهات.';
      btn.hidden = true; return;
    }
    btn.hidden = false;
    if(NATIVE ? nativeDenied && !pushOn : Notification.permission === 'denied'){
      status.textContent = 'التنبيهات مرفوضة. فعّلها من إعدادات الجوال ← دليل ← الإشعارات.';
      btn.hidden = true; return;
    }
    status.textContent = pushOn ? (effRegion()
        ? 'التنبيهات مفعّلة ✓ — تصلك تنبيهات المطر وصور الأحداث لمنطقة ' + effRegion() + (regionPref() === AUTO ? '، وتتغير تلقائيًا إذا سافرت لمنطقة ثانية' : '') + '.'
        : regionPref() === AUTO ? 'التنبيهات مفعّلة ✓ — بانتظار تحديد موقعك. فعّل الموقع أو اختر منطقتك عشان توصلك تنبيهات المطر.'
        : 'التنبيهات مفعّلة ✓ — تصلك صور الأحداث من كل المملكة. تنبيهات المطر التلقائية تحتاج تختار منطقة.') : 'تصلك صور السيول والأمطار والإعلانات المهمة فور نشرها. لا نحفظ اسمك ولا رقمك.';
    btn.textContent = pushOn ? 'إيقاف التنبيهات' : 'تفعيل التنبيهات';
    btn.className = 'cp-btn ' + (pushOn ? 'cp-btn-white' : 'cp-btn-gold');
    if(NATIVE && bgSub && !pushOn){ status.textContent = 'جاري تسجيل جوالك للتنبيهات…'; btn.textContent = '⏳ جاري التفعيل…'; }
    renderFaydSettings(); renderNear();
    const p = $('evPane'); if(p && !p.hidden) render();
  }
  // ---------- تنبيه اخضرار الفياض ----------
  // النطاق (0 = إيقاف) والفياض المتابَعة على الجهاز، وتُرسل مع اشتراك التنبيهات وموقعك مقرّبًا لـ0.25° (~25 كم) فقط
  const LS_FY = 'dalil_fayd_km', LS_FYF = 'dalil_fayd_follow', LS_FYS = 'dalil_fayd_synced';
  const fyKm = ()=>+(lsGet(LS_FY) || 0);
  const fyFollow = ()=>{ try{ const a = JSON.parse(lsGet(LS_FYF) || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } };
  async function fySub(){
    if(NATIVE){ const t = lsGet(LS_TOKEN); return t ? {kind:'ios', sub:t} : null; }
    const s = await currentSub(); return s ? {kind:'web', sub:s.endpoint} : null;
  }
  // رمز الجهاز لتجربة «نبّهني حسب موقعي» (نفس البصمة اللي يحسبها الخادم: أول 12 من SHA-256 لـ kind+sub) — نعرض أول 6
  window.__dalilNearCode = async ()=>{ try{ const id = await fySub(); if(!id) return null;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id.kind + id.sub)));
    return Array.from(h.slice(0, 3)).map(x=>x.toString(16).padStart(2, '0')).join('').toUpperCase(); }catch(e){ return null; } };
  async function syncFayd(force){
    if(!pushOn || (!fyKm() && !fyFollow().length && !lsGet(LS_FYS))) return false;
    const id = await fySub(); if(!id) return false;
    const p = B.getPos && B.getPos(), r4 = v=>Math.round(v * 4) / 4;
    const loc = p && Number.isFinite(p.lat) ? {lat:r4(p.lat), lng:r4(p.lng)} : {};
    const body = {...id, km:fyKm(), follow:fyFollow(), ...loc};
    const sig = JSON.stringify([id.sub.slice(-32), body.km, body.follow, loc.lat, loc.lng]);
    if(!force && lsGet(LS_FYS) === sig) return true;
    try{
      const r = await fetch(FN + 'dalil-fayd?a=watch', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if(!r.ok) return false;
      lsSet(LS_FYS, sig); return true;
    }catch(e){ return false; }
  }
  function renderFaydSettings(){
    const row = $('faydAlertRow'), note = $('faydAlertNote'); if(!row) return;
    row.hidden = note.hidden = !pushOn;
    $('faydAlertKm').value = String(fyKm());
    note.textContent = fyKm() && !(B.getPos && B.getPos()) ? '⚠️ فعّل الموقع عشان نعرف الفياض اللي حولك.' :
      'يوصلك إشعار إذا اخضرّت فيضة في نطاقك — أقصى شي إشعارين بالأسبوع، وما يتكرر نفس الفيضة. نستخدم موقعك مقرّبًا لحدود 25 كم فقط.';
  }
  // ---------- «📍 حسب موقعي» (اختياري، مطفي افتراضيًا) ----------
  // موقعك مقرّب لـ0.05° (~5 كم) يُرسل كل ما تفتح التطبيق (أقصى شي كل 30 دقيقة)، والسيرفر يحذفه بعد 24 ساعة.
  // المرحلة الحالية تجريبية: السيرفر يحسب مين كان بيوصله «متجه نحوك» بدون إرسال، لين نتأكد من الدقة.
  const LS_NR = 'dalil_near', LS_NRS = 'dalil_near_synced';
  const nearOn = ()=>lsGet(LS_NR) === '1';
  async function nearRpc(body){
    const r = await fetch(SB + '/rest/v1/rpc/set_near_watch', {method:'POST', cache:'no-store',
      headers:{'Content-Type':'application/json', apikey:KEY, authorization:'Bearer ' + KEY}, body:JSON.stringify(body)});
    const j = await r.json().catch(()=>({}));
    return r.ok && j && j.ok ? j : Object.assign(new Error((j && j.error) || ('http ' + r.status)), {code:j && j.error});
  }
  async function syncNear(force){
    if(!pushOn || !nearOn()) return false;
    const id = await fySub(); if(!id) return false;
    const p = B.getPos && B.getPos(); if(!p || !Number.isFinite(p.lat)) return false;
    const r20 = v=>Math.round(v * 20) / 20, lat = r20(p.lat), lng = r20(p.lng);
    let last = null; try{ last = JSON.parse(lsGet(LS_NRS) || 'null'); }catch(e){}
    if(!force && last && last.lat === lat && last.lng === lng && last.sub === id.sub.slice(-24) && Date.now() - last.at < 30 * 60e3) return true;
    try{
      const j = await nearRpc({p_kind:id.kind, p_sub:id.sub, p_mode:1, p_lat:lat, p_lng:lng});
      if(j instanceof Error) return false;
      lsSet(LS_NRS, JSON.stringify({lat, lng, sub:id.sub.slice(-24), at:Date.now()})); return true;
    }catch(e){ return false; }
  }
  function renderNear(){
    const row = $('nearRow'), note = $('nearNote'); if(!row) return;
    row.hidden = note.hidden = !pushOn;
    $('nearSel').value = nearOn() ? '1' : '0';
    let last = null; try{ last = JSON.parse(lsGet(LS_NRS) || 'null'); }catch(e){}
    const ago = last && nearOn() ? Math.round((Date.now() - last.at) / 60e3) : null;
    note.textContent = nearOn() && !(B.getPos && B.getPos()) ? '⚠️ فعّل الموقع لدليل عشان نعرف وين أنت.' :
      'إذا عاصفة أو برد متجه نحوك وقريب منك، يوصلك تنبيه بالمسافة والوقت. موقعك تقريبي (حدود 5 كم)، يتحدث كل ما تفتح التطبيق، وينحذف بعد 24 ساعة، وما نشاركه مع أحد. ' +
      (lsGet('dalil_lab_setclean') === '1' ? '' : '🧪 تجريبي: نختبر الدقة الحين بدون إرسال، وتنبيه منطقتك يكمل مثل ما هو.') + (ago != null ? ' آخر تحديث لموقعك: ' + (ago < 1 ? 'الآن' : ago < 60 ? 'قبل ' + ago + ' د' : 'قبل ' + Math.round(ago / 60) + ' س') + '.' : '');
  }
  async function setNear(on){
    lsSet(LS_NR, on ? '1' : '0');
    if(on){ const ok = await syncNear(true); renderNear(); B.toast(ok ? '📍 تم — بنبّهك إذا شي متجه نحوك' : 'تعذّر الحفظ — تأكد من الاتصال وإن الموقع مفعّل'); return ok; }
    try{ localStorage.removeItem(LS_NRS); }catch(e){}
    renderNear();
    const id = await fySub();
    if(id) nearRpc({p_kind:id.kind, p_sub:id.sub, p_mode:0}).catch(()=>{});
    B.toast('أُوقف التنبيه حسب موقعك وانحذف موقعك من عندنا');
    return true;
  }
  async function setFaydKm(km){
    lsSet(LS_FY, String(km)); renderFaydSettings();
    const ok = await syncFayd(true);
    B.toast(!ok ? 'تعذّر حفظ تنبيه الفياض — تأكد من الاتصال' : km ? '🌱 بنبّهك إذا اخضرّت فيضة خلال ' + km + ' كم' : 'أُوقف تنبيه الفياض');
    return ok;
  }

  async function postSub(sub, region){
    const j = sub.toJSON();
    const r = await fetch(FN + 'dalil-public?a=subscribe', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({endpoint:j.endpoint, keys:j.keys, region})});
    if(!r.ok) throw new Error('subscribe ' + r.status);
    lsSet(LS_SENT_REG, region || '');
  }
  async function togglePush(){
    const btn = $('pushToggle'); btn.disabled = true;
    try{
      if(NATIVE){
        if(pushOn){ await nativeUnsubscribe(); B.toast('أُوقفت التنبيهات'); }
        else{
          lsSet('dalil_apns_asked', '1'); btn.textContent = '⏳ جاري التفعيل…';
          if(!(await nativePermission())) throw Object.assign(new Error('denied'), {denied:true});
          await ensureRegion(); noRegionHint();
          // بعد «سماح» نرجع على طول، والتسجيل يكمل في الخلفية
          nativeSubscribeBg(effRegion(), ok=>B.toast(ok ? 'تم تفعيل التنبيهات ✓' : 'التنبيهات بانتظار الشبكة — حاول لاحقًا'));
          $('pushStatus').textContent = 'جاري تسجيل جوالك للتنبيهات…';
          btn.disabled = false; return;
        }
      }else if(pushOn){
        const sub = await currentSub();
        if(sub){
          fetch(FN + 'dalil-public?a=unsubscribe', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({endpoint:sub.endpoint})}).catch(()=>{});
          await sub.unsubscribe();
        }
        try{ localStorage.removeItem('dalil_fayd_synced'); }catch(e){}
        B.toast('أُوقفت التنبيهات');
      }else{
        const perm = await Notification.requestPermission();
        if(perm !== 'granted'){ B.toast('لم يُسمح بالتنبيهات'); return; }
        await ensureRegion(); noRegionHint();
        const reg = await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64uToU8(VAPID)});
        await postSub(sub, effRegion());
        B.toast('تم تفعيل التنبيهات');
      }
    }catch(e){
      B.toast(e && e.denied ? 'التنبيهات مرفوضة. فعّلها من إعدادات الجوال ← دليل ← الإشعارات.' : 'تعذّر تغيير التنبيهات. تأكد من الاتصال وحاول مجددًا.');
    }finally{
      btn.disabled = false;
      await refreshPushState();   // أثناء التسجيل بالخلفية يعرض «جاري التفعيل»
    }
  }
  async function regionChanged(){
    lsSet(LS.pushRegion, $('pushRegion').value);
    if(regionPref() === AUTO) await B.myRegion().then(r=>{ if(r) lsSet(LS_AUTO_REG, r); }).catch(()=>{});
    const region = effRegion();
    if(NATIVE){ if(pushOn){ try{ await nativeSubscribe(region); B.toast('تم تحديث منطقة التنبيهات'); }catch(e){ B.toast('تعذّر تحديث المنطقة'); } } renderPushSettings(); return; }
    const sub = await currentSub();
    if(sub && pushOn){ try{ await postSub(sub, region); B.toast('تم تحديث منطقة التنبيهات'); }catch(e){ B.toast('تعذّر تحديث المنطقة'); } }
    renderPushSettings();
  }

  // ---------- الأحداث العامة ----------
  document.addEventListener('click', ev=>{
    const t = ev.target.closest('[data-ev-act],[data-ev-open],[data-ev-filter],[data-ev-kind]');
    if(!t) return;
    if(t.dataset.evOpen){ openViewer(t.dataset.evOpen); return; }
    if(t.dataset.evFilter){ st.filter = t.dataset.evFilter; render(); return; }
    if(t.dataset.evKind){
      document.querySelectorAll('#evKinds .chip').forEach(c=>c.classList.toggle('active', c === t));
      if(st.draft) setStatus('');
      updateSendBtn(); return;
    }
    const e = st.events.find(x=>x.id === t.dataset.id);
    switch(t.dataset.evAct){
      case 'compose': openComposer(); break;
      case 'reload': fetchEvents(true).then(render); render(); break;
      case 'close': closeViewer(); break;
      case 'go': if(e){ closeViewer(); B.navigateTo(eventPlace(e)); } break;
      case 'map': if(e){ closeViewer(); B.openOnMap(eventPlace(e)); } break;
      case 'report': report(t.dataset.id); break;
      case 'block': block(t.dataset.id); break;
      case 'unblock': unblockAll(); break;
      case 'push-settings': B.openSettings('pushBox'); break;
    }
  });
  $('evPhotoInput').addEventListener('change', e=>{ preparePhoto(e.target.files && e.target.files[0]); e.target.value = ''; });
  $('evPhotoPreview').addEventListener('click', ()=>$('evPhotoInput').click());
  $('evSend').addEventListener('click', send);
  $('evCancel').addEventListener('click', closeComposer);
  $('evTerms').addEventListener('change', updateSendBtn);
  $('evSheet').addEventListener('click', e=>{ if(e.target === $('evSheet')) closeComposer(); });
  $('evViewer').addEventListener('click', e=>{ if(e.target === $('evViewer') || e.target.classList.contains('ev-v-img')) closeViewer(); });
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && $('evViewer').classList.contains('show')) closeViewer(); });
  window.addEventListener('popstate', ()=>{ if($('evViewer').classList.contains('show')) closeViewer(true); });
  // سحب الصورة أو الفيديو لتحت = إغلاق (مثل تطبيق الصور)
  (()=>{
    const v = $('evViewer'); let y0 = 0, x0 = 0, dy = 0, on = false, box = null;
    v.addEventListener('touchstart', e=>{
      box = e.target.closest && e.target.closest('.ev-v-img'); if(!box || e.touches.length !== 1){ on = false; return; }
      on = true; dy = 0; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
    }, {passive:true});
    v.addEventListener('touchmove', e=>{
      if(!on || !box) return;
      const d = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
      if(dx > 40 && dx > d){ on = false; box.classList.remove('drag'); box.style.transform = ''; box.style.opacity = ''; return; }
      dy = Math.max(0, d); box.classList.add('drag');
      box.style.transform = 'translateY(' + dy + 'px)'; box.style.opacity = String(Math.max(.35, 1 - dy / 400));
    }, {passive:true});
    const end = ()=>{
      if(!box) return; box.classList.remove('drag');
      if(on && dy > 110){ closeViewer(); }
      else { box.style.transform = ''; box.style.opacity = ''; }
      on = false; dy = 0; box = null;
    };
    v.addEventListener('touchend', end, {passive:true}); v.addEventListener('touchcancel', end, {passive:true});
  })();
  $('pushToggle').addEventListener('click', togglePush);
  $('pushRegion').addEventListener('change', regionChanged);
  if($('toneSel')){
    $('toneSel').value = lsGet('dalil_tone') === '0' ? '0' : '1';
    $('toneSel').addEventListener('change', e=>{ lsSet('dalil_tone', e.target.value); if(e.target.value === '1'){ toneAt.event = 0; tone('event'); } });
  }
  if($('faydAlertKm')) $('faydAlertKm').addEventListener('change', e=>setFaydKm(+e.target.value));
  if($('nearSel')) $('nearSel').addEventListener('change', e=>setNear(e.target.value === '1'));

  let timer = 0;
  window.DalilEvents = {
    show(openId){
      if(openId) st.pendingOpen = openId;
      render();
      if(B.loadAds) B.loadAds().then(()=>{ if(paneVisible()) render(); });
      fetchEvents(false).then(()=>{
        render();
        if(st.pendingOpen){ const id = st.pendingOpen; st.pendingOpen = null; openViewer(id); }
      });
      clearInterval(timer);
      timer = setInterval(()=>{ if(paneVisible() && document.visibilityState === 'visible') fetchEvents(true).then(render); }, 120000);
    },
    hide(){ clearInterval(timer); },
    // «حارس دليل»: ربط جوال المالك برمز من لوحة الإدارة (رابط dalil://guard?code=…)
    async guardPair(code){
      if(!pushOn){ B.toast('فعّل التنبيهات أول من الإعدادات، بعدها افتح رابط الربط مرة ثانية'); B.openSettings('pushBox'); return false; }
      const id = await fySub(); if(!id){ B.toast('ما لقينا اشتراك التنبيهات في هذا الجوال'); return false; }
      try{
        const r = await fetch(FN + 'dalil-guard?a=pair', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code, ...id})});
        const j = await r.json().catch(()=>({}));
        B.toast(r.ok ? '🛡️ تم ربط جوالك بحارس دليل ✓' : j.error === 'bad_code' ? 'رمز الربط انتهى — سوّ رمز جديد من لوحة الإدارة' : 'تعذّر الربط — حاول مرة ثانية');
        return r.ok;
      }catch(e){ B.toast('تعذّر الربط — تأكد من الاتصال'); return false; }
    },
    // تنبيه الفياض (بطاقة «أكثر الفياض اخضرارًا»)
    fayd: {
      get on(){ return pushOn; }, get km(){ return fyKm(); }, follows(i){ return fyFollow().includes(i); },
      setKm: setFaydKm,
      async toggle(i){
        const f = fyFollow(), on = !f.includes(i);
        lsSet(LS_FYF, JSON.stringify(on ? [...f, i].slice(-50) : f.filter(x=>x !== i)));
        const ok = await syncFayd(true);
        if(!ok) B.toast('تعذّر الحفظ — تأكد من الاتصال');
        return on;
      },
      openSettings(){ B.openSettings('pushBox'); }
    },
    checkNew(){ return fetchEvents(false); },
    settings(){ refreshPushState(); },
    // يُستدعى بعد منح إذن الإشعارات من شاشة البداية.
    async subscribeNow(){
      await ensureRegion(); noRegionHint();
      if(NATIVE){ lsSet('dalil_apns_asked', '1'); await nativeSubscribe(effRegion()); await refreshPushState(); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64uToU8(VAPID)});
      await postSub(sub, effRegion());
      await refreshPushState();
    },
    // تطبيق الآيفون: يرجع بعد نافذة الإذن مباشرة (true/false)، والتسجيل يكمل في الخلفية
    async subscribeFast(onDone){
      if(!NATIVE){ await this.subscribeNow(); return true; }
      lsSet('dalil_apns_asked', '1');
      if(!(await nativePermission())) return false;
      // نرجع فورًا بعد «سماح» (الزر ينقفل)، وتحديد المنطقة + التسجيل يكملون في الخلفية — كانت تنتظر حتى ~10 ث
      (async()=>{ try{ await ensureRegion(); noRegionHint(); }catch(e){} nativeSubscribeBg(effRegion(), onDone); })();
      return true;
    }
  };
  refreshPushState().then(followRegion).then(()=>syncFayd());
  // التلقائي يتبع موقعك: عند الرجوع للتطبيق، وكل 10 دقائق، وبعد وصول أول موقع
  setTimeout(followRegion, 20000);
  // «كل المناطق» ما توصله تنبيهات المطر — كثير اختاروها من نسخ قديمة وهم يحسبون إنها توصلهم. نسأل مرة وحدة
  // وتلقائي بدون موقع: تذكير (مرة باليوم) إن التنبيهات تحتاج الموقع
  function regionNudge(){
    if(!pushOn || document.getElementById('regNudge')) return;
    const today = new Date().toISOString().slice(0, 10);
    let html = '';
    if(regionPref() === '' && !lsGet('dalil_allreg_nudge_v1')){
      lsSet('dalil_allreg_nudge_v1', '1');
      html = `<b>تنبيهات المطر ما توصلك</b><small>اختيارك «كل المناطق» توصله صور الأحداث بس. تبي تنبيهات المطر لمنطقتك؟ (تتغير لحالها إذا سافرت)</small>
        <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="cp-btn cp-btn-gold" data-rn="auto" style="flex:1">نعم، منطقتي تلقائيًا</button><button type="button" class="cp-btn cp-btn-white" data-rn="no" style="flex:0 0 auto">لا</button></div>`;
    }else if(regionPref() === AUTO && !autoRegion() && lsGet('dalil_noloc_nudge') !== today){
      lsSet('dalil_noloc_nudge', today);
      html = `<b>تنبيهات المطر تحتاج موقعك</b><small>ما قدرنا نحدد منطقتك، فما توصلك تنبيهات المطر. فعّل الموقع لدليل، أو اختر منطقتك من الإعدادات ← التنبيهات.</small>
        <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="cp-btn cp-btn-white" data-rn="no" style="flex:1">تمام</button></div>`;
    }
    if(!html) return;
    const el = document.createElement('div'); el.id = 'regNudge'; el.setAttribute('role', 'dialog');
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:80;background:var(--panel,#fff);border:1px solid var(--line,#e5dccd);border-radius:16px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.18);max-width:456px;margin:0 auto;display:block;line-height:1.5';
    el.innerHTML = html.replace('<small>', '<small style="display:block;margin-top:2px;color:var(--text-faint,#7a7166)">');
    el.addEventListener('click', async e=>{
      const b = e.target.closest('[data-rn]'); if(!b) return;
      el.remove();
      if(b.dataset.rn === 'auto'){ const s = $('pushRegion'); if(s){ s.value = AUTO; await regionChanged(); } }
    });
    document.body.appendChild(el);
  }
  setTimeout(regionNudge, 6000);
  setInterval(()=>{ if(document.visibilityState === 'visible'){ followRegion(); syncFayd(); syncNear(); } }, 10 * 60e3);
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState === 'visible'){ followRegion(); syncNear(); } });
  setTimeout(()=>syncNear(), 15000);   // بعد ما يوصل أول موقع
})();
