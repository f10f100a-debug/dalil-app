# آيفون 1.14 (27 ديسمبر 2026). يشتغل بعد patch_113.py من مجلد native. إضافة بس — ولا سطر قديم ينحذف.
#  (1) زر «مغادرة» بشاشة أبل للاسلكي: لو المستخدم نفسه ضغطه (userRequest) ← يطلع من الغرفة بالسيرفر
#      حتى والجوال مقفول، ويتذكر الغرفة عشان ما يرجع لها لحاله لما تفتح الصفحة. الأسباب الثانية ما تتغيّر.
#  (2) شاشة بيضا بعد الرجوع: لو محرك الصفحة طاح والتطبيق بالخلفية، نتأكد أول ما يرجع ونعيد التحميل.
#      (Capacitor نفسه يعيد التحميل وقت الطيحة — هذا احتياط للرجوع من الخلفية بس.)
#  (3) خزنة الجوال (Keychain): الصفحة تحفظ/تقرا مفاتيح محددة بس تبقى حتى لو انحذف التطبيق.
#      window.webkit.messageHandlers.dalilkc.postMessage({cmd:'get'|'set'|'del', k, v, rid}) ← window.__dalilKc({rid,ok,v})
#  (4) الأرضية المبسطة داخل التطبيق (public/base/overview.pmtiles، 13 ميجا): الصفحة تقراها بطريقتين
#      dalilbase://app/overview.pmtiles (مع Range) أو messageHandlers.dalilbase.postMessage({rid,off,len}) ← window.__dalilBase({rid,n,b})
import sys
A = "ios/App/App/AppDelegate.swift"
s = open(A).read()
if "DALIL_114" in s: sys.exit(0)
if "import Security" not in s:
    s = s.replace("import UIKit", "import UIKit\nimport Security", 1)
ok = []

# (1) مغادرة من زر النظام
old = 'else { post("ptt", ["ptt_token": ""]) }'
if old in s:
    s = s.replace(old, '''else if reason == .userRequest {
                          // 1.14: ضغط «مغادرة» بنفسه ← نطلع من الغرفة فعلاً (السيرفر يسكّرها عنده، والصفحة تعرف أول ما تكلّمه)
                          post("leave", [:])
                          if let r = room, let rid = r["room_id"] as? String, let mid = r["member_id"] as? String { UserDefaults.standard.set(rid + "|" + mid, forKey: "dalil_ptt_left") }
                          room = nil; UserDefaults.standard.removeObject(forKey: "dalil_ptt_room")
                          evt("sysleave")
                      }
                      else { post("ptt", ["ptt_token": ""]) }''', 1); ok.append("leave")
old = 'func sync(_ r: [String: Any]?) {'
if old in s:
    s = s.replace(old, old + '''
                  // 1.14: الغرفة اللي طلع منها من زر النظام ما نرجع لها لو الصفحة لسه ما درت
                  if let r = r, let rid = r["room_id"] as? String, let mid = r["member_id"] as? String,
                     UserDefaults.standard.string(forKey: "dalil_ptt_left") == rid + "|" + mid { return }''', 1); ok.append("leftguard")

# (2) + (3) داخل DalilVC
old = 'DalilGeo.shared.install(configuration.userContentController)'
if old in s:
    s = s.replace(old, old + '\n        DalilKC.shared.install(configuration.userContentController)', 1); ok.append("kcinstall")
# (4) الأرضية: جسر الرسائل + dalilbase:// (لازم قبل إنشاء الصفحة)
old = 'DalilKC.shared.install(configuration.userContentController)'
if old in s:
    s = s.replace(old, old + '''
        DalilBase.shared.install(configuration.userContentController)
        if configuration.urlSchemeHandler(forURLScheme: "dalilbase") == nil { configuration.setURLSchemeHandler(DalilBase.shared, forURLScheme: "dalilbase") }''', 1); ok.append("base")
old = 'private func hook() {'
if old in s:
    s = s.replace(old, '''private var wakeObs: NSObjectProtocol?
              // 1.14: رجع من الخلفية والصفحة فاضية (المحرك طاح وهو بالخلفية) ← نعيد التحميل
              private func watchWake() {
                  if wakeObs != nil { return }
                  wakeObs = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
                      DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                          guard let w = self?.webView else { return }
                          w.evaluateJavaScript("document.body ? document.body.childElementCount : 0") { r, e in
                              if e != nil || ((r as? Int) ?? 0) == 0 { NSLog("dalil: blank page on wake → reload"); w.reload() }
                          }
                      }
                  }
              }
              ''' + old + '\n                  watchWake()', 1); ok.append("wake")

