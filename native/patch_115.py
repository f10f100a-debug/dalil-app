# آيفون 1.15 (1 يناير 2027). يشتغل بعد patch_114.py من مجلد native.
# اللاسلكي: كان يقول للصفحة «يسجّل» مع بداية الإرسال، قبل ما يبدأ التسجيل فعلاً (ينتظر didActivate).
# لو رفع إصبعه قبلها (أو النظام ما فعّل الصوت) ما ينسجل شي والتطبيق يسكت ← «جارٍ الإرسال» يعلق والرسالة تضيع.
#  (1) «rec» ينرسل بعد ما ينجح record() بس
#  (2) انتهى الإرسال بدون تسجيل ← «norec» بدل «end» (الصفحة القديمة تتجاهله، ومهلتها 2.5 ث تفك الزر وتعيد المحاولة)
#  (3) الرفع بدون غرفة ← upload_fail بدل السكوت
#  (4) تغيّرت الغرفة ← عداد محاولات الدخول للقناة يبدأ من جديد
import sys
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
open(A, "w").write(s)
miss = {"begin", "end", "rec", "var", "upload", "join"} - set(ok)
print("::notice::1.15 patch: " + ",".join(ok) + (" MISSING " + ",".join(miss) if miss else ""))
if miss: sys.exit("::error::1.15 anchors missing")
