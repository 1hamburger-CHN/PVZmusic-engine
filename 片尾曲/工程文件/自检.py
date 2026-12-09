"""出小样前自己先查（11-14 用户：问题特别多，你有什么办法自己检查吗）。我听不到声音，只能量：
  1 对拍：每一行“片子里真放出来的声音”（配乐.py 写的 audio/分层/*.wav）里的起音，和屏幕上的垫子一一对上
          —— 有声音没垫子（漏标）、有垫子没声音（多标）、垫子比声音早/晚多少
  2 醒来：醒的那一刻这一行不能有半截长音在响（有声音没垫子），醒后 0.5 秒内要有垫子
  3 听得到：每层醒来那一小节，150 Hz 以上（手机/电脑外放能放出来的部分）它比其它已醒的层合计不能低太多；
          每段 150 Hz 以上的响度相对钩子不能塌
  4 格子：每个垫子都在格子正中，一格一个
  5 音名：调外音
出：工程文件/自检报告.md + preview/对拍_<层>.png（声音能量曲线 + 垫子竖线，我自己看图核对）
用法：node 导出时间表.mjs && python -I 配乐.py && node 转引擎音符.mjs && python -I 自检.py"""
import json, os, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 起音检测 import energy_onsets, fine_db, smooth_db
HERE = os.path.dirname(os.path.abspath(__file__))
TL = json.load(open(os.path.join(HERE, 'audio', '时间表.json'), encoding='utf-8'))
EV = json.load(open(os.path.join(HERE, 'audio', 'events.json'), encoding='utf-8'))
BEAT = 60 / 105; BAR = 4 * 60 / 105; PH = TL['PH']; BLK = 2 * BAR; ROW = BAR / 32   # 11-14 第六版：105 BPM 4/4，窗口 m<k> = 第 k 小节起 2 小节
OFF = TL['songDrop'] - TL['TDROP']                      # 叠层段：原曲秒 = 片子秒 + OFF
WAKE = {k: v + OFF for k, v in TL['wake'].items()}; EXIT = {k: v + OFF for k, v in TL['exit'].items()}
ORDER = TL['order']; SEG0, SEG1 = TL['songDrop'], TL['TREPLAY'] + OFF
NAME = {'hat': '踩镲', 'kick': '底鼓', 'snare': '拍手', 'bass': '贝斯', 'synthMid': '合成器', 'ding': '叮咚', 'synthHi': '正弦波', 'piano': '钢琴', 'pluck': '弹拨', 'wind': '木管', 'scratch': '搓碟'}
STEPS = 16; STEP_ROWS = 32 / STEPS
HOP = 110

def load(nm):
    x, sr = sf.read(os.path.join(HERE, 'audio', '分层', nm + '.wav')); return x, sr
X = {nm: load(nm)[0] for nm in ORDER}; SR = load('hat')[1]
hook = load('_钩子')[0]
HP = butter(4, 150, 'hp', fs=SR, output='sos')
from scipy.signal import lfilter
def _kw(x):
    A = 10 ** (4 / 40); w = 2 * np.pi * 1500 / SR; al = np.sin(w) / (2 / np.sqrt(2)); c = np.cos(w)
    b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
    a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], sosfilt(HP, x))
def film(song): return song - OFF

MELODIC = {'bass', 'synthMid', 'synthHi', 'piano', 'pluck', 'wind'}
def audible_onsets(nm, x):
    """这一行在片子里听得到的起音（和 音符_起音.py 鼓用的同一个检测，起音检测.py；对拍图上人工核对过）。"""
    full, _, _ = energy_onsets(x, SR)
    full = [t for t, v in full if max(SEG0, WAKE[nm] - 0.3) <= t + OFF < min(SEG1, EXIT[nm])]
    d = smooth_db(x); top = np.percentile(d[d > -100], 98)
    return np.array(full) + OFF, d, top

def pads(nm):
    out = []
    for w, arr in EV.items():
        b = int(w[1:])
        if b % 2 != 1: continue          # 叠层段窗口是 m25、m27…（奇数小节起）；偶数起的窗口和它们重叠，不重复算
        for e in arr:
            if e['layer'] != nm: continue
            t = PH + b * BAR + e.get('tRow', e['row']) * ROW   # 闪的时刻（m<b> 从第 b 小节起）
            if WAKE[nm] - 1e-6 <= t < EXIT[nm] and SEG0 <= t < SEG1: out.append((t, dict(e, _b=b)))
    return sorted(out, key=lambda p: p[0])

