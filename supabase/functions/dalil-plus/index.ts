// اشتراك دليل+ (آيفون + أندرويد 21 ديسمبر): التحقق إن الشراء من أبل/قوقل فعلاً، وحفظ حالة الاشتراك.
//  - من التطبيق: {a:"sync", tok, jws:[...]} أو {a:"status", tok}   (tok = رقم عشوائي للجهاز/الحساب من التطبيق)
//  - من أبل (App Store Server Notifications V2): {signedPayload}
// كل توقيع لازم يرجع لشهادة أبل الجذرية G3 (تنزل من apple.com)، فما يقدر أحد يزوّر شراء.
import * as x509 from "npm:@peculiar/x509@1.12.3";
import { createClient } from "npm:@supabase/supabase-js@2";

// مستقلة عن _shared عشان تنشر لحالها
const ORIGINS = new Set(["https://f10f100a-debug.github.io", "https://dalilbarr.com", "http://localhost:8765"]);
const cors = (req: Request) => {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGINS.has(o) ? o : "https://f10f100a-debug.github.io", "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
};
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status,
  headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const db = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

x509.cryptoProvider.set(crypto);
const BUNDLE = "com.alluhaybi.dalil";
const PRODUCTS = new Set(["dalil.plus.yearly", "dalil.plus.monthly"]);
const OID_LEAF = "1.2.840.113635.100.6.11.1", OID_INT = "1.2.840.113635.100.6.2.1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 21 ديسمبر (مراجعة مستقلة): بصمة شهادة أبل الجذرية G3 داخل الكود بدل ما تنزل من apple.com كل تشغيل
const ROOT_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const isRoot = async (d: Uint8Array) => hex(await crypto.subtle.digest("SHA-256", d)) === ROOT_SHA256;
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

