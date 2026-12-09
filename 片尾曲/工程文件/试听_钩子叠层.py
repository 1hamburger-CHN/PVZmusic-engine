"""片尾曲 Zombies on Your Lawn：钩子 + 叠层试听（只出音频，给用户听编排）。
用法: python -I 试听_钩子叠层.py
读 试验\\PVZ2拆音轨 的分轨，按 设计 拼：预备拍 → 钩子（最后一遍副歌，完整原曲）→ drop 切到 61.9 秒只剩底鼓 →
每 2 小节进一层 → 全部归位 → 1 小节淡出。各行相加 = 原曲（拆分误差约 −29 dB）。
响度照 PVZ 模板：第一层比钩子低 10 LU，逐步爬回 0；新层进来时其它层压低 3.5 dB 一小节；最后 −14 LUFS、真峰值 ≤ −2 dBTP。
"""
import os, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import lfilter, iirnotch

sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
B = os.environ.get('STEMS_ROOT', 'stems') + r''
R = B + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
FF = os.environ.get('FFMPEG_PATH', 'ffmpeg')
OUT = os.path.join(os.path.dirname(HERE), '试听')
SR = 44100


def load(p):
    if p.endswith('.wav'):
        x, sr = sf.read(p, dtype='float64', always_2d=True); assert sr == SR; return x
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)


mix = load(B + r'\数据\实拆\ZombiesOnYourLawn\mix.wav')
N = len(mix)
def fit(x):
    x = x[:N]; return np.pad(x, ((0, N - len(x)), (0, 0)))

dr = {k: fit(load(R + rf'\鼓组细拆\{k}.wav')) for k in ['底鼓', '军鼓', '踩镲', '嗵鼓', '叮叮镲', '碎音镲']}
drum_all = fit(load(R + r'\_roformer\鼓组.wav'))
synth = fit(load(R + r'\合成器.mp3'))
for ch in range(2):  # 第二级模型留下的 11025 Hz 尖峰
    bn, an = iirnotch(11025, 30, SR); synth[:, ch] = lfilter(bn, an, synth[:, ch])
ROWS = {  # 行名 → 信号；顺序 = 醒来顺序
    '底鼓': dr['底鼓'] + (drum_all - sum(dr.values())),  # 拆鼓残差并进底鼓，保证相加 = 原曲
    '军鼓+踩镲': dr['军鼓'] + dr['踩镲'] + dr['叮叮镲'] + dr['碎音镲'],
    '贝斯': fit(load(R + r'\_roformer\贝斯.wav')),
    '叮咚': dr['嗵鼓'],
    '高音点缀': synth + sum(fit(load(R + rf'\{k}.mp3')) for k in ['弹拨', '弦乐', '铜管', '木管簧片']),
    '钢琴': fit(load(R + r'\键盘.mp3')),
    '和声': fit(load(R + r'\人声细拆\和声.wav')),
    '向日葵': fit(load(R + r'\人声细拆\主唱.wav')),
}
res = mix - sum(ROWS.values())
print(f'各行相加 vs 原曲：差值比原曲低 {10 * np.log10(np.sum(mix ** 2) / np.sum(res ** 2)):.1f} dB')

