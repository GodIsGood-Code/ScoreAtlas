# Transkun 2.0's network for the iPad app's note listening (option 1; see
# docs/superpowers/specs/2026-12-11-transkun-on-ipad-design.md). Transkun is MIT-licensed (Yujia Yan).
#
#   python3 -m venv venv && venv/bin/pip install transkun coremltools soundfile soxr
#   venv/bin/python3 tools/transkun_export.py OUTDIR
#
# Writes into OUTDIR:
#   transkun.mlpackage   Core ML (ML program, 16-bit): input "mel" [1, 691, 229, 6] (frames, mel bands, windows),
#                        outputs "q", "k" [88, 691, 256] and "diag" [88, 691] for the 88 keys (A0..C8)
#   transkun-front.bin   float32 little-endian: the 6 analysis windows [6][4096], then the mel filters [2049][229]
# and prints the features of a test signal at a few places (tests/transkun-unit.js checks engine/transkun.js's front
# end against them). The front end (framing, gain normalization, windows, FFT, mel, log) runs on the iPad's CPU
# (Core ML would turn the FFT into a 4096 x 4098 matrix product); the interval scores S = q.k x |end - begin| + diag
# are formed in 32-bit on the CPU too (they reach 5e4, past 16-bit's range).
import sys, os, math, types, json, numpy as np, torch, moduleconf, pkg_resources
import transkun.LayersTransformer as LT

torch.set_grad_enabled(False)
w = pkg_resources.resource_filename("transkun", "pretrained/2.0.pt")
c = pkg_resources.resource_filename("transkun", "pretrained/2.0.conf")
cm = moduleconf.parseFromFile(c)
model = cm["Model"].module.TransKun(conf=cm["Model"].config)
ck = torch.load(w, map_location="cpu")
model.load_state_dict(ck.get("best_state_dict", ck.get("state_dict")), strict=False)
model.eval()
model.backbone.useGradientCheckpoint = False
FS, HOP, WIN = model.fs, model.hopSize, model.windowSize
T, MELS, NWIN = 691, 229, 6
N = 16 * FS


def sdpa(q, k, v):  # attention written out (the converters want 4-D attention; Transkun's is 5-D)
    a = torch.softmax(torch.matmul(q, k.transpose(-1, -2)) / math.sqrt(q.shape[-1]), dim=-1)
    return torch.matmul(a, v)


class _F:
    def __getattr__(self, n):
        return sdpa if n == "scaled_dot_product_attention" else getattr(torch.nn.functional, n)


LT.F = _F()

# Position embeddings depend only on the fixed frame/band/key coordinates: computed once, kept as constants
_orig_pe = LT.LearnableSpatialPositionEmbedding.forward


def pe_forward(self, *coords):
    key = tuple(tuple(int(d) for d in c.shape) for c in coords)
    cache = self.__dict__.setdefault("_pe", {})
    if key not in cache:
        cache[key] = _orig_pe(self, *coords).detach().clone()
    return cache[key]


LT.LearnableSpatialPositionEmbedding.forward = pe_forward

fe = model.framewiseFeatureExtractor
wins = torch.cat([fe.spectrogramExtractor.win.unsqueeze(0), fe.spectrogramExtractor.winGen.get().t()], dim=0)  # [6, 4096]
mels = fe.freq2mels  # [2049, 229]


def frames_of(x):  # x: [N] -> [T, 4096], frame i centered on sample i*HOP, zeros outside
    pad = torch.nn.functional.pad(x, (WIN // 2, (T - 1) * HOP + WIN // 2 - x.shape[0]))
    return pad.unfold(0, WIN, HOP)


def features(x):  # the front end, as the iPad runs it: [N] -> [1, T, 229, 6]
    fr = frames_of(x)
    fr = (fr - fr.mean()) / (fr.std() + 1e-8)
    power = torch.abs(torch.fft.rfft(fr.unsqueeze(-2) * wins, norm="ortho")) ** 2  # [T, 6, 2049]
    mel = torch.matmul(power, mels).transpose(-1, -2)  # [T, 229, 6]
    return (((mel + 1e-5).log() - math.log(1e-5)) / (-math.log(1e-5))).unsqueeze(0)


class Net(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m
        self.register_buffer("pitches", torch.tensor(m.targetMIDIPitch))

    def forward(self, mel):  # [1, T, 229, 6]
        m = self.m
        ctx = m.backbone(mel, outputIndices=self.pitches)
        q, k, diag = m.scorer.map(ctx).split([m.scorer.size, m.scorer.size, 1], dim=-1)
        return q[0, 2:] / math.sqrt(q.shape[-1]), k[0, 2:], diag[0, 2:, :, 0]


def scores(q, k, diag):
    idx = torch.arange(T, dtype=torch.float32)
    return torch.matmul(q, k.transpose(1, 2)) * (idx.unsqueeze(1) - idx.unsqueeze(0)).abs() + torch.diag_embed(diag)


def test_signal():  # the same in tests/transkun-unit.js: three tones and a decaying click train
    t = torch.arange(N, dtype=torch.float64) / FS
    x = 0.3 * torch.sin(2 * math.pi * 261.6256 * t) + 0.2 * torch.sin(2 * math.pi * 440 * t) * (t > 4) + 0.1 * torch.sin(2 * math.pi * 1318.51 * t) * (t > 9)
    x = x + 0.5 * torch.exp(-((t % 1.0) * 30))
    return x.float()


net = Net(model).eval()

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(out, exist_ok=True)
    # 1. the front end matches Transkun's own (makeFrame, MelSpectrum) on the test signal
    from transkun.Util import makeFrame
    x = test_signal()
    ref = fe(((lambda f: (f - f.mean()) / (f.std() + 1e-8))(makeFrame(x.unsqueeze(0), HOP, WIN).unsqueeze(0)))).view(1, T, MELS, NWIN)
    mine = features(x)
    print("front end vs Transkun's: max difference", float((ref - mine).abs().max()))
    places = [(f, b, w) for f, b, w in [(0, 0, 0), (10, 30, 0), (100, 60, 1), (200, 100, 2), (300, 150, 3), (400, 200, 4), (500, 228, 5), (690, 5, 0), (345, 77, 2), (172, 128, 1), (43, 12, 5), (600, 99, 3)]]
    print("TEST_FEATURES", json.dumps([[f, b, w, round(float(mine[0, f, b, w]), 6)] for f, b, w in places]))
    # 2. tables for the iPad's front end
    with open(os.path.join(out, "transkun-front.bin"), "wb") as fh:
        fh.write(wins.numpy().astype("<f4").tobytes())
        fh.write(mels.numpy().astype("<f4").tobytes())
    # 3. the network as Core ML
    import coremltools as ct
    net(mine)  # fills the position-embedding constants before tracing
    tr = torch.jit.trace(net, (mine,), check_trace=False)
    ml = ct.convert(tr, inputs=[ct.TensorType(name="mel", shape=(1, T, MELS, NWIN), dtype=np.float32)],
                    outputs=[ct.TensorType(name=n, dtype=np.float32) for n in ("q", "k", "diag")],
                    minimum_deployment_target=ct.target.iOS15, convert_to="mlprogram",
                    compute_precision=ct.precision.FLOAT16)
    ml.short_description = "Transkun 2.0 (MIT, Yujia Yan): piano transcription network, interval scorer inputs"
    ml.save(os.path.join(out, "transkun.mlpackage"))
    print("saved", out)
