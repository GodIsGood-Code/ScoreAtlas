import Foundation
import Capacitor

// The page's way in to Transkun (window.Capacitor.Plugins.Transkun; notelisten.js uses it when present):
//   start()   loads the model (compiled once, then kept) and times one run: { seconds, loadSeconds, fft, build,
//             steps: [front end, network, decoding] seconds } (also written to the Xcode console)
//   push({ samples })  base64 16-bit little-endian mono samples at 44.1 kHz, appended to the last 16 s heard
//   listen()  runs Transkun on the last 16 s: { notes: [t, midi, dur, ...] (seconds from the clip's start),
//             end: samples pushed so far (the clip ends there), seconds: how long this took, steps (as start) }
//   reset()   forgets the sound (a new session)
@objc(TranskunPlugin)
public class TranskunPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TranskunPlugin"
    public let jsName = "Transkun"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "push", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reset", returnType: CAPPluginReturnPromise)
    ]

    private let engine = TranskunEngine()
    // looks run one at a time, away from the main thread; pushes only take the buffer's lock
    private let work = DispatchQueue(label: "com.atlas619.scoreatlas.transkun", qos: .userInitiated)

    @objc func start(_ call: CAPPluginCall) {
        let engine = self.engine
        work.async {
            do {
                let r = try engine.start()
                let s = r.steps
                NSLog("%@", "ScoreAtlas Transkun: loaded in \(String(format: "%.2f", r.loadSeconds)) s; one look \(String(format: "%.2f", r.seconds)) s (sound \(String(format: "%.2f", s.front)), network \(String(format: "%.2f", s.network)), notes \(String(format: "%.2f", s.decode))); FFT \(r.fft); \(TranskunEngine.build)")
                call.resolve(["seconds": r.seconds, "loadSeconds": r.loadSeconds, "fft": r.fft, "build": TranskunEngine.build,
                              "steps": [s.front, s.network, s.decode]])
            } catch {
                NSLog("%@", "ScoreAtlas Transkun couldn't load: \(error.localizedDescription)")
                call.reject("Transkun couldn't load: \(error.localizedDescription)")
            }
        }
    }

    @objc func push(_ call: CAPPluginCall) {
        guard let text = call.getString("samples"), let data = Data(base64Encoded: text) else {
            call.reject("No samples")
            return
        }
        engine.push(data)
        call.resolve()
    }

    @objc func listen(_ call: CAPPluginCall) {
        let engine = self.engine
        work.async {
            do {
                let r = try engine.listen()
                let s = r.steps
                call.resolve(["notes": r.notes, "end": r.end, "seconds": r.seconds, "steps": [s.front, s.network, s.decode]])
            } catch {
                NSLog("%@", "ScoreAtlas Transkun stopped: \(error.localizedDescription)")
                call.reject("Transkun stopped: \(error.localizedDescription)")
            }
        }
    }

    @objc func reset(_ call: CAPPluginCall) {
        engine.reset()
        call.resolve()
    }
}
