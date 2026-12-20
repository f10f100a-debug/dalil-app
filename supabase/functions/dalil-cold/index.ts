// 20 ديسمبر (أبو مالك «نعم»): تنبيه «الليلة باردة» — مرة باليوم العصر (pg_cron).
// تجربة: يوصل بس للأجهزة اللي بصمتها في private_config.near_live (نفس قائمة تجربة «نبّهني حسب موقعي»)،
// والموقع من near_watch (الناس اللي فعّلوا «حسب موقعي» بأنفسهم، وينحذف بعد 24 ساعة). ما نحفظ أي موقع جديد.
// الحرارة من النموذج الأدق 9 كم (ecmwf_ifs) — العادي يطلّع ليل البر أدفى 2–3°.
// ?a=dry يرجع اللي كان بينرسل بدون إرسال.
import { createClient } from "npm:@supabase/supabase-js@2";
// 20 ديسمبر (أبو مالك «نعم»): ما ننبّه اللي داخل مدينة أو بلدة — towns.json من GeoNames (CC BY 4.0) بـtools/cold/towns.py
import TOWNS from "./towns.json" with { type: "json" };

const COLD = 3;   // الصغرى ≤ 3° = تنبيه
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const db = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
  .map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
const b64u = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };

async function apnsJwt(sb: ReturnType<typeof db>) {
  const { data } = await sb.from("private_config").select("key,value").in("key", ["apns_key_p8", "apns_key_id"]);
  const c = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  const pem = Deno.env.get("APNS_KEY_P8") || c.apns_key_p8, kid = Deno.env.get("APNS_KEY_ID") || c.apns_key_id, team = Deno.env.get("APNS_TEAM_ID") || "M3FNP2GR5Z";
  if (!pem || !kid) return null;
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (x) => x.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ alg: "ES256", kid }) + "." + enc({ iss: team, iat: Math.floor(Date.now() / 1000) });
  return head + "." + b64u(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head))));
}

// أبرد ساعة من 6 المغرب اليوم لين 9 الصبح بكرة (توقيت الرياض)
async function tonightMin(lat: number, lng: number) {
  const u = "https://api.open-meteo.com/v1/forecast?latitude=" + lat.toFixed(3) + "&longitude=" + lng.toFixed(3) +
    "&hourly=temperature_2m&models=ecmwf_ifs,best_match&timezone=Asia%2FRiyadh&forecast_days=2";
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return null;
  const j = await r.json(); const h = j.hourly || {}; const T = h.time || [];
  const A = h.temperature_2m_ecmwf_ifs || [], B = h.temperature_2m_best_match || [];
  const day = T.length ? String(T[0]).slice(0, 10) : "";
  let min = Infinity, at = "";
  for (let i = 0; i < T.length; i++) {
    const t = String(T[i]), hr = +t.slice(11, 13), today = t.slice(0, 10) === day;
    if (!((today && hr >= 18) || (!today && hr <= 9))) continue;
    const v = Number.isFinite(A[i]) ? A[i] : B[i];
    if (Number.isFinite(v) && v < min) { min = v; at = t; }
  }
  // 20 ديسمبر (مراجعة): المقارنة بالرقم الحقيقي (3.4° ما تنبّه)، والتقريب للنص بس
  return Number.isFinite(min) ? { min: Math.round(min), raw: min, at } : null;
}
// داخل تجمع سكني؟ (towns.json: [lat×100, lng×100, r_km]) (مسافة تقريبية بالكيلو ≤ نصف قطر المكان: مليونية 20، كبيرة 10، متوسطة 6، قرية/حي 3)
function inTown(lat: number, lng: number) {
  const k = Math.cos(lat * Math.PI / 180);
  for (const t of TOWNS as number[][]) {
    const dy = (lat - t[0] / 100) * 111, dx = (lng - t[1] / 100) * 111 * k;
    if (dx * dx + dy * dy <= t[2] * t[2]) return true;
  }
  return false;
}
const hourAr = (t: string) => { const h = +t.slice(11, 13); return h === 0 ? "12 بالليل" : h < 6 ? h + " الفجر" : h < 12 ? h + " الصبح" : h === 12 ? "12 الظهر" : (h - 12) + " بالليل"; };

