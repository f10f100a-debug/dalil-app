# آيفون 1.14 (27 ديسمبر 2026). يشتغل بعد patch_113.py من مجلد native. إضافة بس — ولا سطر قديم ينحذف.
#  (1) زر «مغادرة» بشاشة أبل للاسلكي: لو المستخدم نفسه ضغطه (userRequest) ← يطلع من الغرفة بالسيرفر
#      حتى والجوال مقفول، ويتذكر الغرفة عشان ما يرجع لها لحاله لما تفتح الصفحة. الأسباب الثانية ما تتغيّر.
#  (2) شاشة بيضا بعد الرجوع: لو محرك الصفحة طاح والتطبيق بالخلفية، نتأكد أول ما يرجع ونعيد التحميل.
#      (Capacitor نفسه يعيد التحميل وقت الطيحة — هذا احتياط للرجوع من الخلفية بس.)
#  (3) خزنة الجوال (Keychain): الصفحة تحفظ/تقرا مفاتيح محددة بس تبقى حتى لو انحذف التطبيق.
#      window.webkit.messageHandlers.dalilkc.postMessage({cmd:'get'|'set'|'del', k, v, rid}) ← window.__dalilKc({rid,ok,v})
#  (4) الأرضية المبسطة داخل التطبيق (public/base/overview.pmtiles، 13 ميجا): الصفحة تقراها بطريقتين
#      dalilbase://app/overview.pmtiles (مع Range) أو messageHandlers.dalilbase.postMessage({rid,off,len}) ← window.__dalilBase({rid,n,b})
#  (5) خرائط المناطق كملفات داخل التطبيق (Application Support/dalil-maps، مستثناة من نسخة iCloud) — الآيفون ما يمسحها مثل ذاكرة المتصفح.
#      messageHandlers.dalilmaps.postMessage({cmd:'list'|'read'|'dl'|'put'|'del', rid, name, ...}) ← window.__dalilMaps({rid,...})
#      التنزيل بجلسة خلفية (يكمّل لو طلع من التطبيق) والأحداث {ev:'prog'|'done'|'fail', name}. أسماء الملفات والروابط محددة (ما يقبل غيرها).
#  (6) لاسلكي أبل: لو فشل الدخول للقناة (أو ما رد النظام) ← 4 محاولات (2/5/10/20 ث) وسجل nd_joinfail/nd_joinok.
#      + لو النظام يعتبرنا داخل القناة والتطبيق ناسي (خبر خروج قديم وصل متأخر) ← نصحح العلامة. كان الجوال يبقى على مايك الصفحة.
#      اللي طلع بزر «مغادرة» ما يرجع: room = nil ← want() = nil ← ولا محاولة.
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

# (6) إعادة الدخول لقناة أبل — كل مرساة لازم تكون مرة وحدة بالضبط
def one(tag, old, new):
    global s
    if s.count(old) == 1:
        s = s.replace(old, new, 1); ok.append(tag)
one("jfuncs", "private func reconcile() {", '''private var joinTry = 0
              private var joinLogs = 0
              private var healing = false
              private var joinRetry: DispatchWorkItem?
              private var joinWait: DispatchWorkItem?
              // 1.14: النظام ما رد على طلب الدخول خلال 10 ث ← نعتبره فشل (كان joining يعلق ولا نحاول أبداً)
              private func armJoin() {
                  joinWait?.cancel()
                  let it = DispatchWorkItem { [weak self] in
                      guard let self = self, self.joining else { return }
                      if let w = self.want(), self.mgr?.activeChannelUUID == w { self.joined = w; self.joining = false; self.joinOk() }
                      else { self.joinFailed("timeout") }
                  }
                  joinWait = it
                  DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: it)
              }
              private func joinFailed(_ why: String) {
                  joining = false; joinWait?.cancel(); joinRetry?.cancel()
                  guard want() != nil else { return }
                  let delays: [Double] = [2, 5, 10, 20]
                  if joinLogs < 8 && (joinTry == 0 || joinTry == delays.count) { joinLogs += 1; nd("joinfail", "", why + " t" + String(joinTry)) }
                  guard joinTry < delays.count else { return }
                  let d = delays[joinTry]; joinTry += 1
                  let it = DispatchWorkItem { [weak self] in self?.reconcile() }
                  joinRetry = it
                  DispatchQueue.main.asyncAfter(deadline: .now() + d, execute: it)
              }
              private func joinOk() {
                  joinWait?.cancel(); joinRetry?.cancel()
                  if joinTry > 0 && joinLogs < 8 { joinLogs += 1; nd("joinok", "", "t" + String(joinTry)) }
                  joinTry = 0
                  if want() != joined { reconcile() }   // تغيّرت الغرفة أو طلع منها وهو يدخل ← نضبطها (نفس الغرفة = ولا شي)
              }
              private func reconcile() {''')
