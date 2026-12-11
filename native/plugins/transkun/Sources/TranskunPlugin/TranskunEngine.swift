import Foundation
import CoreML
import Accelerate

// Transkun 2.0 (MIT, Yujia Yan) on the iPad: the last 16 s of sound -> the notes in it. The same steps as
// engine/transkun.js (the reference the tests check): front end (frames, gain, 6 windows, power spectrum, mel, log)
// on the CPU, the network on Core ML (Neural Engine when it can), the interval scores in 32-bit and the decoder
// (semi-Markov Viterbi) on the CPU.
// The heavy loops go through Accelerate (vDSP, BLAS): plain Swift loops over arrays run many times slower in a build
// made from Xcode's Run button (no optimization), which made the first build on the owner's iPad "too slow".
final class TranskunEngine {
    static let fs = 44100, hop = 1024, win = 4096, frames = 691, mels = 229, windows = 6, bins = 2049
    static let keys = 88, dim = 256, lowest = 21, clip = 16 * 44100
    static let modelVersion = "transkun-1"
    #if DEBUG
    static let build = "test build"
    #else
    static let build = "release"
    #endif

    enum Failure: LocalizedError {
        case missing(String), output(String)
        var errorDescription: String? {
            switch self {
            case .missing(let what): return "\(what) is missing"
            case .output(let what): return "the model gave no \(what)"
            }
        }
    }

    // Seconds the last look spent on each step: the front end, the network, the scores and decoding
    struct Steps { var front = 0.0, network = 0.0, decode = 0.0 }

    private var model: MLModel?
    private var wins = [Float]()   // [6][4096]
    private var melFilters = [Float]()  // [2049][229]
    private var dist = [Float]()   // [691][691]: |e - b|, the interval scores' length factor
    private var ring = [Float](repeating: 0, count: TranskunEngine.clip)
    private var total = 0  // samples ever pushed
    private let lock = NSLock()
    private var fftSetup: FFTSetup?
    private var useVDSP = true
    private(set) var steps = Steps()

    // MARK: loading

    func start() throws -> (seconds: Double, loadSeconds: Double, fft: String, steps: Steps) {
        let t0 = CFAbsoluteTimeGetCurrent()
        if model == nil {
            try loadTables()
            fftSetup = vDSP_create_fftsetup(12, FFTRadix(kFFTRadix2))
            useVDSP = fftSetup != nil && vdspAgrees()
            let config = MLModelConfiguration()
            config.computeUnits = .all
            model = try MLModel(contentsOf: try compiledModel(), configuration: config)
        }
        let loaded = CFAbsoluteTimeGetCurrent()
        // two runs over silence: the first lets Core ML prepare the Neural Engine, the second tells the speed
        let quiet = [Float](repeating: 0, count: TranskunEngine.clip)
        _ = try notes(of: quiet)
        let t1 = CFAbsoluteTimeGetCurrent()
        _ = try notes(of: quiet)
        let t2 = CFAbsoluteTimeGetCurrent()
        return (t2 - t1, loaded - t0, useVDSP ? "vDSP" : "plain", steps)
    }

    private func loadTables() throws {
        guard let url = Bundle.module.url(forResource: "transkun-front", withExtension: "bin") else {
            throw Failure.missing("transkun-front.bin")
        }
        let data = try Data(contentsOf: url)
        let count = data.count / 4
        var all = [Float](repeating: 0, count: count)
        _ = all.withUnsafeMutableBytes { data.copyBytes(to: $0) }  // little-endian on every iPad
        let w = TranskunEngine.windows * TranskunEngine.win
        guard count == w + TranskunEngine.bins * TranskunEngine.mels else { throw Failure.missing("a whole transkun-front.bin") }
        wins = Array(all[0..<w])
        melFilters = Array(all[w...])
        let T = TranskunEngine.frames
        var d = [Float](repeating: 0, count: T * T)
        d.withUnsafeMutableBufferPointer { dp in
            for e in 0..<T {
                for b in 0..<T { dp[e * T + b] = Float(abs(e - b)) }
            }
        }
        dist = d
    }

    // The model compiled for this device once, then kept in Application Support
    private func compiledModel() throws -> URL {
        let fm = FileManager.default
        let dir = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let kept = dir.appendingPathComponent(TranskunEngine.modelVersion + ".mlmodelc")
        if fm.fileExists(atPath: kept.path) { return kept }
        guard let source = Bundle.module.url(forResource: "transkun", withExtension: "mlpackage") else {
            throw Failure.missing("transkun.mlpackage")
        }
        let compiled = try MLModel.compileModel(at: source)
        try? fm.removeItem(at: kept)
        do { try fm.moveItem(at: compiled, to: kept) } catch { try fm.copyItem(at: compiled, to: kept) }
        return kept
    }

