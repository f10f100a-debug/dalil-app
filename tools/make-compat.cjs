// يكتب نفس الكود بصيغة يفهمها متصفح أندرويد القديم — كل تبديل لازم يطابق مرة وحدة بالضبط
const fs=require('fs');
function apply(file,out,R){let s=fs.readFileSync(file,'utf8');
  for(const [a,b,want] of R){const n=s.split(a).length-1; if(n!==(want||1)){console.error('✗',file,n,'مرة:',a.slice(0,80));process.exit(1)} s=s.split(a).join(b)}
  fs.writeFileSync(out,s);console.log('✓',out,R.length,'تبديل')}
const I=[
["state.pos?.accuracy!=null?","(state.pos&&state.pos.accuracy)!=null?"],
["const coordsEl = pm.getElementsByTagName('Point')[0]?.getElementsByTagName('coordinates')[0];","const ptEl = pm.getElementsByTagName('Point')[0], coordsEl = ptEl ? ptEl.getElementsByTagName('coordinates')[0] : undefined;"],
["[...pm.parentElement.children].find(el=>el.localName === 'name')?.textContent : '';","([...pm.parentElement.children].find(el=>el.localName === 'name') || {}).textContent : '';"],
["const nm = [...pm.children].find(el=>el.localName === 'name')?.textContent?.trim() || base;","const nm = (([...pm.children].find(el=>el.localName === 'name') || {}).textContent || '').trim() || base;"],
["const nameOf = el=>[...el.children].find(c=>c.localName === 'name')?.textContent?.trim();","const nameOf = el=>{ const n = [...el.children].find(c=>c.localName === 'name'); return n ? n.textContent.trim() : undefined; };"],
["[...zip.entries()].find(([k])=>k.split('/').pop() === h.split('/').pop())?.[1];","([...zip.entries()].find(([k])=>k.split('/').pop() === h.split('/').pop()) || [])[1];"],
["function escapeHtml(s){ return String(s ?? '')","function escapeHtml(s){ return String(s == null ? '' : s)"],
["Number(daily.precipitation_probability_max?.[0])||0):","Number((daily.precipitation_probability_max || [])[0])||0):"],
["Number(hourly.precipitation_probability?.[h0+k])||0));","Number((hourly.precipitation_probability || [])[h0+k])||0));"],
["const max=Number(daily.temperature_2m_max?.[0]), min=Number(daily.temperature_2m_min?.[0]);","const max=Number((daily.temperature_2m_max || [])[0]), min=Number((daily.temperature_2m_min || [])[0]);"],
["const max = Number(daily.temperature_2m_max?.[0]), min = Number(daily.temperature_2m_min?.[0]);","const max = Number((daily.temperature_2m_max || [])[0]), min = Number((daily.temperature_2m_min || [])[0]);"],
["const rain = Number(daily.precipitation_probability_max?.[0]), hum","const rain = Number((daily.precipitation_probability_max || [])[0]), hum"],
["const g = Number(hourly.wind_gusts_10m?.[i]), w = Number(hourly.wind_speed_10m?.[i]), t = Number(hourly.temperature_2m?.[i]);","const g = Number((hourly.wind_gusts_10m || [])[i]), w = Number((hourly.wind_speed_10m || [])[i]), t = Number((hourly.temperature_2m || [])[i]);"],
["const r = Number(hourly.precipitation_probability?.[i]);","const r = Number((hourly.precipitation_probability || [])[i]);"],
["WEATHER_ICON_BY_CODE(Number(hourly.weather_code?.[i]))","WEATHER_ICON_BY_CODE(Number((hourly.weather_code || [])[i]))"],
["const dm = Number(daily.temperature_2m_max?.[i]), dn = Number(daily.temperature_2m_min?.[i]);","const dm = Number((daily.temperature_2m_max || [])[i]), dn = Number((daily.temperature_2m_min || [])[i]);"],
["const dg = Number(daily.wind_gusts_10m_max?.[i]), dr = Number(daily.precipitation_probability_max?.[i]);","const dg = Number((daily.wind_gusts_10m_max || [])[i]), dr = Number((daily.precipitation_probability_max || [])[i]);"],
["WEATHER_ICON_BY_CODE(Number(daily.weather_code?.[i]))","WEATHER_ICON_BY_CODE(Number((daily.weather_code || [])[i]))"],
["const file=e.target.files?.[0];","const file=(e.target.files||[])[0];",2],
["const elapsed = last?.t ?","const elapsed = last && last.t ?"],
["return String(value ?? '')","return String(value == null ? '' : value)"],
["const firstTime=points.find(p=>p.t)?.t, lastTime=[...points].reverse().find(p=>p.t)?.t;","const firstTime=(points.find(p=>p.t)||{}).t, lastTime=([...points].reverse().find(p=>p.t)||{}).t;"],
["name:(nameNode?.textContent||","name:((nameNode&&nameNode.textContent)||"],
["if(err?.name==='AbortError') return;","if(err&&err.name==='AbortError') return;"],
["if(backup?.app!=='Dalil'||","if(!backup||backup.app!=='Dalil'||"],
[".filter(k=>k?.startsWith('dalil_'))",".filter(k=>k&&k.startsWith('dalil_'))"],
["(a.km ?? 1e9) - (b.km ?? 1e9))","(a.km != null ? a.km : 1e9) - (b.km != null ? b.km : 1e9))"],
["(a.km ?? 0) - (b.km ?? 0));","(a.km != null ? a.km : 0) - (b.km != null ? b.km : 0));"],
["sel.value = get(key) ?? base;","const selV = get(key); sel.value = selV != null ? selV : base;"],
["(n || open.firstElementChild)?.scrollIntoView({block:'nearest', inline:'center', behavior:'smooth'});","const sv = n || open.firstElementChild; if(sv) sv.scrollIntoView({block:'nearest', inline:'center', behavior:'smooth'});"],
["/احتمال المطر/.test(x.querySelector('.wx-tile-h')?.textContent || '')","/احتمال المطر/.test((x.querySelector('.wx-tile-h') || {}).textContent || '')"],
];
// الملفات اللي تنفتح من الصفحة تتبدل بنسخها (للتجربة فقط)
const T=process.argv[2]==='test';
if(T) I.push(["sc.src = 'room.js?v=37';","sc.src = 'room-compat.js?v=37';"]);
apply('index.html',T?'index-compat.html':'index.html',I);
apply('room.js',T?'room-compat.js':'room.js',[["(distTo(x.member_id) ?? 1e12) - (distTo(y.member_id) ?? 1e12)","(distOr(x.member_id)) - (distOr(y.member_id))"],
 ["    list.sort((x, y)=>(x.member_id === me()","    const distOr = id=>{ const d = distTo(id); return d != null ? d : 1e12; };\n    list.sort((x, y)=>(x.member_id === me()"]]);