one("jheal", "if let w = w, (m.activeChannelUUID ?? joined) != w, active, !joining {", '''// 1.14: النظام يقول إننا داخل القناة والتطبيق ناسي ← نصحح (وإلا يبقى الزر على مايك الصفحة)
                  // ننتظر 1.5 ث ونتأكد مرة ثانية: ممكن يكون فعلاً يطلع الحين ← وقتها ندخل من جديد
                  if let w = w, joined == nil, !joining, !healing, m.activeChannelUUID == w {
                      healing = true
                      DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                          self.healing = false
                          guard self.joined == nil, !self.joining, self.want() == w else { return }
                          if self.mgr?.activeChannelUUID == w {
                              self.joined = w
                              if self.joinLogs < 8 { self.joinLogs += 1; self.nd("joinheal") }
                          } else { self.reconcile() }
                      }
                  }
                  if let w = w, (m.activeChannelUUID ?? joined) != w, active, !joining {''')
one("jarm", "m.requestJoinChannel(channelUUID: w,", "armJoin()\n                      m.requestJoinChannel(channelUUID: w,")
one("jok", "joined = channelUUID; joining = false\n", "joined = channelUUID; joining = false\n                  DispatchQueue.main.async { self.joinOk() }\n")
one("jfail", '{ joining = false; NSLog("dalil ptt join: \\(error)") }', '''{
                  NSLog("dalil ptt join: \\(error)")
                  let e = error as NSError
                  let why = String(e.domain.suffix(24)) + ":" + String(e.code)
                  DispatchQueue.main.async {
                      if channelUUID == self.want() { self.joinFailed(why) } else { self.joining = false; self.joinWait?.cancel(); self.reconcile() }
                  }
              }''')
one("jfg", "self?.unstick(); self?.reconcile()", "self?.unstick(); self?.joinTry = 0; self?.reconcile()")
one("jmgr", 'do { self.mgr = try await PTChannelManager.channelManager(delegate: self, restorationDelegate: self) } catch { NSLog("dalil ptt manager: \\(error)") }', '''for i in 0..<4 {
                          do { self.mgr = try await PTChannelManager.channelManager(delegate: self, restorationDelegate: self); break }
                          catch {
                              NSLog("dalil ptt manager: \\(error)")
                              let e = error as NSError
                              if i == 0 || i == 3 { self.nd("mgrfail", "", String(e.domain.suffix(24)) + ":" + String(e.code) + " t" + String(i)) }
                              if i < 3 { try? await Task.sleep(nanoseconds: UInt64(3 * (i + 1)) * 1_000_000_000) }
                          }
                      }''')

# (2) + (3) داخل DalilVC
old = 'DalilGeo.shared.install(configuration.userContentController)'
if old in s:
    s = s.replace(old, old + '\n        DalilKC.shared.install(configuration.userContentController)', 1); ok.append("kcinstall")
