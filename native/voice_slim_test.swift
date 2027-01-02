import AVFoundation
// فحص: ملفات بنفس إعدادات المسجّل، نصغّرها ونتأكد إنها تنفتح بنفس الطول
func atoms(_ d: Data) -> String {
    let a = [UInt8](d); var i = 0; var r = ""
    while i + 8 <= a.count { let s = a[i..<(i + 4)].reduce(0) { ($0 << 8) | Int($1) }; r += String(a[(i + 4)..<(i + 8)].map { Character(UnicodeScalar($0)) }) + ":" + String(s) + " "; if s < 8 { break }; i += s }
    return r
}
let set: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 22050, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 24000]
var done = 0
func check(_ name: String, _ d: Data) {
    try! d.write(to: URL(fileURLWithPath: name + "-orig.m4a"))
    print("::notice::" + name + " " + atoms(d))
    guard let s = DalilSlim.run(d) else { print("::warning::" + name + " not slimmed"); return }
    guard let p0 = try? AVAudioPlayer(data: d), let p1 = try? AVAudioPlayer(data: s), abs(p0.duration - p1.duration) < 0.05 else { print("::error::" + name + " bad"); exit(1) }
    try! s.write(to: URL(fileURLWithPath: name + "-slim.m4a")); done += 1
    print("::notice::" + name + " ok " + String(d.count) + " > " + String(s.count) + " " + atoms(s) + String(p1.duration))
}
for f in CommandLine.arguments.dropFirst() {
    let src = try! AVAudioFile(forReading: URL(fileURLWithPath: f))
    let u = URL(fileURLWithPath: f + ".m4a")
    do {
        let out = try! AVAudioFile(forWriting: u, settings: set)
        let conv = AVAudioConverter(from: src.processingFormat, to: out.processingFormat)!
        let ib = AVAudioPCMBuffer(pcmFormat: src.processingFormat, frameCapacity: AVAudioFrameCount(src.length))!
        try! src.read(into: ib)
        let ob = AVAudioPCMBuffer(pcmFormat: out.processingFormat, frameCapacity: AVAudioFrameCount(Double(src.length) * 22050 / src.processingFormat.sampleRate) + 4096)!
        var fed = false; var e: NSError?
        conv.convert(to: ob, error: &e) { _, st in if fed { st.pointee = .endOfStream; return nil }; fed = true; st.pointee = .haveData; return ib }
        try! out.write(from: ob)
    }
    check(f, try! Data(contentsOf: u))
}
let ru = URL(fileURLWithPath: "rec.m4a")
if let r = try? AVAudioRecorder(url: ru, settings: set), r.record() {
    Thread.sleep(forTimeInterval: 2.2); r.stop()
    if let d = try? Data(contentsOf: ru), d.count > 200 { check("rec", d) } else { print("::warning::recorder empty") }
} else { print("::warning::no recorder on this machine") }
// ملفات خربانة: لازم nil بدون ما يطيح
for bad in [Data(), Data([1, 2, 3]), Data(repeating: 0, count: 500), Data(repeating: 255, count: 500)] { if DalilSlim.run(bad) != nil { print("::error::bad input accepted"); exit(1) } }
if let d = try? Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1] + ".m4a")) { for c in stride(from: 1, to: d.count, by: 997) { _ = DalilSlim.run(d.prefix(c)) } }
if done == 0 { print("::error::nothing slimmed"); exit(1) }
