/* 1.14 (27 ديسمبر 2026): يشتغل بس بالنسخة الاحتياطية اللي داخل التطبيق (capacitor://localhost/app/).
   الصفحة العادية من النت ما تحمّله أبداً — ينضاف للنسخة الداخلية وقت بناء التطبيق.
   (1) وضع الطوارئ مفتوح: بدون نت ما نقدر نتأكد من الاشتراك ← ما نقفل شي (التطبيق يعامل نفسه مثل 1.12).
   (2) الأرضية المبسطة شغّالة.
   (3) أماكني والسيارة من خزنة الجوال، واللي ينحفظ هنا يرجع للنسخة العادية.
   (4) شريط صغير «نسخة بدون نت» + لما يرجع النت نرجع للنسخة العادية. */
(function(){
  if(location.protocol!=='capacitor:'&&!window.__DALIL_BAKTEST)return;
  window.__DALIL_BAK=1;
  var U='https://f10f100a-debug.github.io/dalil-app/';
  var REALV=(navigator.userAgent.match(/DalilApp\/([\d.]+)/)||[])[1]||'';
  try{var ua=navigator.userAgent.replace(/DalilApp\/[\d.]+/,'DalilApp/1.12');Object.defineProperty(Navigator.prototype,'userAgent',{get:function(){return ua},configurable:true})}catch(e){}
  try{localStorage.setItem('dalil_lab_basemap','1')}catch(e){}
  // 1.14: خرائط المناطق المحفوظة كملفات داخل التطبيق تنقرا بالنسخة الاحتياطية بعد
  try{localStorage.setItem('dalil_lab_mapfiles','1')}catch(e){}
  // 29 ديسمبر (أبو مالك): النهاري هو الأصل
  try{localStorage.setItem('dalil_lab_dayfirst','1')}catch(e){}
  // التطبيق أخذ إذن الموقع من قبل ← ما نعيد شاشة الترحيب بالنسخة الاحتياطية
  try{if(!localStorage.getItem('dalil_permissions_ready'))localStorage.setItem('dalil_permissions_ready','1');if(!localStorage.getItem('dalil_tour_done'))localStorage.setItem('dalil_tour_done','1')}catch(e){}
  if(window.parent!==window)return;
  var H=null;try{H=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.dalilkc}catch(e){}
  // 28 ديسمبر: أماكني والسيارة بالاتجاهين — اللي ينحفظ هنا يروح للخزنة (off = الجديد/المعدّل بدون نت) والنسخة العادية تضيفه أول ما تفتح.
  //   base = آخر شي اتفقنا عليه مع الخزنة. لو الخزنة ما ردّت ما نكتب عليها شي.
  var G=function(k){try{return localStorage.getItem(k)}catch(e){return null}},P=function(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}};
  var J=function(x,d){try{var r=JSON.parse(x);return r==null?d:r}catch(e){return d}},ARR=function(x){var a=J(x,[]);return Array.isArray(a)?a:[]};
  var blen=function(x){try{return new TextEncoder().encode(x).length}catch(e){return x.length*3}};
  function mrg(){var base=J(G('dalil_bak_base'),{p:{},c:''}),o=J(kc,{}),K=ARR(o.dalil_places),L=ARR(G('dalil_places')),off={},out=[],seen={},i,id,l,byL={};
    if(!base.p)base.p={};(Array.isArray(o.off)?o.off:[]).forEach(function(x){off[x]=1});
    for(i=0;i<L.length;i++)if(L[i]&&L[i].id!=null)byL[L[i].id]=L[i];
    for(id in byL)if(base.p[id]!==JSON.stringify(byL[id])&&(!hasK(K,id)||base.p[id]!==undefined))off[id]=1;
    for(i=0;i<K.length;i++){if(!K[i]||K[i].id==null)continue;id=K[i].id;seen[id]=1;l=byL[id];out.push(l&&off[id]?l:K[i])}
    for(i=0;i<L.length;i++){l=L[i];if(!l||l.id==null||seen[l.id])continue;if(off[l.id]||base.p[l.id]===undefined||o.part)out.push(l)}
    var lc=G('dalil_car')||'',kcAr=o.dalil_car||'',car=kcAr,co=!!o.offc;
    if(lc&&lc!==base.c&&(+(J(lc,{}).time)||0)>=(+(J(kcAr,{}).time)||0)){car=lc;if(lc!==kcAr)co=true}
    return{p:out,c:car,off:off,co:co}}
  function hasK(K,id){for(var i=0;i<K.length;i++)if(K[i]&&String(K[i].id)===String(id))return true;return false}
  // pend = كتابة تنتظر رد الخزنة: ما نعتبرها «متفق عليها» إلا بعد ok (لو التطبيق سكّر أو الخزنة فشلت نعيد)
  var kc=null,wrote='',pend=null;
  function push(){if(kc===null)return;if(pend){if(Date.now()-pend.t<8000)return;pend=null;wrote=''}try{var m=mrg(),ids=Object.keys(m.off).filter(function(x){return hasK(m.p,x)}),b={p:{},c:m.c};
    if(!ids.length&&!m.co)return;
    var o={dalil_places:JSON.stringify(m.p),off:ids};if(m.c)o.dalil_car=m.c;if(m.co)o.offc=1;var x=JSON.stringify(o);
    if(blen(x)>60000){o.dalil_places=JSON.stringify(m.p.filter(function(q){return m.off[q.id]}));o.part=1;x=JSON.stringify(o);if(blen(x)>60000)return}
    if(x===wrote)return;wrote=x;m.p.forEach(function(q){b.p[q.id]=JSON.stringify(q)});pend={x:x,b:b,t:Date.now()};
    H.postMessage({cmd:'set',k:'places_bak',v:x,rid:'bak2'})}catch(e){}}
  try{if(H){window.__dalilKc=function(r){
      if(r&&r.rid==='bak2'){if(!pend)return;if(r.ok){kc=pend.x;P('dalil_bak_base',JSON.stringify(pend.b))}else wrote='';pend=null;return}
      if(!r||r.rid!=='bak1'||kc!==null)return;try{
        // الخزنة فاضية أو ما انقرت ← part (مو «انحذف كل شي»)
        kc=r.ok&&r.v?r.v:'{"part":1}';var o0=J(kc,{}),b0=J(G('dalil_bak_base'),{});
        // السيارة انمسحت بالنسخة العادية وما تغيّرت هنا ← تنمسح هنا بعد
        if(!o0.part&&!o0.nc&&!o0.dalil_car&&b0.c&&G('dalil_car')===b0.c)localStorage.removeItem('dalil_car');
        var m=mrg(),b={p:{},c:m.c},np=JSON.stringify(m.p),ch=false;
        m.p.forEach(function(q){if(!m.off[q.id])b.p[q.id]=JSON.stringify(q)});if(m.co)b.c='';
        if(np!==(G('dalil_places')||'[]')){if(P('dalil_places',np))ch=true}
        if(m.c&&m.c!==G('dalil_car')){if(P('dalil_car',m.c))ch=true}
        P('dalil_bak_base',JSON.stringify(b));
        var again=false;try{again=sessionStorage.getItem('dalil_bak_s')==='1';sessionStorage.setItem('dalil_bak_s','1')}catch(e){again=true}
        if(ch&&!again){location.reload();return}
        if(!ch)try{sessionStorage.removeItem('dalil_bak_s')}catch(e){}
        push();setInterval(push,5000);document.addEventListener('visibilitychange',function(){if(document.hidden)push()})}catch(e){}};
    H.postMessage({cmd:'get',k:'places_bak',rid:'bak1'})}}catch(e){}
  // وهو يسجّل مسار ما ننقله لحاله للنسخة العادية (التسجيل يوقف) — يبقى الزر
  var rec=function(){var d=J(G('dalil_track_draft'),null);return!!(d&&d.points&&!d.stopped)};
  // الفحص على dalilbarr.com (مسموح بقائمة اتصالات الصفحة؛ رابط الصفحة نفسها ما ينسمح من النسخة الداخلية)
  var back=function(){try{push()}catch(e){}setTimeout(function(){try{location.replace(U)}catch(e){}},250)};
  var probe=function(cb){var done=false,t=setTimeout(function(){if(!done){done=true;cb(false)}},5000);
    try{fetch('https://dalilbarr.com/privacy?bak='+Date.now(),{cache:'no-store',mode:'no-cors'}).then(function(){if(!done){done=true;clearTimeout(t);cb(true)}},function(){if(!done){done=true;clearTimeout(t);cb(false)}})}catch(e){done=true;clearTimeout(t);cb(false)}};
  var bar=null,btn=null;
  function mk(){if(bar||!document.body)return;
    bar=document.createElement('div');bar.id='dalilBakBar';bar.dir='rtl';
    bar.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 8px);z-index:99990;width:max-content;max-width:calc(100% - 24px);display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;background:#1F1B16;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;opacity:.94';
    var t=document.createElement('span');t.textContent='🧭 نسخة دليل بدون نت';t.style.fontSize='13px';t.style.fontWeight='700';t.style.whiteSpace='nowrap';
    btn=document.createElement('button');btn.type='button';btn.textContent='النت رجع — افتح دليل';btn.hidden=true;
    btn.style.cssText='pointer-events:auto;border:0;border-radius:999px;padding:6px 10px;background:#C8964E;color:#fff;cursor:pointer;white-space:nowrap';
    btn.style.fontSize='13px';btn.style.fontWeight='700';btn.style.fontFamily='inherit';btn.onclick=back;
    bar.appendChild(t);bar.appendChild(btn);document.body.appendChild(bar);setTimeout(function(){if(bar&&btn.hidden)bar.style.display='none'},8000)}
  // لما يرجع النت: الزر لحاله (بدون النص) 15 ث وبعدها يختفي ويرجع كل 3 د — عشان ما يغطي أزرار الشاشة
  var shown=0;
  function check(auto){probe(function(ok){if(ok&&auto&&!rec())return back();if(!btn)return;if(!ok){if(!btn.hidden){btn.hidden=true;bar.style.display='none'}return}
    if(Date.now()-shown<180000)return;shown=Date.now();btn.hidden=false;bar.firstChild.style.display='none';bar.style.padding='4px';bar.style.display='flex';setTimeout(function(){bar.style.display='none'},15000)})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mk);else mk();
  setInterval(function(){check(false)},20000);
  window.addEventListener('online',function(){check(false)});
  // رجع للتطبيق بعد ما سكّره (والنت موجود) ← النسخة العادية، بدون ما نقطع عليه وهو يستخدمه
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check(true)});
  setTimeout(function(){check(false)},4000);
  // رقم الإصدار بالإعدادات: الحقيقي + «نسخة بدون نت» (بدل 1.12 اللي نستخدمه داخلياً)
  setInterval(function(){try{if(!REALV)return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while((n=w.nextNode())){if(/الإصدار 1\.12/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace(/الإصدار 1\.12( \(آيفون\))?/,'الإصدار '+REALV+' (نسخة بدون نت)')}}catch(e){}},1500);
})();
