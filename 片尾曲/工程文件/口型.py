"""向日葵全曲口型 → audio/口型全曲.json（11-14 第九版：重放不放原片了，向日葵站在舞台上一直唱到结束）。
  1 原版有的地方照原版：CreditScreen.cpp 的 gCreditsTiming（audio/口型表.json），换图逻辑照 CreditScreen::Update 抄；
    原表比人声早约 0.05 s，这里往后挪 0.05 s。
  2 原版没有的（第一声 Sunflower 8.8–9.7；两段主歌里原片切去演别的、表里没写的地方）：用主唱分轨自己算——
    有声且是向日葵唱的地方按响度和音色挑口型：1 闭嘴、2 小张、3 露齿“衣”、4 大张“啊”、5 圆口“哦”。
  僵尸唱的两段（歌词第一人称是僵尸）不张嘴：58.5–75.6、113.3–130.35。
输出：{fps: 30, frames: [...]}，下标 = 原曲秒 × 30；0 = 平常的笑脸头，9 = 眨眼（原版结尾那一下）。
用法: python -I 口型.py"""
import json, os, sys
import numpy as np, soundfile as sf
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
R = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
ZOMBIE = [(58.5, 75.6), (113.3, 130.35)]
SHIFT = 0.05
M = json.load(open(os.path.join(HERE, 'audio', '口型表.json'), encoding='utf-8')); RW = M['rows']
NF, FPSA = [400, 384, 330], 7      # Credits_Main/Main2/Main3 帧数，7 fps


def table(song):
    mt, i = song, 0
    for i in range(3):
        L = NF[i] / FPSA
        if mt < L or i == 2: break
        mt -= L
    n = NF[i]; fc = n * (mt * FPSA / (n - 1)) - 1 + M['offset'][i]
    if i == 2 and mt * FPSA > M['wink3']: return 9
    if fc < RW[0][0]: return 0
    k = 0
    while k + 1 < len(RW) and RW[k + 1][0] <= fc: k += 1
    if k + 1 >= len(RW): return 0
    f0, w = RW[k]; span = RW[k + 1][0] - f0; fr = (fc - f0) / span
    if w and (span * fr < 0.2 or (1 - fr) * span < 0.4): return 1
    return w


FPS = 30; N = int(160 * FPS); t = np.arange(N) / FPS
tab = np.array([table(max(0.0, s - SHIFT)) for s in t])
# 原表“在唱”的段（张嘴之间隔不到 0.5 秒算一段）
inTab = np.zeros(N, bool); last = -99
for k in range(N):
    if 0 < tab[k] < 9:
        if k - last < 15: inTab[last:k + 1] = True
        inTab[k] = True; last = k

x, sr = sf.read(R + r'\人声细拆\主唱.wav'); x = x.mean(1) if x.ndim > 1 else x
H = sr // FPS; n = min(N, len(x) // H); fr = x[:n * H].reshape(n, H)
db = np.full(N, -120.0); db[:n] = 20 * np.log10(np.sqrt(np.mean(fr ** 2, 1)) + 1e-9)
spec = np.abs(np.fft.rfft(fr * np.hanning(H), axis=1)); f = np.fft.rfftfreq(H, 1 / sr); band = (f > 200) & (f < 5000)
cent = np.zeros(N); cent[:n] = (spec[:, band] * f[band]).sum(1) / (spec[:, band].sum(1) + 1e-9)
top = np.percentile(db[:n], 98)
sing = ~np.any([(t >= a) & (t < b) for a, b in ZOMBIE], axis=0)
voiced = db > top - 28
near = np.convolve(voiced.astype(float), np.ones(int(0.7 * FPS)), 'same') > 0
cmed = np.median(cent[voiced & sing])
op = np.clip((db - (top - 28)) / 18, 0, 1)
own = np.where(op < 0.25, 1, np.where(op < 0.6, np.where(cent < cmed * 0.85, 5, 2), np.where(cent > cmed, 3, 4)))
own = np.where(voiced, own, 1); own = np.where(near & sing, own, 0)
k = 0                                              # 每个口型至少停 3 帧，免得一帧一换
while k < N:
    e = k + 1
    while e < N and own[e] == own[k]: e += 1
    if e - k < 3 and k > 0: own[k:e] = own[k - 1]
    k = e

out = np.where(inTab | (tab == 9), tab, own)
out = np.where(sing | (tab == 9), out, 0)
filled = (~inTab) & (own > 0) & sing
segs = []; k = 0
while k < N:
    if filled[k]:
        e = k
        while e < N and (filled[e] or filled[e:e + 15].any()): e += 1
        segs.append((round(k / FPS, 2), round(e / FPS, 2))); k = e
    else: k += 1
json.dump({'fps': FPS, 'shift': SHIFT, 'frames': out.astype(int).tolist()}, open(os.path.join(HERE, 'audio', '口型全曲.json'), 'w'))
print('自己补的段：', segs)
print('各口型占比', {i: round(float(np.mean(out == i)), 3) for i in (0, 1, 2, 3, 4, 5, 9)})
