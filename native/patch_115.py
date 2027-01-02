# آيفون 1.15 (1 يناير 2027). يشتغل بعد patch_114.py من مجلد native.
# اللاسلكي: كان يقول للصفحة «يسجّل» مع بداية الإرسال، قبل ما يبدأ التسجيل فعلاً (ينتظر didActivate).
# لو رفع إصبعه قبلها (أو النظام ما فعّل الصوت) ما ينسجل شي والتطبيق يسكت ← «جارٍ الإرسال» يعلق والرسالة تضيع.
#  (1) «rec» ينرسل بعد ما ينجح record() بس
#  (2) انتهى الإرسال بدون تسجيل ← «norec» بدل «end» (الصفحة القديمة تتجاهله، ومهلتها 2.5 ث تفك الزر وتعيد المحاولة)
#  (3) الرفع بدون غرفة ← upload_fail بدل السكوت
#  (4) تغيّرت الغرفة ← عداد محاولات الدخول للقناة يبدأ من جديد
#  (5) 2 يناير: الشبكة انقطعت وقت الرفع ← نعيد لحالنا خلال 60 ث (اتصال جديد)، وما تتكرر عند الثاني: لو السيرفر يقول خطأ نسأله هل وصلت
#      أول محاولة: sent / upload_fail مثل قبل. بعدها: upretry ثم sent2 / upload_fail2. والتطبيق مو مفتوح وفشلت ← تنبيه بالجوال
#  (6) الصفحة أكدت إن صوت الرسالة بدأ فعلاً (heardweb) ← ما نعيدها. «played» ينرسل قبل الصوت فما نعتمد عليه
#  (7) ملف أصغر (voice_slim.swift) ولو ما انفتح ينرسل الأصلي
#  (8) nd_slow: التشغيل تأخر >5 ث ← كم من التحميل وكم من الصوت
import sys, re
A = "ios/App/App/AppDelegate.swift"
s = open(A).read()
if "DALIL_115" in s: sys.exit(0)
ok = []
def one(tag, old, new):
    global s
    if s.count(old) == 1:
        s = s.replace(old, new, 1); ok.append(tag)
one("begin", 'self.transmitting = true; self.evt("rec"); if self.sessionOn', 'self.transmitting = true; self.txAt = Date(); if self.sessionOn')
one("end", 'self.transmitting = false; self.evt("end"); self.stopRec() }', '''self.transmitting = false
                  if self.recorder != nil { self.evt("end"); self.stopRec() }
                  else {
                      let ms = Int(Date().timeIntervalSince(self.txAt) * 1000)
                      self.nd("norec", "", "ms" + String(ms)); self.evt("norec", "{\\"ms\\":" + String(ms) + "}")
                  } }''')
one("rec", 'recStart = Date(); recorder?.record()\n', '''recStart = Date()
                  if recorder?.record() == true { evt("rec") } else { recorder = nil; try? FileManager.default.removeItem(at: url); nd("recfail") }
''')
one("var", "private var txRetried = false\n", "private var txRetried = false\n              private var txAt = Date()   // DALIL_115\n")
one("upload", 'guard let ep = endpoint("voice") else { return }', 'guard let ep = endpoint("voice") else { evt("upload_fail"); return }')
one("join", 'let oldMember = room?["member_id"] as? String\n', '''let oldMember = room?["member_id"] as? String
                  if (room?["room_id"] as? String) != (r?["room_id"] as? String) { joinTry = 0 }
''')
# (5)
m = re.search(r'// نرجّع نتيجة الرفع للصفحة حتى تظهر الرسالة عند المرسل نفسه\n.*?\}\.resume\(\)\n', s, re.S)
if m and 'self.evt("upload_fail")' in m.group(0) and len(m.group(0)) < 1400:
    s = s[:m.start()] + 'startVoice(req, vid)\n' + s[m.end():]; ok.append("retry")