# 节拍网格：在底鼓+军鼓起音上细调拍长和相位
def onset_env(x):
    m = x.mean(1); hop = 441
    e = np.add.reduceat(m[: len(m) // hop * hop] ** 2, np.arange(0, len(m) // hop * hop, hop))
    le = np.log(e + 1e-8); return np.maximum(np.diff(le, prepend=le[0]), 0)
oe = onset_env(ROWS['底鼓'] + ROWS['军鼓+踩镲'])
best = (0, 0, 0)
for T in np.arange(0.4278, 0.4292, 0.00001):
    for ph in np.arange(0.10, 0.20, 0.002):
        idx = (np.arange(ph, 150, T) * 100).astype(int)
        s = oe[idx].sum()
        if s > best[0]: best = (s, T, ph)
_, T, PH = best
BAR = 4 * T
print(f'拍长 {T:.5f} s（{60 / T:.2f} BPM），第一拍 {PH:.3f} s')
blk = lambda k: PH + 8 * T * k  # 第 k 个 2 小节块的起点（原曲时间）

# ---------- 设计 ----------
HOOK = (38, 40)          # 原曲 130.4–137.3：最后一遍副歌，完整
DROP = 17                # drop 切到 58.4（B 段），只留军鼓+踩镲：底鼓在 B 段每小节只有 1–2 下，单独留太空
WAKE_BLK = {'军鼓+踩镲': 17, '底鼓': 18, '贝斯': 19, '高音点缀': 20, '钢琴': 21}
WAKE_SEC = {'叮咚': 75.40, '和声': 79.37}   # 叮咚 B 段不敲，副歌 75.4 回来；和声 79.39 句首
VOCAL_PHRASE = 83.99     # 人声这一句的句首（人声能量从静到响，见 设计与计划.md）；不卡小节线，卡句首
END = 28                 # 96.1 全部归位结束，接 2 小节淡出
FADE_BARS = 2
names = list(ROWS)

# ---------- 拼 ----------
s0 = int(round((blk(HOOK[0]) - T) * SR)); s1 = int(round(blk(HOOK[1]) * SR))
hook = mix[s0:s1].copy()                             # 预备拍 + 钩子：原曲本身
d0 = int(round(blk(DROP) * SR)); d1 = int(round((blk(END) + FADE_BARS * BAR) * SR))
L = d1 - d0
t = np.arange(L) / SR + blk(DROP)                  # 每个样本在原曲里的时间

def ramp(edges, vals, width):
    """分段常数 → 每个边界处用 width 秒余弦过渡。"""
    g = np.full(L, vals[0], float)
    for e, v0, v1 in zip(edges, vals[:-1], vals[1:]):
        a = (t - e) / width; w = np.clip(a, 0, 1); w = 0.5 - 0.5 * np.cos(np.pi * w)
        g += (v1 - v0) * w
    return g

WAKE = {nm: blk(k) for nm, k in WAKE_BLK.items()}   # 每层醒来的原曲时间（秒）
WAKE.update(WAKE_SEC)
WAKE['向日葵'] = VOCAL_PHRASE - 0.08                 # 句首提前 80 ms，不吃掉开头的辅音
T_DROP = blk(DROP)
layers = []
for nm in names:
    x = ROWS[nm][d0:d1].copy()
    on = WAKE[nm]
    first = abs(on - T_DROP) < 1e-6
    g = (t >= on).astype(float) if first else ramp([on - 0.01], [0, 1], 0.02)
    # 新层进来时自己以外的层压低 3.5 dB 一小节
    duck_db = np.zeros(L)
    for other, e in WAKE.items():
        if other == nm or abs(e - T_DROP) < 1e-6: continue
        if on < e:
            duck_db += ramp([e, e + BAR], [0, -3.5, 0], T / 2)
    layers.append(x * (g * 10 ** (duck_db / 20))[:, None])

drop = sum(layers)
# 响度目标：第一层比钩子低 10 LU，到全部醒来时回到 0
def kweight(x):
    # BS.1770 K 计权（RBJ 高架 + 高通），足够做相对比较
    def biquad_shelf(f0, G, Q):
        A = 10 ** (G / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
        return np.array(b) / a[0], np.array(a) / a[0]
    def biquad_hp(f0, Q):
        w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
        return np.array(b) / a[0], np.array(a) / a[0]
    y = lfilter(*biquad_shelf(1500, 4, 1 / np.sqrt(2)), x, axis=0)
    return lfilter(*biquad_hp(38, 0.5), y, axis=0)
def lufs(x):
    return 10 * np.log10(np.mean(np.sum(kweight(x) ** 2, 1)) + 1e-12) - 0.691

ref = lufs(hook[int(T * SR):])
edges = sorted(WAKE.values()) + [blk(END)]          # 每段 = 两次醒来之间；最后一段 = 全部归位
nW = len(WAKE)
tgt = [-10 + 10 * i / (nW - 1) for i in range(nW)]   # 只剩第一层 −10，全部醒来回到 0
meas = []
for a_t, b_t in zip(edges[:-1], edges[1:]):
    a = int(round((a_t - T_DROP) * SR)); b = min(L, int(round((b_t - T_DROP) * SR)))
    meas.append(lufs(drop[a:b]) - ref)
gain_db = [tg - m for tg, m in zip(tgt, meas)]
G = ramp(edges[1:-1], gain_db, T)
drop = drop * (10 ** (G / 20))[:, None]
fade_t = blk(END)
drop *= np.clip(1 - (t - fade_t) / (FADE_BARS * BAR), 0, 1)[:, None] ** 2

# 钩子 → drop：一刀切（模板允许），10 ms 交叉
xf = int(0.01 * SR)
w = np.linspace(0, 1, xf)[:, None]
y = np.concatenate([hook[:-xf], hook[-xf:] * (1 - w) + drop[:xf] * w, drop[xf:]])

# 归一到 −14 LUFS、真峰值 ≤ −2 dBTP
os.makedirs(OUT, exist_ok=True)
tmp = os.path.join(OUT, '_tmp.wav'); sf.write(tmp, y.astype(np.float32), SR, subtype='FLOAT')
def meter(p):
    r = subprocess.run([FF, '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='ignore').stderr
    I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1]); P = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r)[-1]); return I, P
out = os.path.join(OUT, '钩子叠层_试听.wav')
lim = 0.70  # 限幅器阈值（线性），真峰值超了就往下压
for _ in range(6):
    I, P = meter(tmp)
    g = -14 - I
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', tmp, '-af',
                    f'volume={g:.3f}dB,aresample=176400,alimiter=limit={lim:.3f}:level=false:attack=2:release=60,aresample=44100',
                    '-c:a', 'pcm_s16le', out], check=True)
    I2, P2 = meter(out)
    if P2 <= -2.0 and abs(I2 + 14) < 0.3: break
    if P2 > -2.0: lim *= 10 ** ((-2.0 - P2 - 0.1) / 20)
    sf.write(tmp, sf.read(tmp)[0] * 10 ** ((-14 - I2) / 20), SR, subtype='FLOAT')