    // MARK: sound

    func push(_ data: Data) {
        let n = data.count / 2
        if n == 0 { return }
        var ints = [Int16](repeating: 0, count: n)
        _ = ints.withUnsafeMutableBytes { data.copyBytes(to: $0) }  // little-endian on every iPad
        var fresh = [Float](repeating: 0, count: n)
        var scale: Float = 1 / 32768
        fresh.withUnsafeMutableBufferPointer { fp in
            vDSP_vflt16(ints, 1, fp.baseAddress!, 1, vDSP_Length(n))
            vDSP_vsmul(fp.baseAddress!, 1, &scale, fp.baseAddress!, 1, vDSP_Length(n))
        }
        lock.lock()
        defer { lock.unlock() }
        let N = TranskunEngine.clip
        let skip = max(0, n - N)  // only the last 16 s can matter
        ring.withUnsafeMutableBufferPointer { rp in
            fresh.withUnsafeBufferPointer { fp in
                var i = skip
                while i < n {
                    let at = (total + i) % N, run = min(N - at, n - i)
                    (rp.baseAddress! + at).update(from: fp.baseAddress! + i, count: run)
                    i += run
                }
            }
        }
        total += n
    }

    func reset() {
        lock.lock()
        defer { lock.unlock() }
        ring.withUnsafeMutableBufferPointer { rp in rp.baseAddress!.update(repeating: 0, count: rp.count) }
        total = 0
    }

    // The last 16 s, oldest first (silence before the first sample), and the sample count at its end
    private func snapshot() -> ([Float], Int) {
        lock.lock()
        defer { lock.unlock() }
        let n = TranskunEngine.clip
        var out = [Float](repeating: 0, count: n)
        let start = total - n
        out.withUnsafeMutableBufferPointer { op in
            ring.withUnsafeBufferPointer { rp in
                var k = max(start, 0)
                while k < total {
                    let at = k % n, run = min(n - at, total - k)
                    (op.baseAddress! + (k - start)).update(from: rp.baseAddress! + at, count: run)
                    k += run
                }
            }
        }
        return (out, total)
    }

    func listen() throws -> (notes: [Double], end: Int, seconds: Double, steps: Steps) {
        let t0 = CFAbsoluteTimeGetCurrent()
        let (samples, end) = snapshot()
        let found = try notes(of: samples)
        return (found, end, CFAbsoluteTimeGetCurrent() - t0, steps)
    }

    // MARK: the steps

    // [t, midi, dur, t, midi, dur, ...]: seconds from the clip's start; notes already sounding at its start left out
    private func notes(of samples: [Float]) throws -> [Double] {
        guard let model = model else { throw Failure.missing("the model") }
        let T = TranskunEngine.frames, D = TranskunEngine.dim, K = TranskunEngine.keys
        let t0 = CFAbsoluteTimeGetCurrent()
        let feat = features(samples)
        let input = try MLMultiArray(shape: [1, NSNumber(value: T), NSNumber(value: TranskunEngine.mels), NSNumber(value: TranskunEngine.windows)], dataType: .float32)
        let ptr = input.dataPointer.bindMemory(to: Float.self, capacity: feat.count)
        feat.withUnsafeBufferPointer { ptr.update(from: $0.baseAddress!, count: feat.count) }
        let t1 = CFAbsoluteTimeGetCurrent()
        let out = try model.prediction(from: try MLDictionaryFeatureProvider(dictionary: ["mel": MLFeatureValue(multiArray: input)]))
        guard let qa = out.featureValue(for: "q")?.multiArrayValue else { throw Failure.output("q") }
        guard let ka = out.featureValue(for: "k")?.multiArrayValue else { throw Failure.output("k") }
        guard let da = out.featureValue(for: "diag")?.multiArrayValue else { throw Failure.output("diag") }
        let t2 = CFAbsoluteTimeGetCurrent()
        let q = flat(qa), k = flat(ka), diag = flat(da)
        guard q.count == K * T * D, k.count == K * T * D, diag.count == K * T else { throw Failure.output("scores of the right size") }
        let frameSeconds = Double(TranskunEngine.hop) / Double(TranskunEngine.fs)
        var found = [Double]()
        var S = [Float](repeating: 0, count: T * T)
        for key in 0..<K {
            // S[e][b] = q_e . k_b * |e - b| (+ diag on e = b)
            q.withUnsafeBufferPointer { qp in
                k.withUnsafeBufferPointer { kp in
                    diag.withUnsafeBufferPointer { gp in
                        dist.withUnsafeBufferPointer { dp in
                            S.withUnsafeMutableBufferPointer { sp in
                                let s = sp.baseAddress!
                                cblas_sgemm(CblasRowMajor, CblasNoTrans, CblasTrans, Int32(T), Int32(T), Int32(D), 1,
                                            qp.baseAddress! + key * T * D, Int32(D), kp.baseAddress! + key * T * D, Int32(D),
                                            0, s, Int32(T))
                                vDSP_vmul(s, 1, dp.baseAddress!, 1, s, 1, vDSP_Length(T * T))
                                vDSP_vadd(s, T + 1, gp.baseAddress! + key * T, 1, s, T + 1, vDSP_Length(T))
                            }
                        }
                    }
                }
            }
            for (b, e) in TranskunEngine.viterbi(S, T) where b > 0 {
                found.append(Double(b) * frameSeconds)
                found.append(Double(TranskunEngine.lowest + key))
                found.append(Double(max(e - b, 1)) * frameSeconds)
            }
        }
        steps = Steps(front: t1 - t0, network: t2 - t1, decode: CFAbsoluteTimeGetCurrent() - t2)
        return found
    }

