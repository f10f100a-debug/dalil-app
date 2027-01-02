import Foundation
// 1.15: ملف الصوت من المسجّل فيه ~30 كيلو حشو فاضي (free). نشيله ونعدّل عناوين القطع — الصوت نفسه ما يتغيّر.
// أي شي غير متوقع = nil والأصلي ينرسل.
enum DalilSlim {
    static func run(_ d: Data) -> Data? {
        let a = [UInt8](d), n = a.count
        func u32(_ i: Int) -> Int { (Int(a[i]) << 24) | (Int(a[i + 1]) << 16) | (Int(a[i + 2]) << 8) | Int(a[i + 3]) }
        func typ(_ i: Int) -> String { String(a[(i + 4)..<(i + 8)].map { Character(UnicodeScalar($0)) }) }
        func boxes(_ from: Int, _ to: Int) -> [(String, Int, Int)]? {
            var i = from; var r: [(String, Int, Int)] = []
            while i + 8 <= to {
                let s = u32(i)
                guard s >= 8, i + s <= to else { return nil }
                r.append((typ(i), i, s)); i += s
            }
            return i == to ? r : nil
        }
        guard n > 64, let top = boxes(0, n), top.first?.0 == "ftyp" else { return nil }
        guard top.filter({ $0.0 == "mdat" }).count == 1, top.filter({ $0.0 == "moov" }).count == 1,
              top.allSatisfy({ ["ftyp", "mdat", "moov", "free", "skip", "wide"].contains($0.0) }) else { return nil }
        let pad: Set<String> = ["free", "skip", "wide"]
        let freed = top.filter { pad.contains($0.0) }.reduce(0) { $0 + $1.2 }
        guard freed > 1000, let md = top.first(where: { $0.0 == "mdat" }), let mv = top.first(where: { $0.0 == "moov" }) else { return nil }
        let shift = top.filter { pad.contains($0.0) && $0.1 < md.1 }.reduce(0) { $0 + $1.2 }
        var b = a, tables = 0
        func walk(_ from: Int, _ to: Int) -> Bool {
            guard let bx = boxes(from, to) else { return false }
            for (t, o, s) in bx {
                if ["trak", "mdia", "minf", "stbl"].contains(t) { if !walk(o + 8, o + s) { return false } }
                else if t == "co64" { return false }
                else if t == "stco" {
                    guard s >= 16 else { return false }
                    let c = u32(o + 12)
                    guard c >= 0, 16 + c * 4 <= s else { return false }
                    for k in 0..<c {
                        let p = o + 16 + k * 4, v = u32(p)
                        guard v >= md.1 + 8, v < md.1 + md.2 else { return false }
                        let w = v - shift
                        b[p] = UInt8((w >> 24) & 255); b[p + 1] = UInt8((w >> 16) & 255); b[p + 2] = UInt8((w >> 8) & 255); b[p + 3] = UInt8(w & 255)
                    }
                    tables += 1
                }
            }
            return true
        }
        guard walk(mv.1 + 8, mv.1 + mv.2), tables == 1 else { return nil }
        var out = Data(capacity: n - freed)
        for (t, o, s) in top where !pad.contains(t) { out.append(contentsOf: b[o..<(o + s)]) }
        return out
    }
}