os.remove(tmp)
subprocess.run([FF, '-loglevel', 'error', '-y', '-i', out, '-b:a', '256k', out[:-4] + '.mp3'], check=True)
print(f'成品 {len(y) / SR:.1f} s，{I2:.1f} LUFS，真峰值 {P2:.1f} dBTP')

# 时间表（成品时间）
hook_len = len(hook) / SR
lines = [f'0.00  预备拍（原曲 {blk(HOOK[0]) - T:.1f} s）', f'{T:.2f}  钩子：最后一遍副歌，完整原曲（原曲 {blk(HOOK[0]):.1f}–{blk(HOOK[1]):.1f} s）']
for nm in names:
    lines.append(f"{hook_len + WAKE[nm] - T_DROP:.2f}  {'drop，只剩' if abs(WAKE[nm] - T_DROP) < 1e-6 else '+'}{nm}（原曲 {WAKE[nm]:.2f} s）")
lines.append(f"{hook_len + max(WAKE.values()) - T_DROP:.2f}  全部归位（原曲 {max(WAKE.values()):.2f} s）")
lines.append(f'{hook_len + blk(END) - T_DROP:.2f}  淡出 {FADE_BARS} 小节')
lines.append(f'各段相对钩子的响度目标 LU: {[round(v, 1) for v in tgt]}')
open(os.path.join(OUT, '钩子叠层_时间表.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
