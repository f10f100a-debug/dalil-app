# آيفون 1.13 (15 ديسمبر 2026): اشتراك دليل+ بالشراء من داخل التطبيق (StoreKit 2).
# يشتغل بعد patch_111.py (يحتاج DalilVC و import StoreKit). من مجلد native.
# الصفحة تكلم التطبيق: window.webkit.messageHandlers.dalilpay.postMessage({cmd, rid, ...})
#   products {ids} → أسعار وأهلية الأسبوعين المجانية
#   buy {id, tok}  → شراء (tok = UUID من الصفحة يرجع مع الإيصال للسيرفر)
#   ents           → الاشتراكات الفعالة الحين (إيصالات موقّعة من أبل)
#   restore        → مزامنة مع أبل ثم ents
#   manage         → صفحة «إدارة الاشتراكات» من أبل
# والرد: window.__dalilPay({rid, cmd, ok, ...}). التحقق الحقيقي من التوقيع بالسيرفر (dalil-plus).
import sys
A = "ios/App/App/AppDelegate.swift"
s = open(A).read()
if "class DalilPay" in s: sys.exit(0)
if "import StoreKit" not in s:
    s = s.replace("import UIKit", "import UIKit\nimport StoreKit", 1)
hook = "DalilGeo.shared.install(configuration.userContentController)"
if hook not in s: sys.exit("::error::DalilVC hook missing")
s = s.replace(hook, hook + "\n        DalilPay.shared.install(configuration.userContentController)", 1)
s = s.rstrip() + '''

// 1.13: دليل+ — الشراء من أبل والصفحة تقرر وش تفتح بعد تحقق السيرفر
final class DalilPay: NSObject, WKScriptMessageHandler {
    static let shared = DalilPay()
    weak var web: WKWebView?
    private var listening = false
    private var queued: [[String: Any]] = []

    func install(_ uc: WKUserContentController) {
        uc.add(self, name: "dalilpay")
        if #available(iOS 15.0, *), !listening {
            listening = true
            // تجديد، شراء من جهاز ثاني، موافقة الأهل… يوصل هنا حتى والصفحة مقفلة
            Task.detached(priority: .background) { [weak self] in
                for await r in Transaction.updates {
                    if case .verified(let t) = r { await t.finish() }
                    self?.send(["cmd": "update", "ok": true, "jws": [r.jwsRepresentation]])
                }
            }
        }
    }

    private func send(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let j = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async {
            guard let w = self.web else { self.queued.append(o); return }
            w.evaluateJavaScript("window.__dalilPay&&window.__dalilPay(" + j + ")", completionHandler: nil)
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let cmd = b["cmd"] as? String else { return }
        if let w = m.webView { web = w }
        if !queued.isEmpty { let q = queued; queued = []; q.forEach { send($0) } }
        let rid = b["rid"] as? String ?? ""
        guard #available(iOS 15.0, *) else { send(["rid": rid, "cmd": cmd, "ok": false, "err": "ios15"]); return }
        Task { await self.run(cmd, b, rid) }
    }

    @available(iOS 15.0, *)
    private func run(_ cmd: String, _ b: [String: Any], _ rid: String) async {
        func reply(_ x: [String: Any]) { var o = x; o["rid"] = rid; o["cmd"] = cmd; send(o) }
        switch cmd {
        case "products":
            do {
                let ps = try await Product.products(for: (b["ids"] as? [String]) ?? [])
                var out: [[String: Any]] = []
                for p in ps {
                    var o: [String: Any] = ["id": p.id, "price": p.displayPrice, "name": p.displayName]
                    if let sub = p.subscription {
                        let el = await sub.isEligibleForIntroOffer
                        o["trial"] = el && sub.introductoryOffer?.paymentMode == .freeTrial
                    }
                    out.append(o)
                }
                reply(["ok": true, "products": out])
            } catch { reply(["ok": false, "err": String(describing: error)]) }
        case "buy":
            guard let id = b["id"] as? String, let ts = b["tok"] as? String, let tok = UUID(uuidString: ts) else { reply(["ok": false, "err": "args"]); return }
            do {
                guard let p = try await Product.products(for: [id]).first else { reply(["ok": false, "err": "noproduct"]); return }
                // 21 ديسمبر (بناء 71): iOS الجديد (27) يرجّع «انلغى» بدون نافذة لو الشراء مو مربوط بشاشة التطبيق ← confirmIn
                let r: Product.PurchaseResult = try await Task { @MainActor () throws -> Product.PurchaseResult in
                    if #available(iOS 17.0, *), let sc = self.web?.window?.windowScene {
                        return try await p.purchase(confirmIn: sc, options: [.appAccountToken(tok)])
                    }
                    return try await p.purchase(options: [.appAccountToken(tok)])
                }.value
                switch r {
                case .success(let v):
                    if case .verified(let t) = v { await t.finish() }
                    reply(["ok": true, "state": "done", "jws": [v.jwsRepresentation]])
                case .pending: reply(["ok": true, "state": "pending"])
                case .userCancelled: reply(["ok": true, "state": "cancel"])
                @unknown default: reply(["ok": false, "err": "unknown"])
                }
            } catch { reply(["ok": false, "err": String(describing: error)]) }
        case "restore", "ents":
            if cmd == "restore" { do { try await AppStore.sync() } catch { reply(["ok": false, "err": "sync"]); return } }
            var list: [String] = []
            for await r in Transaction.currentEntitlements { list.append(r.jwsRepresentation) }
            reply(["ok": true, "jws": list])
        case "manage":
            let ok: Bool = await MainActor.run {
                guard let sc = self.web?.window?.windowScene else { return false }
                Task { @MainActor in try? await AppStore.showManageSubscriptions(in: sc) }
                return true
            }
            reply(["ok": ok])
        default:
            reply(["ok": false, "err": "cmd"])
        }
    }
}
'''
open(A, "w").write(s)
print("::notice::Dalil+ StoreKit bridge: " + ("OK" if "DalilPay.shared.install" in s and "class DalilPay" in s else "MISSING"))