Deno.serve(async (req) => {
  const sb = db();
  const { data: keyRow } = await sb.from("private_config").select("value").eq("key", "cron_key").maybeSingle();
  if (!keyRow?.value || req.headers.get("x-cron-key") !== keyRow.value) return json({ error: "forbidden" }, 403);
  const dry = new URL(req.url).searchParams.get("a") === "dry";
  // ?a=test: إشعار تجربة لأجهزة التجربة بس، بدون شرط البرودة وبدون سجل
  const test = new URL(req.url).searchParams.get("a") === "test";
  const { data: liveRow } = await sb.from("private_config").select("value").eq("key", "near_live").maybeSingle();
  const live = new Set(String(liveRow?.value || "").split(",").map((x) => x.trim()).filter(Boolean));
  const { data: rows } = await sb.from("near_watch").select("kind,sub,lat,lng,updated_at").eq("kind", "ios").gte("updated_at", new Date(Date.now() - 24 * 3600e3).toISOString());
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  // 20 ديسمبر (أبو مالك «تمام»): التعميم بمفتاح private_config.cold_all = '1' (يرجع لأجهزة التجربة بس لو انشال)
  // ?a=dry&all=1 يحسب للكل بدون إرسال (للفحص قبل التشغيل)
  const { data: allRow } = await sb.from("private_config").select("value").eq("key", "cold_all").maybeSingle();
  const all = !test && (allRow?.value === "1" || (dry && new URL(req.url).searchParams.get("all") === "1"));
  const out: { who: string; min?: number; at?: string; town: boolean }[] = []; let jwt: string | null = null, sent = 0;
  // 1) مين ننبّه: أجهزة التجربة (أو الكل)، وبرّا المدن — قبل أي طلب طقس
  // deno-lint-ignore no-explicit-any
  const todo: { w: any; who: string; key: string }[] = [];
  for (const w of rows || []) {
    const who = await hash(w.kind + w.sub);
    if (!all && !live.has(who)) continue;
    const town = inTown(+w.lat, +w.lng);
    if (town && !test) { out.push({ who: who.slice(0, 6), town }); continue; }
    todo.push({ w, who, key: (+w.lat).toFixed(1) + "," + (+w.lng).toFixed(1) });
  }
  // 2) الطقس مرة وحدة لكل مربع ~10 كم، 6 طلبات بنفس الوقت
  const keys = [...new Set(todo.map((t) => t.key))], F = new Map<string, Awaited<ReturnType<typeof tonightMin>>>();
  for (let i = 0; i < keys.length; i += 6) {
    await Promise.all(keys.slice(i, i + 6).map(async (k) => { const [la, lo] = k.split(",").map(Number); F.set(k, await tonightMin(la, lo).catch(() => null)); }));
  }
  // 3) الإرسال
  for (const { w, who, key } of todo) {
    const f = F.get(key) || null;
    out.push({ who: who.slice(0, 6), min: f?.min, at: f?.at, town: false });
    if (!f || (!test && f.raw > COLD) || dry) continue;
    jwt = jwt || await apnsJwt(sb); if (!jwt) break;
    if (!test) {
      const { error: dup } = await sb.from("cold_log").insert({ day, who });
      if (dup) continue;   // انرسل له اليوم
    }
    const alert = { title: (test ? "تجربة — " : "") + "🥶 الليلة باردة عندك", body: "الصغرى " + f.min + "° قرابة " + hourAr(f.at) + ". لو انت بالبر جهّز الدفا، ولا تنام والدفاية أو الفحم شغّال بمكان مقفل (اختناق)." };
    const res = await fetch("https://api.push.apple.com/3/device/" + w.sub, { method: "POST",
      body: JSON.stringify({ aps: { alert, sound: "default", "thread-id": "cold" }, url: "./?screen=weather" }),
      headers: { authorization: "bearer " + jwt, "apns-topic": "com.alluhaybi.dalil", "apns-push-type": "alert", "apns-priority": "10",
        "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 3600), "content-type": "application/json" } });
    if (res.ok) sent++;
    // ما وصل ← نشيل السجل عشان تشغيل ثاني نفس اليوم يقدر يرسله
    else if (!test) await sb.from("cold_log").delete().eq("day", day).eq("who", who);
    await res.body?.cancel().catch(() => {});
  }
  if (!dry && Math.random() < 0.1) await sb.from("cold_log").delete().lt("day", new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10));
  const would = out.filter((o) => !o.town && o.min != null && o.min <= COLD).length;
  return json({ ok: true, dry, all, live: live.size, checked: out.length, inTown: out.filter((o) => o.town).length, cells: keys.length, would, sent, out: out.length > 20 ? out.filter((o) => !o.town).slice(0, 20) : out });
});