# (4) الأرضية: جسر الرسائل + dalilbase:// (لازم قبل إنشاء الصفحة)
old = 'DalilKC.shared.install(configuration.userContentController)'
if old in s:
    s = s.replace(old, old + '''
        DalilBase.shared.install(configuration.userContentController)
        DalilMaps.shared.install(configuration.userContentController)
        if configuration.urlSchemeHandler(forURLScheme: "dalilbase") == nil { configuration.setURLSchemeHandler(DalilBase.shared, forURLScheme: "dalilbase") }''', 1); ok.append("base")
old = 'private func hook() {'
if old in s:
    s = s.replace(old, '''private var wakeObs: NSObjectProtocol?
              // 1.14: رجع من الخلفية والصفحة فاضية (المحرك طاح وهو بالخلفية) ← نعيد التحميل
              private func watchWake() {
                  if wakeObs != nil { return }
                  wakeObs = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
                      DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                          guard let w = self?.webView, !w.isLoading else { return }   // لسه يحمّل (نت ضعيف) ← ما نقطع عليه
                          w.evaluateJavaScript("document.body ? document.body.childElementCount : 0") { r, e in
                              if e != nil || ((r as? Int) ?? 0) == 0 { NSLog("dalil: blank page on wake → reload"); w.reload() }
                          }
                      }
                  }
              }
              ''' + old + '\n                  watchWake()', 1); ok.append("wake")

old = 'class AppDelegate: UIResponder, UIApplicationDelegate {'
if old in s and "handleEventsForBackgroundURLSession" not in s:
    s = s.replace(old, old + '''
    // 1.14: تنزيل خرائط المناطق يكمّل والتطبيق بالخلفية — النظام يصحّي التطبيق لما يخلص
    func application(_ application: UIApplication, handleEventsForBackgroundURLSession identifier: String, completionHandler: @escaping () -> Void) {
        if identifier == DalilMaps.sid { DalilMaps.shared.bgDone = completionHandler; _ = DalilMaps.shared.session } else { completionHandler() }
    }''', 1); ok.append("bgsess")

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
            // تحديث بمكانه (ما نمسح القديم قبل ما ينكتب الجديد)
            let st = SecItemUpdate(q(k) as CFDictionary, [kSecValueData as String: Data(v.utf8)] as CFDictionary)
            var add = q(k); add[kSecValueData as String] = Data(v.utf8); add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            out["ok"] = st == errSecSuccess || (st == errSecItemNotFound && SecItemAdd(add as CFDictionary, nil) == errSecSuccess)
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