rep = ['# 片尾曲 自检报告（叠层段）', '', '我听不到声音，下面全是量出来的。“✗”是要改的。', '']
bad = 0
# ---- 1 对拍 ----
rep += ['## 1 对拍（声音里的起音 vs 屏幕上的垫子，容差 ±50 ms）', '', '| 行 | 起音 | 垫子 | 有声没垫子 | 有垫子没声（不含连奏换音） | 垫子比声音（中位 / 最早 / 最晚） |', '|---|---|---|---|---|---|']
ONS = {}
for nm in ORDER:
    on, d, top = audible_onsets(nm, X[nm]); ONS[nm] = (on, d, top)
    P = np.array([p[0] for p in pads(nm)])
    miss = [t for t in on if not len(P) or np.min(np.abs(P - t)) > 0.05]
    PP = pads(nm)
    extra = [t for k, (t, e) in enumerate(PP) if (not len(on) or np.min(np.abs(on - t)) > 0.05)
             and not (nm in MELODIC and k and e['note'] != PP[k - 1][1]['note'])]
    legato = sum(1 for k, (t, e) in enumerate(PP) if (not len(on) or np.min(np.abs(on - t)) > 0.05) and nm in MELODIC and k and e['note'] != PP[k - 1][1]['note'])
    dt = np.array([P[np.argmin(np.abs(P - t))] - t for t in on if len(P) and np.min(np.abs(P - t)) <= 0.05]) * 1000
    flag = '✗' if len(miss) > 0.15 * max(1, len(on)) or len(extra) > 0.15 * max(1, len(P)) else ''
    bad += bool(flag)
    rep.append(f'| {NAME[nm]}{flag} | {len(on)} | {len(P)}（连奏换音 {legato}） | {len(miss)} {" ".join(f"{t:.2f}" for t in miss[:8])} | {len(extra)} {" ".join(f"{t:.2f}" for t in extra[:8])} | '
               + (f'{np.median(dt):+.0f} / {dt.min():+.0f} / {dt.max():+.0f} ms |' if len(dt) else '— |'))
rep += ['', '（时间是原曲秒；垫子比声音为负 = 垫子先亮。画面 30 帧/秒，±17 ms 以内看不出来。）', '']
# ---- 2 醒来 ----
rep += ['## 2 醒来那一刻', '']
for nm in ORDER[1:]:
    on, d, top = ONS[nm]; w = WAKE[nm]
    i = int(film(w + 0.02) * SR / HOP); lvl = d[i] - top
    P = [p[0] for p in pads(nm)]
    first = min(P) - w if P else 9
    prev = [t for t in on if t < w - 0.02]
    ok = lvl < -20 or (P and abs(min(P) - w) < 0.1)   # 醒时有声音，就得 0.1 秒内有垫子（连奏的贝斯一直有声音）
    flag = '' if ok and first < 0.5 else ' ✗'
    bad += bool(flag)
    rep.append(f'- {NAME[nm]}：醒 {w:.2f}，醒时这一行电平 {lvl:+.0f} dB（相对本行最响），第一个垫子在醒后 {first:.2f} 秒{flag}')
rep.append('')
# ---- 3 听得到 ----
rep += ['## 3 听得到（只算 150 Hz 以上，K 计权，和 配乐.py 定音量用的同一把尺）', '']
hi = {nm: _kw(X[nm]) for nm in ORDER}
def lv(x, a, b): s = x[int(film(a) * SR):int(film(b) * SR)]; return 10 * np.log10(np.mean(s ** 2) + 1e-12)
for nm in ORDER[1:]:
    w = WAKE[nm]; oth = sum(hi[o] for o in ORDER if WAKE[o] < w)
    dd = lv(hi[nm], w, w + BAR) - lv(oth, w, w + BAR)
    flag = ' ✗' if dd < -6 else ''
    bad += bool(flag)
    rep.append(f'- {NAME[nm]} 醒后一小节：比其它已醒的层合计 {dd:+.1f} dB{flag}')