one("retryfn", "private func upload(_ data: Data, _ dur: Double, _ vid: String) {", '''private final class VoiceJob {
                  let req: URLRequest; let check: URLRequest?; let id: String; let room: String; let t0 = Date()
                  var n = 0; var done = false; var bg: UIBackgroundTaskIdentifier = .invalid
                  init(_ r: URLRequest, _ c: URLRequest?, _ i: String, _ rm: String) { req = r; check = c; id = i; room = rm }
              }
              private func voiceJson(_ v: Any?) -> String? {
                  guard let v = v as? [String: Any], let d = try? JSONSerialization.data(withJSONObject: v) else { return nil }
                  return String(data: d, encoding: .utf8)
              }
              private func startVoice(_ req: URLRequest, _ vid: String) {
                  var r = req; r.timeoutInterval = 15
                  var c: URLRequest?
                  if let ep = endpoint("state") {
                      var q = URLRequest(url: ep.0); q.httpMethod = "POST"; q.timeoutInterval = 10
                      q.setValue("application/json", forHTTPHeaderField: "content-type"); q.setValue(ep.1, forHTTPHeaderField: "apikey")
                      q.httpBody = try? JSONSerialization.data(withJSONObject: ep.2); c = q
                  }
                  let j = VoiceJob(r, c, vid, (room?["room_id"] as? String) ?? "")
                  j.bg = UIApplication.shared.beginBackgroundTask { self.endVoice(j, nil, "bg") }
                  tryVoice(j)
              }
              private func tryVoice(_ j: VoiceJob) {
                  guard !j.done else { return }
                  j.n += 1
                  let first = j.n == 1
                  let ses = first ? URLSession.shared : URLSession(configuration: .ephemeral)
                  ses.dataTask(with: j.req) { d, resp, _ in
                      DispatchQueue.main.async {
                          guard !j.done else { return }
                          if let d = d, let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let v = self.voiceJson(o["voice"]) { self.endVoice(j, v, ""); return }
                          let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                          if code >= 400 && code < 500 && code != 408 && code != 429 { self.endVoice(j, nil, "http" + String(code)); return }
                          if code > 0 && !first { self.checkVoice(j) } else { self.againVoice(j, "c" + String(code)) }
                      }
                  }.resume()
                  if !first { ses.finishTasksAndInvalidate() }
              }
              // السيرفر رجّع خطأ بمحاولة ثانية: ممكن الأولى وصلت وما وصلنا ردها ← نشيك بدل ما نقول «ما انرسلت»
              private func checkVoice(_ j: VoiceJob) {
                  guard let c = j.check else { againVoice(j, "nocheck"); return }
                  let ses = URLSession(configuration: .ephemeral)
                  ses.dataTask(with: c) { d, _, _ in
                      DispatchQueue.main.async {
                          guard !j.done else { return }
                          if let d = d, let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let l = o["voice"] as? [[String: Any]],
                             let v = self.voiceJson(l.first { ($0["id"] as? String) == j.id }) { self.endVoice(j, v, "") }
                          else { self.againVoice(j, "srv") }
                      }
                  }.resume()
                  ses.finishTasksAndInvalidate()
              }
              private func againVoice(_ j: VoiceJob, _ why: String) {
                  let delays: [Double] = [1, 3, 6, 10, 15, 15]
                  let d = delays[min(j.n - 1, delays.count - 1)]
                  if Date().timeIntervalSince(j.t0) + d > 60 { endVoice(j, nil, why); return }
                  if j.n == 1 { evt("upretry") }
                  DispatchQueue.main.asyncAfter(deadline: .now() + d) { self.tryVoice(j) }
              }
              private func endVoice(_ j: VoiceJob, _ v: String?, _ why: String) {
                  guard !j.done else { return }
                  j.done = true
                  let ms = String(Int(Date().timeIntervalSince(j.t0) * 1000)), n = String(j.n)
                  if let v = v {
                      evt(j.n == 1 ? "sent" : "sent2", v); upDone.insert(j.id); flushText(j.id)
                      if j.n > 1 { nd("upok", j.id, "n" + n + " ms" + ms) }
                  } else {
                      evt(j.n == 1 ? "upload_fail" : "upload_fail2"); nd("upfail", j.id, why + " n" + n + " ms" + ms)
                      if !active, !j.room.isEmpty, (room?["room_id"] as? String) == j.room {
                          let c = UNMutableNotificationContent()
                          c.title = "ما انرسلت رسالتك الصوتية"; c.body = "الشبكة ضعيفة. أرسلها مرة ثانية."; c.sound = .default
                          UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "dalil-voice-fail", content: c, trigger: nil))
                      }
                  }
                  if j.bg != .invalid { UIApplication.shared.endBackgroundTask(j.bg); j.bg = .invalid }
              }
              private func upload(_ data: Data, _ dur: Double, _ vid: String) {''')
