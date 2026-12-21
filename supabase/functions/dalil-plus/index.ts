// اشتراك دليل+ (آيفون): التحقق إن الشراء موقّع من أبل فعلاً، وحفظ حالة الاشتراك.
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
    revoked: !!t.revocationDate, env: t.environment || null,
    family: t.inAppOwnershipType === "FAMILY_SHARED", trial: t.offerType === 1,
    last_tx: String(t.transactionId), last_kind: kind, updated_at: new Date().toISOString(),
  };
  if (renew) row.auto_renew = renew.autoRenewStatus === 1;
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

async function status(sb: any, tok: string) {
  const { data: links } = await sb.from("plus_tokens").select("original_tx").eq("tok", tok);
  const ids = (links || []).map((x: any) => x.original_tx);
  if (!ids.length) return { plus: false };
  const { data } = await sb.from("plus_subs").select("product,expires_at,revoked,trial,auto_renew").in("original_tx", ids);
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
  if (body.a === "status") return json(req, await status(sb, tok));
  return json(req, { error: "a" }, 400);
});