hk = _kw(hook); ref = 10 * np.log10(np.mean(hk[int(TL['T0'] * SR):int(TL['TDROP'] * SR)] ** 2))
tot = sum(hi.values()); ws = sorted(WAKE.items(), key=lambda kv: kv[1]); ends = [v for _, v in ws[1:]] + [min(EXIT.values())]
rep.append('')
for (nm, a), b in zip(ws, ends):
    v = lv(tot, a, b) - ref
    flag = ' ✗' if v < -14 else ''
    bad += bool(flag)
    rep.append(f'- {NAME[nm]} 醒到下一层醒（{a:.1f}–{b:.1f}）：比钩子 {v:+.1f} dB{flag}')
rep.append('')
# ---- 4 格子 ----
rep += ['## 4 格子', '']
off, dup = 0, 0
for nm in ORDER:
    seen = set()
    for t, e in pads(nm):
        st = (e['row'] % 32) / STEP_ROWS
        if abs(st - round(st)) > 0.02: off += 1
        k = (e['_b'], round(e['row'] / STEP_ROWS))
        if k in seen: dup += 1
        seen.add(k)
rep.append(f'- 不在格子正中的垫子 {off} 个，同一格两个的 {dup} 个' + (' ✗' if off or dup else ''))
bad += bool(off or dup)
# ---- 5 音名 ----
SCALE = {10, 0, 2, 3, 5, 7, 9}
outk = [(nm, e['name'], round(t, 2)) for nm in ORDER for t, e in pads(nm) if e['name'] and e['note'] % 12 not in SCALE]
rep += ['', '## 5 音名', '', f'- 调外音（B♭ 大调以外）{len(outk)} 个：' + ' '.join(f'{NAME[a]}{b}@{c}' for a, b, c in outk[:12])]
rep += ['', f'**要改的：{bad} 处**', '']
open(os.path.join(HERE, '自检报告.md'), 'w', encoding='utf-8').write('\n'.join(rep))
print('\n'.join(rep))

# ---- 对拍图：每行一张，声音能量（灰）+ 听到的起音（红点）+ 垫子（蓝线）----
os.makedirs(os.path.join(HERE, 'preview'), exist_ok=True)
FONT = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 16)
for nm in ORDER:
    on, d, top = ONS[nm]
    a, b = WAKE[nm] - 0.5, min(EXIT[nm], WAKE[nm] + 4 * BAR)
    Wd, Hd, y0 = 1800, 260, 40
    im = Image.new('RGB', (Wd, Hd), 'white'); dr = ImageDraw.Draw(im)
    X_ = lambda t: int((t - a) / (b - a) * (Wd - 20)) + 10
    Y_ = lambda v: int(y0 + (top + 6 - v) / 51 * (Hd - y0 - 10))
    for k in range(int((a - PH) / BEAT) - 1, int((b - PH) / BEAT) + 2):
        x0 = PH + k * BEAT
        if a <= x0 < b: dr.line([(X_(x0), y0), (X_(x0), Hd)], fill=(120, 120, 120) if k % 4 == 0 else (220, 220, 220), width=2 if k % 4 == 0 else 1)
    dr.line([(X_(WAKE[nm]), y0), (X_(WAKE[nm]), Hd)], fill=(0, 170, 0), width=4)
    i0, i1 = int(film(a) * SR / HOP), int(film(b) * SR / HOP)
    pts = [(X_((i * HOP / SR) + OFF), Y_(max(d[i], top - 45))) for i in range(i0, min(i1, len(d)))]
    dr.line(pts, fill=(90, 90, 90), width=1)
    for t, e in pads(nm):
        if a <= t < b:
            dr.line([(X_(t), y0 + 18), (X_(t), Hd)], fill=(30, 100, 230), width=2)
            dr.text((X_(t) - 8, y0 - 2), e['name'] or '·', fill=(30, 100, 230), font=FONT)
    for t in on:
        if a <= t < b: dr.ellipse([X_(t) - 5, Y_(top - 3) - 5, X_(t) + 5, Y_(top - 3) + 5], fill=(220, 40, 40))
    dr.text((10, 8), f'{NAME[nm]}  灰=片子里这一行的声音能量  红点=听得到的起音  蓝线=屏幕上的垫子  绿=醒  竖线=拍（粗=小节）', fill='black', font=FONT)
    im.save(os.path.join(HERE, 'preview', f'对拍_{nm}.png'))