if "import UserNotifications" not in s: s = s.replace("import UIKit", "import UIKit\nimport UserNotifications", 1)
# (6)
one("heardvar", "private var webPlayed: [String] = []\n", '''private var webPlayed: [String] = []
              private var webHeard: [String] = []
              private var skipHold = false
              func markWebHeard(_ id: String) { webHeard.append(id); if webHeard.count > 50 { webHeard.removeFirst() } }
              private var webEnded = ""
              // الصفحة لسه تشغّل رسالة تخطيناها ← ننتظرها تخلص (loading يوقف اللي بعدها والصمام)، عشان ما يطلع صوتين ولا ينقطع صوتها
              func webDone(_ id: String) { if !id.isEmpty { webEnded = id }; if skipHold { skipHold = false; loading = false; playNext() } }
''')
one("heardcmd", '} else if cmd == "openSettings" {', '''} else if cmd == "heardweb" {
                          if #available(iOS 16.0, *), let id = b["id"] as? String { DalilPTT.shared.markWebHeard(id) }
                      } else if cmd == "webdone" {
                          if #available(iOS 16.0, *) { DalilPTT.shared.webDone((b["id"] as? String) ?? "") }
                      } else if cmd == "openSettings" {''')
one("skip", 'guard let d = d else { self.pev("nfail", vid, "download")', '''if self.webHeard.contains(vid) {
                              self.nd("skipweb", vid); self.arrived[vid] = nil
                              if self.webEnded == vid { self.playNext() }
                              else { self.skipHold = true; self.loading = true; DispatchQueue.main.asyncAfter(deadline: .now() + 25) { self.webDone("") } }
                              return
                          }
                          if let t = self.arrived[vid], t.1 == nil { self.arrived[vid] = (t.0, Date()) }
                          guard let d = d else { self.pev("nfail", vid, "download")''')
# (7)
one("slim", "upload(data, dur, vid)\n", '''var out = data
                  if let sm = DalilSlim.run(data), let p0 = try? AVAudioPlayer(data: data), let p1 = try? AVAudioPlayer(data: sm), abs(p0.duration - p1.duration) < 0.05, p1.duration > 0.2 { out = sm }
                  if !slimLogged { slimLogged = true; nd("slim", "", String(data.count) + ">" + String(out.count)) }
                  upload(out, dur, vid)
''')
s = s.rstrip() + "\n\n" + open("voice_slim.swift").read().replace("import Foundation\n", "", 1)
# (8)
one("slowvar", "private var playingId = \"\"\n", '''private var playingId = ""
              private var slimLogged = false
              // وقت وصول الرسالة، ووقت جهوز ملفها
              private var arrived: [String: (Date, Date?)] = [:]
''')
one("slowin", 'DispatchQueue.main.async { self.pev("nstart", vid) }', 'DispatchQueue.main.async { self.pev("nstart", vid); if self.arrived.count > 30 { self.arrived.removeAll() }; if self.queue.isEmpty && self.player == nil { self.arrived[vid] = (Date(), nil) } }')
one("slowpre", "if let d = d { self.pre[u] = d; if self.player == nil", "if let d = d { self.pre[u] = d; if let t = self.arrived[vid], t.1 == nil { self.arrived[vid] = (t.0, Date()) }; if self.player == nil")
one("slowout", 'if ok { self.pev("nplay", vid) }', '''if ok {
                              self.pev("nplay", vid)
                              if let t = self.arrived.removeValue(forKey: vid) {
                                  let tot = Date().timeIntervalSince(t.0), dl = (t.1 ?? Date()).timeIntervalSince(t.0)
                                  if tot > 5 { self.nd("slow", vid, "t" + String(Int(tot * 1000)) + " dl" + String(Int(dl * 1000))) }
                              }
                          }''')
open(A, "w").write(s)
miss = {"begin", "end", "rec", "var", "upload", "join", "retry", "retryfn", "heardvar", "heardcmd", "skip", "slim", "slowvar", "slowin", "slowpre", "slowout"} - set(ok)
print("::notice::1.15 patch: " + ",".join(ok) + (" MISSING " + ",".join(miss) if miss else ""))
if miss: sys.exit("::error::1.15 anchors missing")