// DALIL_114: خرائط المناطق كملفات داخل التطبيق — الآيفون ما يمسحها (بس لو انحذف التطبيق)
final class DalilMaps: NSObject, WKScriptMessageHandler, URLSessionDownloadDelegate {
    static let shared = DalilMaps()
    static let sid = "com.alluhaybi.dalil.maps"
    private let q = DispatchQueue(label: "dalil.maps")
    weak var web: WKWebView?
    var bgDone: (() -> Void)?
    private var lastProg: [Int: TimeInterval] = [:]
    lazy var session: URLSession = {
        let c = URLSessionConfiguration.background(withIdentifier: DalilMaps.sid)
        c.isDiscretionary = false
        c.sessionSendsLaunchEvents = true
        c.allowsCellularAccess = true
        return URLSession(configuration: c, delegate: self, delegateQueue: nil)
    }()
    private lazy var dir: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var d = base.appendingPathComponent("dalil-maps", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        var rv = URLResourceValues(); rv.isExcludedFromBackup = true; try? d.setResourceValues(rv)
        return d
    }()
    private var idxURL: URL { return dir.appendingPathComponent("index.json") }
    func install(_ uc: WKUserContentController) { uc.add(self, name: "dalilmaps"); _ = session }
    private func okName(_ n: String) -> Bool { return n.range(of: "^[a-z0-9_-]{1,40}\\\\.pmtiles$", options: .regularExpression) != nil }
    private func okURL(_ s: String) -> URL? {
        guard let u = URL(string: s), u.scheme == "https", let h = u.host else { return nil }
        let hosts: Set<String> = ["spring.dalilbarr.com", "dalilbarr.com", "f10f100a-debug.github.io"]
        guard hosts.contains(h), u.path.contains("/maps/"), u.path.hasSuffix(".pmtiles") else { return nil }
        return u
    }
    private func loadIdx() -> [String: [String: Any]] {
        guard let d = try? Data(contentsOf: idxURL), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: [String: Any]] else { return [:] }
        return o
    }
    private func saveIdx(_ o: [String: [String: Any]]) {
        if let d = try? JSONSerialization.data(withJSONObject: o) { try? d.write(to: idxURL, options: .atomic) }
    }
    private func fsize(_ u: URL) -> UInt64 {
        guard let a = try? FileManager.default.attributesOfItem(atPath: u.path), let n = a[.size] as? NSNumber else { return 0 }
        return n.uint64Value
    }
    private func isPM(_ u: URL) -> Bool {
        guard let h = try? FileHandle(forReadingFrom: u) else { return false }
        defer { try? h.close() }
        let d = (try? h.read(upToCount: 7)) ?? Data()
        return String(data: d, encoding: .ascii) == "PMTiles"
    }
    private func noBackup(_ u: URL) { var x = u; var rv = URLResourceValues(); rv.isExcludedFromBackup = true; try? x.setResourceValues(rv) }
    // يحط الملف الجديد مكان القديم ويسجّل رقم نسخته (على طابور q)
    private func commit(_ tmp: URL, _ name: String, _ v: String) -> Bool {
        guard isPM(tmp) else { try? FileManager.default.removeItem(at: tmp); return false }
        let f = dir.appendingPathComponent(name)
        try? FileManager.default.removeItem(at: f)
        do { try FileManager.default.moveItem(at: tmp, to: f) } catch { try? FileManager.default.removeItem(at: tmp); return false }
        noBackup(f)
        var o = loadIdx(); o[name] = ["v": v, "t": NSNumber(value: Date().timeIntervalSince1970)]; saveIdx(o)
        return true
    }
    private func list() -> [String: Any] {
        var out: [String: Any] = [:]
        for (n, m) in loadIdx() where okName(n) {
            let s = fsize(dir.appendingPathComponent(n))
            if s > 0 { out[n] = ["v": (m["v"] as? String) ?? "", "n": NSNumber(value: s)] }
        }
        return out
    }
    func send(_ o: [String: Any], _ w: WKWebView? = nil) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { (w ?? self.web)?.evaluateJavaScript("window.__dalilMaps && window.__dalilMaps(" + s + ")", completionHandler: nil) }
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let cmd = b["cmd"] as? String else { return }
        let rid = String(((b["rid"] as? String) ?? "").prefix(40))
        if let w = m.webView { web = w }
        weak var w = m.webView
        let name = (b["name"] as? String) ?? ""
        let v = String(((b["v"] as? String) ?? "").prefix(40))
        q.async {
            if cmd == "list" { self.send(["rid": rid, "ok": true, "files": self.list()], w); return }
            guard self.okName(name) else { self.send(["rid": rid, "ok": false, "err": "name"], w); return }
            let f = self.dir.appendingPathComponent(name)
            if cmd == "read" {
                let off = (b["off"] as? NSNumber)?.uint64Value ?? 0
                let len = min((b["len"] as? NSNumber)?.intValue ?? 0, 4 << 20)
                var out: [String: Any] = ["rid": rid, "n": NSNumber(value: self.fsize(f))]
                if len > 0, let h = try? FileHandle(forReadingFrom: f) {
                    if (try? h.seek(toOffset: off)) != nil, let d = try? h.read(upToCount: len) { out["b"] = d.base64EncodedString() }
                    try? h.close()
                }
                self.send(out, w)
            } else if cmd == "dl" {
                guard let u = self.okURL((b["url"] as? String) ?? "") else { self.send(["rid": rid, "ok": false, "err": "url"], w); return }
                let t = self.session.downloadTask(with: u)
                t.taskDescription = name + "|" + v
                t.resume()
                self.send(["rid": rid, "ok": true], w)
            } else if cmd == "put" {
                // نقل خريطة محفوظة من ذاكرة المتصفح: أجزاء متتالية ← ملف .part ← لما تخلص تنحط مكانها
                let part = self.dir.appendingPathComponent(name + ".part")
                let off = (b["off"] as? NSNumber)?.uint64Value ?? 0
                guard let s64 = b["b"] as? String, let d = Data(base64Encoded: s64) else { self.send(["rid": rid, "ok": false, "err": "data"], w); return }
                if off == 0 { try? FileManager.default.removeItem(at: part); FileManager.default.createFile(atPath: part.path, contents: nil) }
                guard self.fsize(part) == off, let h = try? FileHandle(forWritingTo: part) else { self.send(["rid": rid, "ok": false, "err": "off"], w); return }
                var wrote = false
                if (try? h.seekToEnd()) != nil, (try? h.write(contentsOf: d)) != nil { wrote = true }
                try? h.close()
                guard wrote else { self.send(["rid": rid, "ok": false, "err": "write"], w); return }
                if (b["fin"] as? Bool) == true { self.send(["rid": rid, "ok": self.commit(part, name, v), "fin": true], w) }
                else { self.send(["rid": rid, "ok": true], w) }
            } else if cmd == "del" {
                try? FileManager.default.removeItem(at: f)
                var o = self.loadIdx(); o.removeValue(forKey: name); self.saveIdx(o)
                self.send(["rid": rid, "ok": true], w)
            }
        }
    }
    private func meta(_ t: URLSessionTask) -> (String, String) {
        let p = (t.taskDescription ?? "").split(separator: "|", maxSplits: 1, omittingEmptySubsequences: false)
        return (p.count > 0 ? String(p[0]) : "", p.count > 1 ? String(p[1]) : "")
    }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didWriteData b: Int64, totalBytesWritten got: Int64, totalBytesExpectedToWrite total: Int64) {
        let now = Date().timeIntervalSince1970
        if now - (lastProg[t.taskIdentifier] ?? 0) < 0.5 { return }
        lastProg[t.taskIdentifier] = now
        send(["ev": "prog", "name": meta(t).0, "got": NSNumber(value: got), "total": NSNumber(value: total)])
    }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didFinishDownloadingTo loc: URL) {
        let (name, v) = meta(t)
        let code = (t.response as? HTTPURLResponse)?.statusCode ?? 0
        guard okName(name), code == 200 else { send(["ev": "fail", "name": name, "err": "http " + String(code)]); return }
        // لازم ننقله قبل ما ترجع الدالة (النظام يمسح المؤقت بعدها)
        let tmp = dir.appendingPathComponent(name + ".dl")
        try? FileManager.default.removeItem(at: tmp)
        do { try FileManager.default.moveItem(at: loc, to: tmp) } catch { send(["ev": "fail", "name": name, "err": "move"]); return }
        let ok = q.sync { self.commit(tmp, name, v) }
        let done: [String: Any] = ["ev": "done", "name": name, "v": v]
        let bad: [String: Any] = ["ev": "fail", "name": name, "err": "bad"]
        send(ok ? done : bad)
    }
    func urlSession(_ s: URLSession, task t: URLSessionTask, didCompleteWithError e: Error?) {
        lastProg.removeValue(forKey: t.taskIdentifier)
        if let e = e { send(["ev": "fail", "name": meta(t).0, "err": String(e.localizedDescription.prefix(80))]) }
    }
    func urlSessionDidFinishEvents(forBackgroundURLSession s: URLSession) {
        DispatchQueue.main.async { self.bgDone?(); self.bgDone = nil }
    }
}
'''
open(A, "w").write(s)
need = {"leave", "leftguard", "kcinstall", "wake", "base", "bgsess", "jfuncs", "jheal", "jarm", "jok", "jfail", "jfg", "jmgr"}
miss = need - set(ok)
print("::notice::1.14 patch: " + ",".join(ok) + (" MISSING " + ",".join(miss) if miss else ""))
if miss: sys.exit("::error::1.14 anchors missing")
