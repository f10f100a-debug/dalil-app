// تنبيه المطوّر (جوال أبو مالك فقط، private_config.dev_token): كل ساعة (pg_cron) نشيك:
//  1) ملفات الفحص المنشورة على الموقع (فياض محجوزة/تغيّر جماعي، مسح الفياض الجديدة، فحص الشاشات، فحص البيانات، فحص غرفة الرحلة)
//  2) أخطاء جوالات المستخدمين الحقيقية (client_error_digest): خطأ جديد ما ظهر الأسبوع اللي قبل، أو خطأ منتشر (5 أجهزة فأكثر باليوم)
//  3) صحة غرفة الرحلة (room_health): ملخص يومي 9 الصبح، وتنبيه لو الصوت نزل عن 80٪
// كل مشكلة جديدة = إشعار واحد. داخلي فقط بمفتاح cron.
import { createClient } from "npm:@supabase/supabase-js@2";
const b64u = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const SITE = "https://f10f100a-debug.github.io/dalil-app/";
const CHECKS = [
  { file: "data/fayd-qa.md", title: "⚠️ الفياض تحتاج مراجعة" },
  { file: "data/fayd-new-qa.md", title: "⚠️ مسح الفياض الجديدة محجوز" },
  { file: "data/ui-qa.md", title: "⚠️ الفحص الآلي للشاشات لقى خطأ" },
  { file: "data/data-qa.md", title: "⚠️ فحص البيانات اليومي لقى شي غريب" },
  { file: "data/room-qa.md", title: "⚠️ فحص غرفة الرحلة فشل" },
  { file: "data/spring-gate.md", title: "🌱 مسح الربيع الأسبوعي جاهز للمراجعة" },   // 16 ديسمبر: بوابة الربيع الآلية (spring-gate.yml)
];
Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: cfg } = await sb.from("private_config").select("key,value").in("key", ["cron_key", "apns_key_p8", "apns_key_id", "dev_token", "dev_alert_seen", "renewals", "renew_seen"]);
  const c = Object.fromEntries((cfg || []).map((r) => [r.key, r.value]));
  if (!c.cron_key || req.headers.get("x-cron-key") !== c.cron_key) return new Response("forbidden", { status: 403 });
  if (!c.dev_token) return new Response(JSON.stringify({ ok: false, why: "no dev_token" }));
  const seen = new Set(String(c.dev_alert_seen || "").split("\n").filter(Boolean));
  let jwt = "";
  async function push(title: string, body: string) {
    if (!jwt) {
      const pem = Deno.env.get("APNS_KEY_P8") || c.apns_key_p8, kid = Deno.env.get("APNS_KEY_ID") || c.apns_key_id, team = Deno.env.get("APNS_TEAM_ID") || "M3FNP2GR5Z";
      const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (x) => x.charCodeAt(0));
      const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
      const head = enc({ alg: "ES256", kid }) + "." + enc({ iss: team, iat: Math.floor(Date.now() / 1000) });
      jwt = head + "." + b64u(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head))));
    }
    const res = await fetch("https://api.push.apple.com/3/device/" + c.dev_token, { method: "POST",
      body: JSON.stringify({ aps: { alert: { title, body }, sound: "default", "thread-id": "dev" }, url: "./" }),
      headers: { authorization: "bearer " + jwt, "apns-topic": "com.alluhaybi.dalil", "apns-push-type": "alert", "apns-priority": "10", "content-type": "application/json" } });
    await res.body?.cancel().catch(() => {});
    return res;
  }
  const out: unknown[] = [];
  let changed = false;
  for (const ck of CHECKS) {
    const r = await fetch(SITE + ck.file + "?t=" + Date.now()).catch(() => null);
    if (!r || !r.ok) { out.push({ file: ck.file, held: false }); await r?.body?.cancel().catch(() => {}); continue; }
    const text = (await r.text()).trim(); const first = text.split("\n")[0].slice(0, 170);
    if (!text || seen.has(first)) { out.push({ file: ck.file, held: true, sent: false }); continue; }
    const res = await push(ck.title, first + " — راجعه مع Claude");
    out.push({ file: ck.file, held: true, sent: res.status });
    if (res.ok) { seen.add(first); changed = true; }
  }
  // أخطاء جوالات المستخدمين
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  const { data: errs } = await sb.rpc("client_error_digest", { p_hours: 24 });
  // 16 نوفمبر (بطلب أبو مالك): «الخريطة ما أخذت كرت الرسم» يُتجاهل إذا كان المحاولة الأولى أو الثانية (الخريطة تعيد لحالها وتشتغل)
  //   — ينبّه بس إذا فشلت المحاولة الثالثة (try2) يعني المستخدم ما شاف خريطة فعلًا
  const recovered = (e: any) => { const s = String(e.sample || ""); return /dalil:nogl/.test(s) && /api:1/.test(s) && !/try[2-9]/.test(s); };   // api:0 = الرسم مقفل بالجوال (وضع القفل) — هذا ينبّه لأن المستخدم ما شاف خريطة
  // 2 ديسمبر (أبو مالك: «رقم ١»): api:0 = «نمط المنع» مقفل فيه الرسم كليًا — حالة معروفة والمستخدم يشوف بطاقة الخطوات،
  //   فما ننبّه عليها (كانت 20+ جهاز باليوم بعد زيادة المستخدمين). نعدّها بس في الملخص اليومي «نمط المنع: N جهاز»
  const lockdown = (e: any) => { const s = String(e.sample || ""); return (/dalil:nogl/.test(s) && /api:0/.test(s)) || /^map:nostart w2:0 w1:0 /.test(s); };
  const nLock = Math.max(0, ...(errs || []).filter(lockdown).map((e: any) => Number(e.users || 0)));
  const errsReal = (errs || []).filter((e: any) => !lockdown(e));
  // 4 ديسمبر (أبو مالك: «نفذه»): التنبيه بالنسبة بدل العدد — المستخدمين صاروا من 200 إلى 6000 باليوم وحد «5 أجهزة» صار يرن على كل شي.
  //   خطأ جديد: فورًا (غالبًا من تحديث) · خطأ معروف: 1٪ من أجهزة اليوم · قطع الاتصال (نت ضعيف): 5٪ (لو أكثر = غالبًا خادم طايح)
  const day0 = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), dayB = new Date(Date.now() + 3 * 3600e3 - 86400e3).toISOString().slice(0, 10);
  const cnt = async (d: string) => { const { count } = await sb.from("ping_seen").select("ip_hash", { count: "exact", head: true }).eq("day", d); return Number(count || 0); };
  const active = Math.max(await cnt(day0).catch(() => 0), await cnt(dayB).catch(() => 0));   // اليوم ناقص الصبح → نأخذ الأكبر مع أمس
  const aborted = (e: any) => /operation was aborted|AbortError|The user aborted/i.test(String(e.sample || ""));
  const need = (pct: number) => Math.max(5, Math.ceil(active * pct));
  const nAbort = (errsReal.filter(aborted).reduce((a: number, e: any) => Math.max(a, Number(e.users || 0)), 0));
  // 21 ديسمبر (أبو مالك: «نريد أخطاء 0»): محرك الخريطة يتحمّل ببطء (نت ضعيف) — الصفحة أصلًا تعيد لحالها 5 مرات مع رسالة.
  //   «ml:0» قبل ما تخلص الصفحة، و noml try0–3، وخطأ playTimer اللي يجي بعدها = نت ضعيف مو خطأ كود ← ينبّه بس لو منتشر (1٪)، والمحاولة الأخيرة try4 تنبّه عادي
  const slowNet = (e: any) => { const s = String(e.sample || ""); return /^map:nostart w2:1 w1:1 ml:0 /.test(s) || /dalil:noml try[0-3]\b/.test(s) || /Cannot access 'playTimer' before initialization/.test(s); };
  const pick = errsReal.filter((e: any) => !recovered(e) && (aborted(e) ? Number(e.users) >= need(0.05) : slowNet(e) ? Number(e.users) >= need(0.01) : (e.is_new || Number(e.users) >= need(0.01))));
  const fresh = pick.filter((e: any) => !seen.has((e.is_new ? "new:" : "wide:" + day + ":") + String(e.sig).slice(0, 120)));
  if (fresh.length) {
    const e: any = fresh[0];
    const body = (e.is_new ? "خطأ جديد" : aborted(e) ? "قطع اتصال كثير (خادم؟)" : "خطأ منتشر") + " عند " + e.users + (Number(e.users) === 1 ? " جهاز" : " أجهزة") + (active ? " (" + (Math.round(Number(e.users) / active * 1000) / 10) + "٪)" : "") + ": " + String(e.sample).slice(0, 110)
      + (fresh.length > 1 ? " (+" + (fresh.length - 1) + " غيره)" : "") + " — راجعه مع Claude";
    const res = await push("🐞 أخطاء عند المستخدمين", body);
    out.push({ errors: fresh.length, sent: res.status });
    if (res.ok) { for (const x of fresh as any[]) seen.add((x.is_new ? "new:" : "wide:" + day + ":") + String(x.sig).slice(0, 120)); changed = true; }
  }
  // 15 نوفمبر: صحة غرفة الرحلة — ملخص يومي الساعة 9 الصبح (بتوقيت الرياض)، وتنبيه إذا نزل الصوت عن 80٪ (بعينة كافية)
  const { data: h } = await sb.rpc("room_health", { p_hours: 24 });
  if (h) {
    const hr = new Date(Date.now() + 3 * 3600e3).getUTCHours(), samples = (h.play_ok || 0) + (h.play_fail || 0) + (h.tx_fail || 0);
    const line = "الصوت: " + (h.voice_ok_pct ?? "—") + "٪ وصل · " + (h.voice_smooth_pct ?? "—") + "٪ بدون تأخير (" + samples + " رسالة)"
      + (h.tx_fail ? " · فشل إرسال " + h.tx_fail : "") + " — المواقع: " + (h.pos_fresh_pct != null ? h.pos_fresh_pct + "٪ حديثة" : "ما فيه قياس بعد");
    const dayKey = "health:" + day, lowKey = "healthlow:" + day;
    if (hr >= 9 && !seen.has(dayKey)) {
      // 17 نوفمبر (الإجازة): ملخص يومي كامل حتى لو ما فيه رسايل — الأخطاء وأعلى ضغط على الغرف
      const { data: pk } = await sb.from("room_load").select("n,rooms").gte("at", new Date(Date.now() - 86400e3).toISOString()).order("n", { ascending: false }).limit(1);
      const real = errsReal.filter((e: any) => !aborted(e) && !recovered(e)), nErr = real.reduce((a: number, e: any) => a + Number(e.users || 0), 0);
      const pctTxt = active ? (Math.round(Math.min(nErr, active) / active * 1000) / 10) + "٪ من " + active + " جهاز" : nErr + " جهاز";
      const sum = (samples > 0 ? line : "ما فيه رسايل صوتية") + " · أعلى ضغط: " + (pk?.[0] ? pk[0].n + " متصل في " + pk[0].rooms + " غرفة" : "—") + " (الحد ~200) · أخطاء: " + pctTxt + " (" + real.length + " نوع)"
        + (nAbort ? " · قطع اتصال (نت ضعيف): " + nAbort + " جهاز" : "") + (nLock ? " · نمط المنع (خريطة مقفلة): " + nLock + " جهاز" : "");
      // 17 نوفمبر: حالة الفياض (تاريخ آخر صورة، كم فيضة خضرا) وبلاغات «ربيع عندك؟» آخر 24 ساعة
      let fy = "";
      try {
        const fj = await (await fetch(SITE + "data/fayd.json?t=" + Date.now())).json();
        const g = (fj.rows || []).filter((r: any) => r[2] > 0).length, asof = String(fj.asof || "");
        const old = asof && (Date.now() - Date.parse(asof + "T12:00:00Z")) > 3 * 86400e3;
        const { count: rep } = await sb.from("spring_reports").select("id", { count: "exact", head: true }).gte("at", new Date(Date.now() - 86400e3).toISOString());
        fy = " · الفياض: صورة " + asof.slice(5) + (old ? " ⚠️ قديمة" : "") + "، " + g + " خضرا، بلاغات " + (rep ?? 0);
      } catch { fy = " · الفياض: تعذّر الفحص ⚠️"; }
      const res = await push("📋 ملخص دليل اليومي", sum + fy);
      out.push({ health: h, sent: res.status }); if (res.ok) { seen.add(dayKey); changed = true; }
    }
    if (samples >= 30 && h.voice_ok_pct != null && h.voice_ok_pct < 80 && !seen.has(lowKey)) {
      const res = await push("⚠️ الصوت بغرفة الرحلة نزل", line + " — راجعه مع Claude");
      out.push({ healthLow: true, sent: res.status }); if (res.ok) { seen.add(lowKey); changed = true; }
    }
  }
  // 17 نوفمبر: ضغط الغرف (الخطة المجانية: ~200 اتصال بنفس الوقت) — تنبيه عند 120 ثم 170، مرة لكل حد باليوم
  const { data: ld } = await sb.from("room_load").select("n,rooms,at").gte("at", new Date(Date.now() - 3600e3).toISOString()).order("n", { ascending: false }).limit(1);
  if (ld?.[0]) {
    const n = ld[0].n, lvl = n >= 170 ? 170 : n >= 120 ? 120 : 0, k = "load" + lvl + ":" + day;
    if (lvl && !seen.has(k)) {
      const res = await push(lvl >= 170 ? "🚨 الغرف قربت من الحد" : "⚠️ ضغط على غرفة الرحلة", n + " متصل الحين في " + ld[0].rooms + " غرفة (الحد ~200 بالخطة المجانية)" + (lvl >= 170 ? " — فكّر بـ Supabase Pro الحين" : " — راقب، وكلّم Claude"));
      out.push({ load: n, sent: res.status }); if (res.ok) { seen.add(k); changed = true; }
    }
  }
  // 4 ديسمبر (أبو مالك: «جدولة تذكير لجميع الاشتراكات حتى لا تنتهي»): تذكير قبل 30 ثم 7 ثم يوم من انتهاء كل اشتراك.
  //   القائمة تتعدّل من private_config.renewals (JSON) بدون نشر؛ هذي الافتراضية. المرسول ينحفظ بـ renew_seen (منفصل حتى ما ينمسح)
  const RENEW_DEF = [
    { k: "domain", name: "نطاق dalilbarr.com (Cloudflare)", date: "2027-10-22", url: "dash.cloudflare.com", note: "تأكد إن التجديد التلقائي شغّال والبطاقة صالحة" },
    { k: "apple", name: "حساب مطوّر أبل (99$ سنويًا)", date: "2027-10-01", url: "developer.apple.com/account", note: "التاريخ تقديري — شوف Membership details وعدّله" },
  ];
  let RENEW = RENEW_DEF; try { const j = JSON.parse(c.renewals || "null"); if (Array.isArray(j) && j.length) RENEW = j; } catch { /* الافتراضية */ }
  const rseen = new Set(String(c.renew_seen || "").split("\n").filter(Boolean)); let rchanged = false;
  const hrR = new Date(Date.now() + 3 * 3600e3).getUTCHours();
  if (hrR >= 9) {
    for (const r of RENEW) {
      const dl = Math.ceil((Date.parse(r.date + "T09:00:00+03:00") - Date.now()) / 86400e3), th = dl <= 1 ? 1 : dl <= 7 ? 7 : dl <= 30 ? 30 : 0;
      const k = r.k + ":" + r.date + ":" + th;
      if (!th || rseen.has(k)) continue;
      const res = await push(dl <= 1 ? "🚨 اشتراك ينتهي " + (dl <= 0 ? "اليوم" : "بكرة") : "⏰ تذكير تجديد اشتراك",
        r.name + " ينتهي " + r.date + " (باقي " + Math.max(dl, 0) + " يوم) — " + (r.note || "") + " · " + (r.url || ""));
      out.push({ renew: r.k, dl, sent: res.status });
      if (res.ok) { [30, 7, 1].filter((t) => t >= th).forEach((t) => rseen.add(r.k + ":" + r.date + ":" + t)); rchanged = true; }
    }
    // Supabase خطة Pro تنخصم كل شهر من البطاقة — تذكير يوم 20 من كل شهر
    const ym = day.slice(0, 7);
    if (Number(day.slice(8, 10)) >= 20 && !rseen.has("sb:" + ym)) {
      const res = await push("💳 خصم Supabase الشهري قريب", "خطة Pro (~25$) تنخصم من البطاقة كل شهر — لو البطاقة منتهية أو ما فيها رصيد يتوقف سيرفر دليل كله. تأكد منها · supabase.com/dashboard/org/_/billing");
      out.push({ renew: "supabase", sent: res.status }); if (res.ok) { rseen.add("sb:" + ym); rchanged = true; }
    }
    // رصيد Anthropic (مستشار الطلعة و«اسأل»): فحص يومي بطلب صغير جدًا (توكن وحدة) — إذا خلص الرصيد أو المفتاح انلغى نبّه فورًا
    if (!rseen.has("ai:" + day)) {
      const key = Deno.env.get("ANTHROPIC_API_KEY") || "";
      let st = 0, body = "";
      if (key) {
        const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: Deno.env.get("ADVISOR_MODEL") || "claude-haiku-5-5", max_tokens: 1, messages: [{ role: "user", content: "." }] }) }).catch(() => null);
        st = r ? r.status : -1; body = r ? (await r.text().catch(() => "")).slice(0, 400) : "";
      }
      const bad = !key ? "المفتاح ANTHROPIC_API_KEY مو موجود" : /credit balance|billing|insufficient/i.test(body) ? "رصيد Anthropic خلص" : st === 401 || st === 403 ? "مفتاح Anthropic مرفوض (انلغى أو تغيّر)" : "";
      if (bad) { const res = await push("⚠️ مستشار الطلعة و«اسأل» متوقفين", bad + " — اشحن الرصيد من platform.claude.com"); out.push({ ai: st, sent: res.status }); if (res.ok) { rseen.add("ai:" + day); rchanged = true; } }
      else if (st >= 200 && st < 300) { rseen.add("ai:" + day); rchanged = true; out.push({ ai: "ok" }); }
    }
  }
  if (rchanged) await sb.from("private_config").upsert({ key: "renew_seen", value: [...rseen].slice(-200).join("\n") });
  if (changed) await sb.from("private_config").upsert({ key: "dev_alert_seen", value: [...seen].slice(-60).join("\n") });
  return new Response(JSON.stringify({ ok: true, out }), { headers: { "content-type": "application/json" } });
});