// يرجع محتوى الـJWS بعد التحقق الكامل، أو يرمي خطأ
async function verifyJws(jws: string): Promise<any> {
  const parts = String(jws || "").split(".");
  if (parts.length !== 3) throw new Error("format");
  const head = JSON.parse(new TextDecoder().decode(b64u(parts[0])));
  if (head.alg !== "ES256" || !Array.isArray(head.x5c) || head.x5c.length !== 3) throw new Error("header");
  const der = head.x5c.map((c: string) => Uint8Array.from(atob(c), ch => ch.charCodeAt(0)));
  if (!(await isRoot(der[2]))) throw new Error("root");
  const [leaf, inter, root] = der.map((d: Uint8Array) => new x509.X509Certificate(d));
  if (!leaf.getExtension(OID_LEAF) || !inter.getExtension(OID_INT)) throw new Error("oid");
  if (!(await inter.verify({ publicKey: root.publicKey, signatureOnly: true }))) throw new Error("chain1");
  if (!(await leaf.verify({ publicKey: inter.publicKey, signatureOnly: true }))) throw new Error("chain2");
  const key = await leaf.publicKey.export({ name: "ECDSA", namedCurve: "P-256" }, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64u(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) throw new Error("sig");
  return JSON.parse(new TextDecoder().decode(b64u(parts[1])));
}

async function saveTx(sb: any, t: any, renew: any = null, kind = "app") {
  if (t.bundleId !== BUNDLE || !PRODUCTS.has(t.productId)) throw new Error("product");
  const row: Record<string, unknown> = {
    original_tx: String(t.originalTransactionId), product: t.productId,
    expires_at: t.expiresDate ? new Date(t.expiresDate).toISOString() : null,
    revoked: !!t.revocationDate && !t.isUpgraded, env: t.environment || null,
    family: t.inAppOwnershipType === "FAMILY_SHARED", trial: t.offerType === 1,
    last_tx: String(t.transactionId), last_kind: kind, updated_at: new Date().toISOString(),
  };
  if (renew) row.auto_renew = renew.autoRenewStatus === 1;
  // 24 ديسمبر (مراجعة الوكيل): معاملة الباقة القديمة بعد الترقية (شهري← سنوي) ما تكتب فوق الجديدة ولا تنحسب استرداد
  if (t.isUpgraded) { delete row.product; delete row.expires_at; delete row.trial; delete row.last_tx; }
  // ما نرجّع تاريخ الانتهاء للوراء لو وصلت معاملة أقدم بعد الأحدث
  const { data: old } = await sb.from("plus_subs").select("expires_at,revoked,revoked_purchase").eq("original_tx", row.original_tx).maybeSingle();
  if (row.revoked) row.revoked_purchase = Number(t.purchaseDate) || null;
  // 21 ديسمبر (مراجعة): الاسترداد ما ينعكس بإعادة إيصال قديم من التطبيق — بس إشعار أبل (REFUND_REVERSED) أو شراء أحدث (اشترك من جديد) يفكّه
  if (kind === "app" && old?.revoked && !row.revoked && (Number(t.purchaseDate) || 0) <= (Number(old.revoked_purchase) || Infinity)) { row.revoked = true; row.revoked_purchase = old.revoked_purchase; }
  if (old?.expires_at && row.expires_at && new Date(old.expires_at) > new Date(row.expires_at as string) && !row.revoked) delete row.expires_at;
  const { error } = await sb.from("plus_subs").upsert(row, { onConflict: "original_tx" });
  if (error) throw error;
  if (t.appAccountToken && UUID.test(t.appAccountToken))
    await sb.from("plus_tokens").upsert({ tok: t.appAccountToken.toLowerCase(), original_tx: row.original_tx }, { onConflict: "tok,original_tx" });
  return row.original_tx as string;
}

// ===== 21 ديسمبر (أبو مالك «نعم»): Google Play (أندرويد 1.11+) =====
// الشراء يتأكد منه السيرفر نفسه عند قوقل (Android Publisher API بحساب خدمة GPLAY_SA)، فما يقدر أحد يزوّر.
// بدون السر GPLAY_SA كل هذا طافي (gsync يرجع bad:["nosa"]) — الآيفون ما يتأثر أبداً.
// original_tx = "g:" + رمز الشراء (الرمز ثابت مع التجديدات، ويتغيّر لو اشترك من جديد)
let gTok: { v: string; exp: number } | null = null;
const b64urlS = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlB = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function gAccess(): Promise<string | null> {
  if (gTok && gTok.exp > Date.now() + 60e3) return gTok.v;
  const raw = Deno.env.get("GPLAY_SA");
  if (!raw) return null;
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlS(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlS(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(String(sa.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + head + "." + claim + "." + b64urlB(sig), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("gauth");
  gTok = { v: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return gTok.v;
}
const GAPI = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" + BUNDLE + "/purchases/subscriptions";
async function gGet(token: string): Promise<any> {
  const at = await gAccess();
  if (!at) throw new Error("nosa");
  const r = await fetch(GAPI + "v2/tokens/" + encodeURIComponent(token), { headers: { authorization: "Bearer " + at }, signal: AbortSignal.timeout(10000) });
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) throw new Error("g" + r.status);
  return await r.json();
}
async function gSave(sb: any, token: string, s: any, kind: string) {
  const li = (s.lineItems || []).find((x: any) => PRODUCTS.has(x.productId));
  if (!li) throw new Error("product");
  const st = String(s.subscriptionState || "");
  const pend = st === "SUBSCRIPTION_STATE_PENDING" || st === "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED";
  // مراجعة 21 ديسمبر: الحالة نفسها تقرر (ملغي = يبقى لين نهاية المدة؛ معلّق/موقوف/منتهي/مسترد = ما فيه دخول)
  const live = st === "SUBSCRIPTION_STATE_ACTIVE" || st === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" || st === "SUBSCRIPTION_STATE_CANCELED";
  const row: Record<string, unknown> = {
    original_tx: "g:" + token, product: li.productId,
    // قوقل هو المرجع: لو انسحب الاشتراك (استرداد) تاريخ الانتهاء يرجع للوراء، وينتهي الاشتراك
    expires_at: !pend && li.expiryTime ? new Date(li.expiryTime).toISOString() : null,
    revoked: !live, env: s.testPurchase ? "GoogleTest" : "Google", family: false,
    trial: !!(li.offerPhase && li.offerPhase.freeTrial) || !!(li.offerDetails && li.offerDetails.offerId === "trial-2w"),
    auto_renew: li.autoRenewingPlan ? li.autoRenewingPlan.autoRenewEnabled === true && st !== "SUBSCRIPTION_STATE_CANCELED" : null,
    last_tx: String(s.latestOrderId || ""), last_kind: kind, updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from("plus_subs").upsert(row, { onConflict: "original_tx" });
  if (error) throw error;
  // قوقل يرجّع المبلغ لو الشراء ما تأكد خلال 3 أيام — نأكده من السيرفر
  if (s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" && !pend) {
    let why = "";
    try {
      const at = await gAccess();
      const r = await fetch(GAPI + "/" + encodeURIComponent(li.productId) + "/tokens/" + encodeURIComponent(token) + ":acknowledge",
        { method: "POST", headers: { authorization: "Bearer " + at, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(10000) });
      if (!r.ok) why = "http " + r.status;
    } catch (e) { why = String((e as Error).message); }
    // مراجعة 21 ديسمبر: لو التأكيد فشل (مثلاً صلاحية ناقصة) لازم نعرف — وإلا قوقل يرجّع المبلغ بعد 3 أيام
    if (why) await sb.from("client_errors").insert({ msg: "plus gack: " + why.slice(0, 120), src: "dalil-plus" }).then(() => {}, () => {});
  }
  const acc = s.externalAccountIdentifiers && s.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (acc && UUID.test(acc)) await sb.from("plus_tokens").upsert({ tok: String(acc).toLowerCase(), original_tx: row.original_tx }, { onConflict: "tok,original_tx" });
  return row.original_tx as string;
}
// نفس حد الآيفون: 6 أجهزة للاشتراك، الأقدم ينشال
async function gLink(sb: any, otx: string, tok: string) {
  const { data: ls } = await sb.from("plus_tokens").select("tok,created_at").eq("original_tx", otx).order("created_at", { ascending: true });
  const linked = (ls || []).map((x: any) => x.tok);
  if (!linked.includes(tok) && linked.length >= 6) await sb.from("plus_tokens").delete().eq("original_tx", otx).in("tok", linked.slice(0, linked.length - 5));
  await sb.from("plus_tokens").upsert({ tok, original_tx: otx }, { onConflict: "tok,original_tx" });
}
// التجديد/الإلغاء: بدون إشعارات قوقل نسأل قوقل لما الاشتراك يقرب ينتهي (أو مرة كل 30 دقيقة لو منتهي)
async function gRefresh(sb: any, ids: string[]) {
  const g = ids.filter(x => x.startsWith("g:"));
  if (!g.length || !Deno.env.get("GPLAY_SA")) return;
  const { data } = await sb.from("plus_subs").select("original_tx,expires_at,updated_at").in("original_tx", g);
  const now = Date.now();
  const stale = (data || []).filter((r: any) => (!r.expires_at || new Date(r.expires_at).getTime() < now + 12 * 3600e3) && new Date(r.updated_at).getTime() < now - 30 * 60e3
    && !(r.expires_at && new Date(r.expires_at).getTime() < now - 30 * 864e5)).slice(0, 3);
  for (const r of stale) {
    try { const tk = r.original_tx.slice(2), s = await gGet(tk); if (s) await gSave(sb, tk, s, "refresh"); } catch { /* نحاول بعدين */ }
  }
}

async function status(sb: any, tok: string) {
  // 22 ديسمبر (مراجعة قبل الإطلاق): لو قاعدة البيانات تعثّرت نرجّع خطأ (500) بدل «غير مشترك» — التطبيق يبقى على حالته المحفوظة
  const { data: links, error: e1 } = await sb.from("plus_tokens").select("original_tx").eq("tok", tok);
  if (e1) throw new Error("db");
  const ids = (links || []).map((x: any) => x.original_tx);
  if (!ids.length) return { plus: false };
  await gRefresh(sb, ids);
  const { data, error: e2 } = await sb.from("plus_subs").select("product,expires_at,revoked,trial,auto_renew").in("original_tx", ids);
  if (e2) throw new Error("db");
  const now = Date.now();
  const act = (data || []).filter((s: any) => !s.revoked && s.expires_at && new Date(s.expires_at).getTime() > now)
    .sort((a: any, b: any) => new Date(b.expires_at).getTime() - new Date(a.expires_at).getTime());
  if (!act.length) return { plus: false };
  const s = act[0];
  return { plus: true, product: s.product, exp: s.expires_at, trial: !!s.trial, renew: s.auto_renew !== false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const sb = db();
  let body: any;
  try { body = await req.json(); } catch { return json(req, { error: "json" }, 400); }

  // إشعار من أبل (تجديد/إلغاء/استرجاع مبلغ…)
  if (body?.signedPayload) {
    try {
      const n = await verifyJws(body.signedPayload);
      const d = n.data || {};
      if (d.bundleId && d.bundleId !== BUNDLE) return json(req, { ok: false }, 400);
      if (d.signedTransactionInfo) {
        const t = await verifyJws(d.signedTransactionInfo);
        // 21 ديسمبر (مراجعة): منتج مو لنا ← نرد 200 (أبل ما تعيد الإرسال للأبد)
        if (t.bundleId !== BUNDLE || !PRODUCTS.has(t.productId)) return json(req, { ok: true, ignored: true });
        const r = d.signedRenewalInfo ? await verifyJws(d.signedRenewalInfo) : null;
        await saveTx(sb, t, r, String(n.notificationType || "notif") + (n.subtype ? "/" + n.subtype : ""));
      }
      return json(req, { ok: true });
    } catch (e) {
      await sb.from("client_errors").insert({ msg: "plus notif: " + String((e as Error).message).slice(0, 200), src: "dalil-plus" }).then(() => {}, () => {});
      return json(req, { ok: false }, 400);
    }
  }

  // إشعارات قوقل بلاي (Pub/Sub push): نتحقق من الاشتراك عند قوقل نفسه، فالإشعار المزوّر ما يغيّر شي
  if (body?.message && typeof body.message.data === "string") {
    // مراجعة 21 ديسمبر: الرابط في اشتراك Pub/Sub فيه ?k=<GPLAY_PUSH_KEY> — بدونه نرفض بصمت (بدون تسجيل أخطاء)
    const pk = Deno.env.get("GPLAY_PUSH_KEY");
    if (!pk || new URL(req.url).searchParams.get("k") !== pk) return json(req, { ok: false }, 403);
    let n: any = null;
    try { n = JSON.parse(new TextDecoder().decode(b64u(body.message.data))); } catch { return json(req, { ok: true }); }
    if (!n || n.packageName !== BUNDLE) return json(req, { ok: true });
    try {
      const v = n.voidedPurchaseNotification && n.voidedPurchaseNotification.purchaseToken;
      if (v && /^[\w.\-]{10,400}$/.test(v)) await sb.from("plus_subs").update({ revoked: true, last_kind: "rtdn/voided", updated_at: new Date().toISOString() }).eq("original_tx", "g:" + v);
      const t = n.subscriptionNotification && n.subscriptionNotification.purchaseToken;
      if (t && /^[\w.\-]{10,400}$/.test(t)) {
        const s = await gGet(t);
        if (s) await gSave(sb, t, s, "rtdn/" + String(n.subscriptionNotification.notificationType || ""));
      }
    } catch (e) {
      // خطأ مؤقت (قوقل/الشبكة) ← 500 عشان Pub/Sub يعيد الإرسال
      await sb.from("client_errors").insert({ msg: "plus rtdn: " + String((e as Error).message).slice(0, 200), src: "dalil-plus" }).then(() => {}, () => {});
      return json(req, { ok: false }, 500);
    }
    return json(req, { ok: true });
  }

  const tok = String(body?.tok || "").toLowerCase();
  if (!UUID.test(tok)) return json(req, { error: "tok" }, 400);
  if (body.a === "sync") {
    const list: string[] = Array.isArray(body.jws) ? body.jws.slice(0, 10) : [];
    const bad: string[] = [];
    for (const j of list) {
      try {
        const t = await verifyJws(j);
        const otx = await saveTx(sb, t, null, "app");
        // الاسترجاع (حذف وتثبيت/جهاز جديد): نربط رقم الجهاز الحالي بالاشتراك نفسه
        // حد 6 أجهزة للاشتراك الواحد، عشان ما ينسخ أحد إيصال غيره ويوزّعه
        // 21 ديسمبر (مراجعة): بدل الرفض (كل حذف وتثبيت = رقم جديد ← المشترك ينقفل) نشيل أقدم جهاز
        const { data: ls } = await sb.from("plus_tokens").select("tok,created_at").eq("original_tx", otx).order("created_at", { ascending: true });
        const linked = (ls || []).map((x: any) => x.tok);
        if (!linked.includes(tok) && linked.length >= 6) {
          const drop = linked.slice(0, linked.length - 5);
          await sb.from("plus_tokens").delete().eq("original_tx", otx).in("tok", drop);
        }
        await sb.from("plus_tokens").upsert({ tok, original_tx: otx }, { onConflict: "tok,original_tx" });
      } catch (e) { bad.push(String((e as Error).message).slice(0, 40)); }
    }
    return json(req, { ...(await status(sb, tok)), bad: bad.length ? bad : undefined });
  }
  if (body.a === "gsync") {
    const list: any[] = Array.isArray(body.gp) ? body.gp.slice(0, 10) : [];
    const bad: string[] = [];
    for (const g of list) {
      try {
        const t = String(g && g.token || "");
        if (!/^[\w.\-]{10,400}$/.test(t)) throw new Error("token");
        const s = await gGet(t);
        if (!s) throw new Error("notfound");
        const otx = await gSave(sb, t, s, "app");
        await gLink(sb, otx, tok);
      } catch (e) { bad.push(String((e as Error).message).slice(0, 40)); }
    }
    return json(req, { ...(await status(sb, tok)), bad: bad.length ? bad : undefined });
  }
  if (body.a === "status") return json(req, await status(sb, tok));
  return json(req, { error: "a" }, 400);
});
