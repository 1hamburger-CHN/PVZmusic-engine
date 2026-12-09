"""ZomBotany 成片：把原曲分成 9 行音频（各行相加 = 原曲）。
鼓：用 拆.py --drums 的细拆（细拆相加 ≈ 鼓组，差 -57 dB）：
  铃鼓 = 叮叮镲 + 踩镲 + 碎音镲；军鼓 = 军鼓 + 嗵鼓（通鼓在这一行，行名换“通鼓”）；
  底鼓 = 底鼓 + (鼓组 - 细拆之和)（Turbo Kick 有一部分没进细拆，尾声 b32–36 的连击在这里）。
旋律：贝斯 = 贝斯分轨；合唱 = 人声 + 弦乐分轨（Choir Aahs）；拨弦 = 弹拨分轨（Violas Pizzicato）。
  键盘 + 合成器 + 铜管 + 木管簧片 四条分轨相加，按 定稿.mid 做时频掩膜（工具包 按MIDI分乐器.py 的 mask / attack_mask）
  分出钢琴、风琴、Pad（Warm Pad，并进合唱行），没罩住的是「剩下」，归风琴行。
  （11-29 先试过整条“原曲 - 鼓组”一起掩膜：贝斯一半能量漏进「剩下」，不用。）
倒放（MIDI 轨 rewind + Gtr FX，全曲 5 下）：没有音高，掩膜罩不住；取「剩下」+ 鼓残差在这 5 下附近的时间窗，
  窗外的「剩下」归风琴行，窗外的鼓残差归底鼓。
  分轨相加和原曲差 -74 dB（拆.py 的残差），也并进风琴行，保证 9 行相加 = 原曲。
时间：原曲秒 = MIDI 秒 + 0.035（修订说明.md）。
用法: .venv python 工程文件/分行.py
"""
import os, sys
import numpy as np, soundfile as sf, librosa

HERE = os.path.dirname(os.path.abspath(__file__)); ZB = os.path.dirname(HERE)
KIT = os.environ.get('MUSIC_KIT', 'music-kit') + r''
sys.path.insert(0, KIT); sys.path.insert(0, os.path.join(KIT, 'lib'))
import importlib
sep = importlib.import_module('按MIDI分乐器')
from 音频工具 import midi_tracks  # noqa: E402

OFF = 0.035
OUT = os.path.join(HERE, '分行'); os.makedirs(OUT, exist_ok=True)
rd = lambda p: sf.read(os.path.join(ZB, '拆好了', p), dtype='float32', always_2d=True)
orig, sr = rd('原曲.wav'); drums = rd('鼓组.wav')[0]
sub = {n: rd(f'鼓组细拆/{n}.wav')[0] for n in ['军鼓', '叮叮镲', '嗵鼓', '底鼓', '碎音镲', '踩镲']}
resid = drums - sum(sub.values())
st = lambda n: rd(n + '.wav')[0]
keys = st('键盘') + st('合成器') + st('铜管') + st('木管簧片')
mel = keys

tracks = {t['idx']: t for t in midi_tracks(os.path.join(ZB, '定稿.mid'))}
for i, t in tracks.items():
    print(f'  轨 {i:2d} {t["name"][:30]:30s} {len(t["notes"])}')
# 轨号见上面的打印（定稿.mid：1 钢琴 2 贝斯 3 拨弦 9 合唱 10 Pad 19 风琴 20 风琴低八度 21–26 补的漏音）
PARTS = {'piano': ([1, 21, 24], '敲'), 'organ': ([19, 20, 22, 23, 26], '吹'), 'pad': ([10], '吹')}
N, H = sep.N, sep.H
X = np.stack([librosa.stft(mel[:, c], n_fft=N, hop_length=H) for c in range(2)])
nf, nt = X.shape[1:]
masks = {}
for name, (idx, kind) in PARTS.items():
    notes = [(s + OFF, e + OFF, p) for i in idx for s, e, p, v in tracks[i]['notes']]
    M = sep.mask(notes, kind, nf, nt, sr)
    if kind == '敲':
        M = np.maximum(M, sep.attack_mask(notes, nf, nt, sr))
    masks[name] = M
    print(name, len(notes), '个音')
den = sum(masks.values()) + 0.15
rows = {}
for name, M in masks.items():
    g = M / den
    rows[name] = np.stack([librosa.istft(X[c] * g, hop_length=H, length=len(mel)) for c in range(2)], 1)
left = mel - sum(rows.values())

# 倒放的时间窗：每一下起音前 0.05 s 到 起音后 0.75 s（rewind 是往下一拍吸上去的倒放声），20 ms 交叉
fx = [s + OFF for i in (5, 6) for s, e, p, v in tracks[i]['notes']]
print('倒放', [round(t, 2) for t in fx])
w = np.zeros(len(orig), np.float32); ramp = int(0.02 * sr)
for t in fx:
    a, b = int((t - 0.05) * sr), int((t + 0.75) * sr)
    for i in range(max(0, a - ramp), min(len(w), b + ramp)):
        w[i] = max(w[i], min(1.0, (i - (a - ramp)) / ramp, ((b + ramp) - i) / ramp))
w = w[:, None]
rows['rev'] = (left + resid) * w
rows['organ'] = rows['organ'] + left * (1 - w)
rows['choir'] = st('人声') + st('弦乐') + rows.pop('pad')
rows['bass'] = st('贝斯'); rows['pizz'] = st('弹拨')
rows['hat'] = sub['叮叮镲'] + sub['踩镲'] + sub['碎音镲']
rows['snare'] = sub['军鼓'] + sub['嗵鼓']
rows['kick'] = sub['底鼓'] + resid * (1 - w)
rows['organ'] = rows['organ'] + (orig - sum(rows.values()))
tot = sum(rows.values())
print('左右:剩下占键盘类', float((left**2).sum()/(keys**2).sum()))
print('各行相加 vs 原曲 最大差', float(np.abs(tot - orig).max()))
e0 = float((orig ** 2).sum())
for k, z in rows.items():
    sf.write(os.path.join(OUT, k + '.wav'), z, sr, subtype='FLOAT')
    print(f'{k:6s} 能量占比 {float((z ** 2).sum()) / e0:.1%}')