s = s.rstrip() + '''

// DALIL_114: خزنة الجوال — مفاتيح محددة بس (ما تقبل أي مفتاح ثاني)
final class DalilKC: NSObject, WKScriptMessageHandler {
    static let shared = DalilKC()
    private let allow: Set<String> = ["plus_tok", "pw_home", "places_bak"]
    private let svc = "com.alluhaybi.dalil.kc"
    func install(_ uc: WKUserContentController) { uc.add(self, name: "dalilkc") }
    private func q(_ k: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: svc, kSecAttrAccount as String: k]
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let cmd = b["cmd"] as? String, let k = b["k"] as? String, allow.contains(k) else { return }
        let rid = (b["rid"] as? String) ?? ""
        var out: [String: Any] = ["rid": rid, "ok": false]
        if cmd == "get" {
            var qq = q(k); qq[kSecReturnData as String] = true; qq[kSecMatchLimit as String] = kSecMatchLimitOne
            var res: CFTypeRef?
            if SecItemCopyMatching(qq as CFDictionary, &res) == errSecSuccess, let d = res as? Data, let v = String(data: d, encoding: .utf8) { out["ok"] = true; out["v"] = v }
        } else if cmd == "set", let v = b["v"] as? String, v.utf8.count <= 64000 {
            SecItemDelete(q(k) as CFDictionary)
            var add = q(k); add[kSecValueData as String] = Data(v.utf8); add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            out["ok"] = SecItemAdd(add as CFDictionary, nil) == errSecSuccess
        } else if cmd == "del" {
            let st = SecItemDelete(q(k) as CFDictionary); out["ok"] = (st == errSecSuccess || st == errSecItemNotFound)
        }
        guard let d = try? JSONSerialization.data(withJSONObject: out), let j = String(data: d, encoding: .utf8) else { return }
        m.webView?.evaluateJavaScript("window.__dalilKc && window.__dalilKc(" + j + ")", completionHandler: nil)
    }
}

// DALIL_114: الأرضية المبسطة داخل التطبيق — قراءة بس، ملف واحد معروف (ما يقبل مسار ثاني)
final class DalilBase: NSObject, WKScriptMessageHandler, WKURLSchemeHandler {
    static let shared = DalilBase()
    private let q = DispatchQueue(label: "dalil.base")
    private var stopped = Set<ObjectIdentifier>()
    private lazy var url: URL? = Bundle.main.url(forResource: "overview", withExtension: "pmtiles", subdirectory: "public/base")
    func install(_ uc: WKUserContentController) { uc.add(self, name: "dalilbase") }
    private func size() -> UInt64 {
        guard let u = url, let a = try? FileManager.default.attributesOfItem(atPath: u.path), let n = a[.size] as? NSNumber else { return 0 }
        return n.uint64Value
    }
    private func read(_ off: UInt64, _ len: Int) -> Data? {
        guard len > 0, let u = url, let h = try? FileHandle(forReadingFrom: u) else { return nil }
        defer { try? h.close() }
        do { try h.seek(toOffset: off); return try h.read(upToCount: len) } catch { return nil }
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let rid = b["rid"] as? String, rid.count <= 40 else { return }
        let off = (b["off"] as? NSNumber)?.uint64Value ?? 0
        let len = min((b["len"] as? NSNumber)?.intValue ?? 0, 4 << 20)
        weak var w = m.webView
        q.async {
            var out: [String: Any] = ["rid": rid, "n": NSNumber(value: self.size())]
            if let d = self.read(off, len) { out["b"] = d.base64EncodedString() }
            guard let j = try? JSONSerialization.data(withJSONObject: out), let s = String(data: j, encoding: .utf8) else { return }
            DispatchQueue.main.async { w?.evaluateJavaScript("window.__dalilBase && window.__dalilBase(" + s + ")", completionHandler: nil) }
        }
    }
    func webView(_ webView: WKWebView, start t: WKURLSchemeTask) {
        let key = ObjectIdentifier(t)
        let req = t.request
        guard let ru = req.url else { t.didFailWithError(NSError(domain: "dalilbase", code: 400)); return }
        let cors: [String: String] = ["Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Range", "Access-Control-Expose-Headers": "Content-Range, Content-Length", "Cache-Control": "no-store"]
        if req.httpMethod == "OPTIONS" {
            if let r = HTTPURLResponse(url: ru, statusCode: 204, httpVersion: "HTTP/1.1", headerFields: cors) { t.didReceive(r); t.didFinish() }
            return
        }
        let rng = req.value(forHTTPHeaderField: "Range")
        q.async {
            let total = self.size()
            var a: UInt64 = 0, e: UInt64 = total > 0 ? total - 1 : 0, part = false
            if let r = rng, r.hasPrefix("bytes=") {
                let p = r.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
                if p.count == 2, let x = UInt64(p[0]) { a = x; if let y = UInt64(p[1]) { e = min(y, e) }; part = true }
            }
            let ok = total > 0 && a <= e && e - a < (8 << 20)
            let d = ok ? self.read(a, Int(e - a + 1)) : nil
            DispatchQueue.main.async {
                if self.stopped.remove(key) != nil { return }
                guard let d = d else { t.didFailWithError(NSError(domain: "dalilbase", code: total == 0 ? 404 : 416)); return }
                var h = cors; h["Content-Type"] = "application/octet-stream"; h["Content-Length"] = String(d.count)
                if part { h["Content-Range"] = "bytes \\(a)-\\(a + UInt64(d.count) - 1)/\\(total)" }
                guard let r = HTTPURLResponse(url: ru, statusCode: part ? 206 : 200, httpVersion: "HTTP/1.1", headerFields: h) else { return }
                t.didReceive(r); t.didReceive(d); t.didFinish()
            }
        }
    }
    func webView(_ webView: WKWebView, stop t: WKURLSchemeTask) { stopped.insert(ObjectIdentifier(t)) }
}
'''
open(A, "w").write(s)
need = {"leave", "leftguard", "kcinstall", "wake", "base"}
miss = need - set(ok)
print("::notice::1.14 patch: " + ",".join(ok) + (" MISSING " + ",".join(miss) if miss else ""))
if miss: sys.exit("::error::1.14 anchors missing")
