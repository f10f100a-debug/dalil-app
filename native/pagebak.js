/* 1.14 (27 ديسمبر 2026): يشتغل بس بالنسخة الاحتياطية اللي داخل التطبيق (capacitor://localhost/app/).
   الصفحة العادية من النت ما تحمّله أبداً — ينضاف للنسخة الداخلية وقت بناء التطبيق.
   (1) وضع الطوارئ مفتوح: بدون نت ما نقدر نتأكد من الاشتراك ← ما نقفل شي (التطبيق يعامل نفسه مثل 1.12).
   (2) الأرضية المبسطة شغّالة.
   (3) أماكني ترجع من خزنة الجوال (أول مرة بس).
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
  // التطبيق أخذ إذن الموقع من قبل ← ما نعيد شاشة الترحيب بالنسخة الاحتياطية
  try{if(!localStorage.getItem('dalil_permissions_ready'))localStorage.setItem('dalil_permissions_ready','1');if(!localStorage.getItem('dalil_tour_done'))localStorage.setItem('dalil_tour_done','1')}catch(e){}
  if(window.parent!==window)return;
  var H=null;try{H=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.dalilkc}catch(e){}
  try{if(H&&!localStorage.getItem('dalil_bak_r')){localStorage.setItem('dalil_bak_r','1');
    window.__dalilKc=function(r){if(!r||r.rid!=='bak1')return;var n=0;
      if(r.ok&&r.v){try{var o=JSON.parse(r.v);for(var k in o){if(/^dalil_(places|car)$/.test(k)&&typeof o[k]==='string'&&!localStorage.getItem(k)){localStorage.setItem(k,o[k]);n++}}}catch(e){}}
      if(n)location.reload()};
    H.postMessage({cmd:'get',k:'places_bak',rid:'bak1'})}}catch(e){}
  // الفحص على dalilbarr.com (مسموح بقائمة اتصالات الصفحة؛ رابط الصفحة نفسها ما ينسمح من النسخة الداخلية)
  var back=function(){try{location.replace(U)}catch(e){}};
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
  function check(auto){probe(function(ok){if(ok&&auto)return back();if(btn){btn.hidden=!ok;if(ok)bar.style.display='flex'}})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mk);else mk();
  setInterval(function(){check(false)},20000);
  window.addEventListener('online',function(){check(false)});
  // رجع للتطبيق بعد ما سكّره (والنت موجود) ← النسخة العادية، بدون ما نقطع عليه وهو يستخدمه
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check(true)});
  setTimeout(function(){check(false)},4000);
  // رقم الإصدار بالإعدادات: الحقيقي + «نسخة بدون نت» (بدل 1.12 اللي نستخدمه داخلياً)
  setInterval(function(){try{if(!REALV)return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while((n=w.nextNode())){if(/الإصدار 1\.12/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace(/الإصدار 1\.12( \(آيفون\))?/,'الإصدار '+REALV+' (نسخة بدون نت)')}}catch(e){}},1500);
})();