    // An MLMultiArray as plain Float32 values in C order, whatever its strides and type
    private func flat(_ a: MLMultiArray) -> [Float] {
        let shape = a.shape.map { $0.intValue }, strides = a.strides.map { $0.intValue }
        let n = shape.reduce(1, *)
        var out = [Float](repeating: 0, count: n)
        var contiguous = true, expect = 1
        for d in stride(from: shape.count - 1, through: 0, by: -1) {
            if shape[d] > 1 && strides[d] != expect { contiguous = false }
            expect *= shape[d]
        }
        if a.dataType == .float32 && contiguous {
            let p = a.dataPointer.bindMemory(to: Float.self, capacity: n)
            out.withUnsafeMutableBufferPointer { $0.baseAddress!.update(from: p, count: n) }
            return out
        }
        var index = [Int](repeating: 0, count: shape.count)
        for i in 0..<n {
            var rest = i
            for d in stride(from: shape.count - 1, through: 0, by: -1) { index[d] = rest % shape[d]; rest /= shape[d] }
            out[i] = a[index.map { NSNumber(value: $0) }].floatValue
        }
        return out
    }

    // The network's input: [frame][band][window], as features() in engine/transkun.js
    private func features(_ x: [Float]) -> [Float] {
        let T = TranskunEngine.frames, W = TranskunEngine.win, H = TranskunEngine.hop, B = TranskunEngine.bins
        let M = TranskunEngine.mels, NW = TranskunEngine.windows, half = W / 2
        let count = x.count
        // the mean and spread of every frame's samples together (a sample counts once for each frame it falls in;
        // the padding outside the clip doesn't count)
        var xd = [Double](repeating: 0, count: count)
        var sum = 0.0, sum2 = 0.0
        xd.withUnsafeMutableBufferPointer { dp in
            let d = dp.baseAddress!
            x.withUnsafeBufferPointer { vDSP_vspdp($0.baseAddress!, 1, d, 1, vDSP_Length(count)) }
            for f in 0..<T {
                let lo = max(0, f * H - half), hi = min(count, f * H - half + W)
                if hi > lo {
                    var s = 0.0, s2 = 0.0
                    vDSP_sveD(d + lo, 1, &s, vDSP_Length(hi - lo))
                    vDSP_svesqD(d + lo, 1, &s2, vDSP_Length(hi - lo))
                    sum += s
                    sum2 += s2
                }
            }
        }
        let n = Double(T * W), mean = sum / n
        let std = (max(0, (sum2 - n * mean * mean) / (n - 1))).squareRoot()
        let scale = 1 / (std + 1e-8)
        // the gained clip with its padding (the reference pads with zeros, then gains: (0 - mean) * scale), starting
        // half a window before the clip
        let L = (T - 1) * H + W
        var padded = [Float](repeating: Float((0 - mean) * scale), count: L)
        xd.withUnsafeMutableBufferPointer { dp in
            let d = dp.baseAddress!
            var negMean = -mean, sc = scale
            vDSP_vsaddD(d, 1, &negMean, d, 1, vDSP_Length(count))
            vDSP_vsmulD(d, 1, &sc, d, 1, vDSP_Length(count))
            padded.withUnsafeMutableBufferPointer { pp in
                vDSP_vdpsp(d, 1, pp.baseAddress! + half, 1, vDSP_Length(min(count, L - half)))
            }
        }
        // power spectra, rows (frame, window)
        var power = [Float](repeating: 0, count: T * NW * B)
        var buf = [Float](repeating: 0, count: W)
        var re = [Float](repeating: 0, count: W / 2), im = [Float](repeating: 0, count: W / 2)
        var spec = [Float](repeating: 0, count: B)
        padded.withUnsafeBufferPointer { xp in
            wins.withUnsafeBufferPointer { wp in
                power.withUnsafeMutableBufferPointer { op in
                    buf.withUnsafeMutableBufferPointer { bp in
                        re.withUnsafeMutableBufferPointer { rp in
                            im.withUnsafeMutableBufferPointer { ip in
                                for f in 0..<T {
                                    for w in 0..<NW {
                                        vDSP_vmul(xp.baseAddress! + f * H, 1, wp.baseAddress! + w * W, 1, bp.baseAddress!, 1, vDSP_Length(W))
                                        let row = op.baseAddress! + (f * NW + w) * B
                                        if useVDSP, let setup = fftSetup {
                                            TranskunEngine.fftPower(setup, bp.baseAddress!, rp.baseAddress!, ip.baseAddress!, row)
                                        } else {
                                            plainPower(Array(bp), &spec)
                                            spec.withUnsafeBufferPointer { row.update(from: $0.baseAddress!, count: B) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        // mel = power . filters / 4096 (the orthonormal FFT's scaling)
        var mel = [Float](repeating: 0, count: T * NW * M)
        power.withUnsafeBufferPointer { pp in
            melFilters.withUnsafeBufferPointer { mp in
                mel.withUnsafeMutableBufferPointer { op in
                    cblas_sgemm(CblasRowMajor, CblasNoTrans, CblasNoTrans, Int32(T * NW), Int32(M), Int32(B),
                                1 / Float(W), pp.baseAddress!, Int32(B), mp.baseAddress!, Int32(M), 0, op.baseAddress!, Int32(M))
                }
            }
        }
        let eps = 1e-5, logEps = log(eps)
        var out = [Float](repeating: 0, count: T * M * NW)
        mel.withUnsafeBufferPointer { mp in
            out.withUnsafeMutableBufferPointer { op in
                let m = mp.baseAddress!, o = op.baseAddress!
                for f in 0..<T {
                    for w in 0..<NW {
                        for b in 0..<M {
                            let v = Double(m[(f * NW + w) * M + b])
                            o[(f * M + b) * NW + w] = Float((log(v + eps) - logEps) / -logEps)
                        }
                    }
                }
            }
        }
        return out
    }

    // vDSP's real FFT of 4096 samples -> |X[k]|^2 for k = 0 ... 2048 (unscaled DFT) in out. The input is packed as
    // 2048 complex pairs (even, odd); the output is twice the DFT, with the Nyquist bin's real part in imagp[0].
    static func fftPower(_ setup: FFTSetup, _ x: UnsafePointer<Float>, _ re: UnsafeMutablePointer<Float>,
                         _ im: UnsafeMutablePointer<Float>, _ out: UnsafeMutablePointer<Float>) {
        let n2 = TranskunEngine.win / 2
        var split = DSPSplitComplex(realp: re, imagp: im)
        x.withMemoryRebound(to: DSPComplex.self, capacity: n2) { vDSP_ctoz($0, 2, &split, 1, vDSP_Length(n2)) }
        vDSP_fft_zrip(setup, &split, 1, 12, FFTDirection(FFT_FORWARD))
        let r0 = re[0], nyquist = im[0]
        vDSP_zvmags(&split, 1, out, 1, vDSP_Length(n2))  // re^2 + im^2
        var quarter: Float = 0.25
        vDSP_vsmul(out, 1, &quarter, out, 1, vDSP_Length(n2))
        out[0] = (r0 / 2) * (r0 / 2)
        out[n2] = (nyquist / 2) * (nyquist / 2)
    }

    private func vdspPower(_ setup: FFTSetup, _ input: [Float], _ out: inout [Float]) {
        let n2 = TranskunEngine.win / 2
        var re = [Float](repeating: 0, count: n2), im = [Float](repeating: 0, count: n2)
        input.withUnsafeBufferPointer { xp in
            re.withUnsafeMutableBufferPointer { rp in
                im.withUnsafeMutableBufferPointer { ip in
                    out.withUnsafeMutableBufferPointer { op in
                        TranskunEngine.fftPower(setup, xp.baseAddress!, rp.baseAddress!, ip.baseAddress!, op.baseAddress!)
                    }
                }
            }
        }
    }

    // A plain radix-2 FFT (engine/fft.js), used if vDSP ever disagrees with it
    private func plainPower(_ input: [Float], _ out: inout [Float]) {
        let n = TranskunEngine.win
        var re = [Double](repeating: 0, count: n), im = [Double](repeating: 0, count: n)
        var j = 0
        for i in 0..<n {
            re[j] = Double(input[i])
            var bit = n >> 1
            while bit > 0 && (j & bit) != 0 { j ^= bit; bit >>= 1 }
            j |= bit
        }
        var len = 2
        while len <= n {
            let ang = -2 * Double.pi / Double(len)
            for start in stride(from: 0, to: n, by: len) {
                for k in 0..<(len / 2) {
                    let c = cos(ang * Double(k)), s = sin(ang * Double(k))
                    let a = start + k, b = a + len / 2
                    let tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c
                    re[b] = re[a] - tr; im[b] = im[a] - ti
                    re[a] += tr; im[a] += ti
                }
            }
            len <<= 1
        }
        for k in 0...(n / 2) { out[k] = Float(re[k] * re[k] + im[k] * im[k]) }
    }

    // Checks vDSP against a direct DFT at a few bins of a test frame
    private func vdspAgrees() -> Bool {
        guard let setup = fftSetup else { return false }
        let n = TranskunEngine.win
        var x = [Float](repeating: 0, count: n)
        for i in 0..<n { x[i] = Float(sin(Double(i) * 0.37) + 0.5 * cos(Double(i) * 1.91) + 0.25 * Double((i * 7919) % 13) / 13) }
        var fast = [Float](repeating: 0, count: TranskunEngine.bins)
        vdspPower(setup, x, &fast)
        for k in [0, 1, 7, 100, 241, 1000, 1245, 2047, 2048] {
            var r = 0.0, i = 0.0
            for t in 0..<n {
                let a = -2 * Double.pi * Double(k) * Double(t) / Double(n)
                r += Double(x[t]) * cos(a); i += Double(x[t]) * sin(a)
            }
            let exact = r * r + i * i
            if abs(Double(fast[k]) - exact) > 1e-3 * max(exact, 1) { return false }
        }
        return true
    }

    // The best set of non-overlapping intervals for one key (viterbi in engine/transkun.js). For each end i, the
    // best start b < i is found with vDSP over the whole row: the first b with the largest v[b] + S[i][b], taken
    // only if it beats v[i - 1] (the same choice as the reference's loop).
    static func viterbi(_ S: [Float], _ T: Int) -> [(Int, Int)] {
        var v = [Double](repeating: 0, count: T), ptr = [Int](repeating: -1, count: T)
        var tmp = [Double](repeating: 0, count: T)
        let s00 = Double(S[0])
        v[0] = s00 > 0 ? s00 : 0
        S.withUnsafeBufferPointer { sp in
            v.withUnsafeMutableBufferPointer { vp in
                ptr.withUnsafeMutableBufferPointer { pp in
                    tmp.withUnsafeMutableBufferPointer { tp in
                        let s = sp.baseAddress!, vb = vp.baseAddress!, t = tp.baseAddress!
                        for i in 1..<T {
                            let row = i * T, n = vDSP_Length(i)
                            vDSP_vspdp(s + row, 1, t, 1, n)
                            vDSP_vaddD(vb, 1, t, 1, t, 1, n)
                            var top = 0.0
                            var at: vDSP_Length = 0
                            vDSP_maxviD(t, 1, &top, &at, n)
                            var best = vb[i - 1], sel = -1
                            if top > best { best = top; sel = Int(at) }
                            pp[i] = sel
                            let d = Double(s[row + i])
                            vb[i] = best + (d > 0 ? d : 0)
                        }
                    }
                }
            }
        }
        var out = [(Int, Int)]()
        var j = T - 1
        while j > 0 {
            let sel = ptr[j]
            if S[j * T + j] > 0 { out.append((j, j)) }
            if sel < 0 { j -= 1 } else { out.append((sel, j)); j = sel }
        }
        if s00 > 0 { out.append((0, 0)) }
        return out.reversed()
    }
}
