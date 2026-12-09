"""片尾曲整片配乐 → audio/score_master.wav（48 kHz 16 bit，渲染.mjs 混进成片）。
用法: node 导出时间表.mjs && python -I 配乐.py
时间全从 episode.js 来（audio/时间表.json），和画面同一个钟：
  预备拍 + 钩子：原曲 b38 b39（最后一遍副歌）原样
  drop 起：原曲从 b17 连续往下放，8 行按 ENTRY 醒、按 EXIT 退（退场前 1 秒淡到 0；向日葵 0.4 秒，免得吃到下一句）
  新层进来时其它层压低 3.5 dB 一小节；各段响度：只剩第一层比钩子低 10 LU，到向日葵开口回到 0，退场沿用全开的增益
  “准备—放置—种植” readysetplant.ogg（−9 dB）；重放：原曲从 0 秒整首（原样，增益 0）
最后整体 −14 LUFS、真峰值 ≤ −2 dBTP。
"""
import os, re, json, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import lfilter, iirnotch, resample_poly

sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
B = os.environ.get('STEMS_ROOT', 'stems') + r''
R = B + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
FF = os.environ.get('FFMPEG_PATH', 'ffmpeg')
SFX = os.environ.get('PVZ_GAME_DIR', '游戏本体') + r'\sounds\readysetplant.ogg'
SR = 44100
TL = json.load(open(os.path.join(HERE, 'audio', '时间表.json'), encoding='utf-8'))


def load(p, sr=SR):
    if p.endswith('.wav'):
        x, s = sf.read(p, dtype='float64', always_2d=True)
        if s == sr: return x
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(sr), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)


mix = load(B + r'\数据\实拆\ZombiesOnYourLawn\mix.wav')
N = len(mix)
def fit(x):
    x = x[:N]; return np.pad(x, ((0, N - len(x)), (0, 0)))

dr = {k: fit(load(R + rf'\鼓组细拆\{k}.wav')) for k in ['底鼓', '军鼓', '踩镲', '嗵鼓', '叮叮镲', '碎音镲']}
drum_all = fit(load(R + r'\_roformer\鼓组.wav'))
synth = fit(load(R + r'\合成器.mp3')); synth_hi = fit(load(R + r'\合成器分线\高音线.mp3'))
for x in (synth, synth_hi):
    for ch in range(2):  # 第二级模型留下的 11025 Hz 尖峰
        bn, an = iirnotch(11025, 30, SR); x[:, ch] = lfilter(bn, an, x[:, ch])
# 11-14 第二版：叠层段不放人声（用户），军鼓/踩镲分开，合成器按音高分两行（高音线；其余 = 中音线 + 低音线 + 其它，相减保证两行相加 = 合成器）
ROWS = {  # 层 id → 信号
    'hat': dr['踩镲'] + dr['叮叮镲'] + dr['碎音镲'],
    'kick': dr['底鼓'] + (drum_all - sum(dr.values())),  # 拆鼓残差并进底鼓
    'snare': dr['军鼓'],
    'bass': fit(load(R + r'\_roformer\贝斯.wav')),
    # 11-14 第七版（用户：合成器不要按音高分开，听着奇怪）：合成器整件一行；弹拨不要了（第六版叠层段里它本来就一直睡着，不出声；重放放原曲，里面有它）
    # 11-16 第十一版（用户：把正弦波拆出来）：高音线 = 正弦波单独一行，合成器行 = 整件合成器减高音线 + 弦乐 + 铜管（两行相加不变）
    # 11-22 第十二版（用户：合成器并进正弦波，8 层）：合成器分轨 79–94% 的能量就是正弦波（MIDI 轨 10），整条分轨 + 弦乐/铜管残余都归正弦波行
    'synthHi': synth + sum(fit(load(R + rf'\{k}.mp3')) for k in ['弦乐', '铜管']),
    'ding': dr['嗵鼓'],
    'piano': fit(load(R + r'\键盘.mp3')),
}
# 11-14 第八版：拍手分轨在主歌里串进了底鼓（第 1、3 拍上的峰，对拍_snare.png），拍手醒来要抬 10 dB，串音也跟着响。
# 只留拍手每一下（照 audio/events_秒.json 的拍手，前 15 ms 到后 300 ms），别的挪进底鼓行——两行相加不变，只是串音归到底鼓。
_ev = json.load(open(os.path.join(HERE, 'audio', 'events_秒.json'), encoding='utf-8'))
_g = np.zeros(N)
for _t, *_ in _ev['拍手']:
    _g[max(0, int((_t - 0.015) * SR)):int((_t + 0.30) * SR)] = 1
_k = np.hanning(int(0.01 * SR)); _g = np.clip(np.convolve(_g, _k / _k.sum(), 'same'), 0, 1)[:, None]
ROWS['kick'] = ROWS['kick'] + ROWS['snare'] * (1 - _g); ROWS['snare'] = ROWS['snare'] * _g
# 11-14 第十版（用户：舞台段 32 秒有明显的搓碟）：搓碟 = MIDI 轨 4 的鼓 29（Scratch Push），每四小节最后一拍两下（格 12、14），
# 前奏第 7–8 小节一串 8 下。声音全在“底鼓”分轨里（第二下比前一小节同位置响 46 dB）。按 MIDI 时刻把底鼓分轨切出来成一行：
# 第一下和第 4 拍底鼓叠在一起，从起音后 50 ms 起算搓碟（底鼓的“咚”留在底鼓行）；不在拍上的从起音前 40 ms 起（实际声音比 MIDI 早约 20 ms）；到起音后 270 ms。
import pretty_midi as _pm, warnings as _w
_w.filterwarnings('ignore')
_SCR = sorted(n.start - 0.025 for n in _pm.PrettyMIDI(os.path.join(HERE, '..', '参考MIDI', '高还原.mid')).instruments[4].notes)
_sg = np.zeros(N); _BAR = 4 * 60 / 105
for _t in _SCR:
    _ob = round((_t % _BAR) / (_BAR / 16)) % 4 == 0
    _sg[max(0, int((_t + (0.05 if _ob else -0.04)) * SR)):int((_t + 0.27) * SR)] = 1
_k = np.hanning(int(0.006 * SR)); _sg = np.clip(np.convolve(_sg, _k / _k.sum(), 'same'), 0, 1)[:, None]
_kick0 = dr['底鼓'] + (drum_all - sum(dr.values()))
ROWS['scratch'] = _kick0 * _sg; ROWS['kick'] = ROWS['kick'] - ROWS['scratch']
# 11-20（用户：正弦波那一行没声音）：MIDI 轨 10（正弦波）整首都在弹，但模型只在主歌/僵尸段把它拆进了 高音线；三遍副歌里它全在 键盘 分轨
# （副歌里高音线在正弦波基频处只剩 −42 dB 上下，键盘 −20 dB；第 30 小节醒，33 小节副歌一来这行就只剩垫子没声音）。
# 副歌里它和电钢琴（轨 9）同一串音、高八度，没有同音齐奏的乐器。正弦波只有基频 → 按 MIDI 的音高和时值，从键盘分轨里取基频 ±40 音分
# （音前 30 ms 到音尾后 50 ms）挪到正弦波行，钢琴行减掉同样的东西，两行相加不变。只挪高音线里没有、键盘里有（高 10 dB 以上）的音。
# 会连带拿走同一频率上电钢琴的第二泛音（比正弦波轻），钢琴行这几个音会薄一点。
from scipy.signal import stft as _stft, istft as _istft
_NP, _HOP = 4096, 256
_fr, _tt, _Zk = _stft(ROWS['piano'].T, SR, nperseg=_NP, noverlap=_NP - _HOP)          # (2, F, T)
_, _, _Zh = _stft(ROWS['synthHi'].mean(1), SR, nperseg=_NP, noverlap=_NP - _HOP)
_Pk = np.abs(_Zk).mean(0) ** 2; _Ph = np.abs(_Zh) ** 2
_mask = np.zeros(_Pk.shape); _moved = 0; _n10 = 0
for _n in _pm.PrettyMIDI(os.path.join(HERE, '..', '参考MIDI', '高还原.mid')).instruments[10].notes:
    _a, _b = _n.start - 0.025, _n.end - 0.025; _f0 = 440 * 2 ** ((_n.pitch - 69) / 12); _n10 += 1
    _fm = (_fr > _f0 * 2 ** (-0.4 / 12)) & (_fr < _f0 * 2 ** (0.4 / 12))
    _tm = (_tt >= _a - 0.03) & (_tt <= _b + 0.05)
    _core = (_tt >= _a + 0.02) & (_tt <= min(_b, _a + 0.25))
    if not _core.any(): continue
    _ek, _eh = _Pk[_fm][:, _core].sum(), _Ph[_fm][:, _core].sum()
    if _ek > 10 * _eh:
        _mask[np.ix_(_fm, _tm)] = 1.0; _moved += 1
_kt = np.hanning(9); _mask = np.clip(np.apply_along_axis(lambda r: np.convolve(r, _kt / _kt.sum(), 'same'), 1, _mask) * 1.5, 0, 1)   # 时间方向软边
_, _sx = _istft(_Zk * _mask[None], SR, nperseg=_NP, noverlap=_NP - _HOP)
_sx = fit(_sx.T)
ROWS['synthHi'] = ROWS['synthHi'] + _sx; ROWS['piano'] = ROWS['piano'] - _sx
print(f'正弦波：MIDI 轨 10 共 {_n10} 个音，{_moved} 个在键盘分轨里，挪回正弦波行')
vocal = fit(load(R + r'\人声细拆\主唱.wav')) + fit(load(R + r'\人声细拆\和声.wav'))
res = mix - sum(ROWS.values()) - vocal
print(f'各行 + 人声 vs 原曲：差值比原曲低 {10 * np.log10(np.sum(mix ** 2) / np.sum(res ** 2)):.1f} dB')

# ---------- 时间 ----------
DUR = TL['DURATION']; L = int(round(DUR * SR))
t = np.arange(L) / SR                                  # 片子时间
T_HOOK0, T_DROP, T_RP = TL['T0'], TL['TDROP'], TL['TREPLAY']
SONG_HOOK0, SONG_DROP = TL['songHook0'], TL['songDrop']
BAR = TL['BAR']
WAKE, EXIT = TL['wake'], TL['exit']                    # 片子时间
order = TL['order']

def cos_step(x, a, w):  # 0→1 在 [a, a+w]
    return 0.5 - 0.5 * np.cos(np.pi * np.clip((x - a) / w, 0, 1))
def seg(sig, song0, t0, t1):
    """把原曲从 song0 秒开始的一段放到片子 [t0, t1)。"""
    out = np.zeros((L, 2)); a = int(round(t0 * SR)); b = min(L, int(round(t1 * SR)))
    s = int(round(song0 * SR)); n = min(b - a, N - s)
    if n > 0: out[a:a + n] = sig[s:s + n]
    return out

# 1) 预备拍 + 钩子：原曲原样；只留向日葵唱的两句（原曲 130.2–138.4）的人声：预备拍里僵尸那句的尾巴、
#    第 60 小节末拍第三句的弱起（138.85）都拿掉，伴奏照常打到小节线（11-14 第六版：切点在强拍上）
song_t = t - T_HOOK0 + SONG_HOOK0
keep_v = cos_step(song_t, 130.15, 0.05) * (1 - cos_step(song_t, 138.35, 0.1))
hook = seg(mix, SONG_HOOK0 - T_HOOK0, 0, T_DROP) - seg(vocal, SONG_HOOK0 - T_HOOK0, 0, T_DROP) * (1 - keep_v)[:, None]

# 2) 叠层段：原曲从 b17 连续往下
PRE_OPEN = 0.15
# 11-20（用户：贝斯、合成器醒来时第一个音已经在响，像被掐断）：11-16 的固定“醒前 150 ms 开门”对钢琴、叮咚是对的（醒前约 0.11 s
# 各有一个弱起音，正好包进来），但贝斯、合成器、正弦波是连奏的线，醒前 0.25–0.28 s 起的音一直连到小节线，门开在这个音中间 → 半截音。
# 改成：在醒前 150 ms 到醒后 120 ms 里找这一行自己的第一个起音（audio/events_秒.json，和画面垫子同一份），门在它前 20 ms 起 15 ms 淡入。
EVK = {'hat': '踩镲', 'kick': '底鼓', 'snare': '拍手', 'ding': '叮咚', 'scratch': '搓碟', 'bass': '贝斯',
       'synthMid': '合成器', 'synthHi': '合成器高音', 'piano': '钢琴'}
# 11-21（用户：钢琴进来时抢一下拍子）：钢琴醒前 0.11 s 的弱起被包进来，画面还没醒就先响 → 钢琴只从小节线上那个音开始（弱起不放）
PRE_ROW = {'piano': 0.03}
def open_at(nm, on):
    ons = [a - SONG_DROP + T_DROP for a, *_ in _ev[EVK[nm]]]
    c = [x for x in ons if on - PRE_ROW.get(nm, PRE_OPEN) <= x <= on + 0.12]
    return (min(c) if c else on) - 0.02 + ATTACK_LAG.get(nm, 0.0)
# 11-22（用户：钢琴出来时第一个音像先敲了一下才切到钢琴，第一个音断）：实测小节线上那个 A♯5 在键盘分轨里真正起音
# 比音符表晚约 30 ms（醒后 +0.048 s，A♯5 窄带 4 ms 帧从 -4 dB 跳到 +8 dB），门在醒前 2 ms 就开 → 先放出 50 ms 电钢琴/竖琴的余音，
# 再进钢琴。钢琴的门推迟 30 ms、8 ms 淡入，刚好在起音前开满。
ATTACK_LAG = {'piano': 0.030}
RAMP = {'piano': 0.008}
OPEN = {}
layers = {}
for nm in order:
    x = seg(ROWS[nm], SONG_DROP, T_DROP, T_RP)
    on, off = WAKE[nm], EXIT[nm]
    first = abs(on - T_DROP) < 1e-6
    OPEN[nm] = on if first else open_at(nm, on)
    if not first: print(f'  {nm} 门在醒{(OPEN[nm] - on) * 1000:+.0f} ms 打开')
    gte = (t >= on).astype(float) if first else cos_step(t, OPEN[nm], RAMP.get(nm, 0.015))
    fade = 0.4 if nm == 'sun' else 1.0                  # 模板：退场前 1 秒淡到 0
    gte *= 1 - cos_step(t, off - fade, fade)
    duck = np.zeros(L)
    for other, e in WAKE.items():
        if other == nm or abs(e - T_DROP) < 1e-6 or e <= on: continue
        a = np.clip((t - e) / (BAR / 8), 0, 1) * np.clip((e + BAR - t) / (BAR / 8), 0, 1)
        duck += -3.5 * a                                # 新层进来，其它层压低 3.5 dB 一小节
    layers[nm] = x * (gte * 10 ** (duck / 20))[:, None]

# 11-14 用户：合成器高音、中音听不到。原曲里它们本来就比别的层轻 16–17 dB（军鼓也是）。
# 新层醒来后的两小节（下一层醒来就收）把它抬到“比其它已醒的层合计低 4 dB”，最多 +12 dB，之后半小节内回到原样。只改音量，不改音符。
def lvl(x, a, b):
    s = x[int(a * SR):int(b * SR)]; return 10 * np.log10(np.mean(s ** 2) + 1e-12)
wakes = sorted(WAKE.items(), key=lambda kv: kv[1])
# 11-20：用户先说“贝斯没声音”，随后更正是正弦波没声音 → 贝斯音量回到 11-16 原样（只保留上面的开门修法）。
# 留着两个开关备用：LO_BOOST（只抬一层 150 Hz 以上、低频最多抬多少）、NO_RENORM（分段增益不补偿这一层；贝斯试过，全频超标、低频被压 18 dB，不行）
NO_RENORM = set()
unboosted = {nm: layers[nm] for nm in NO_RENORM}
HOLD = {'synthHi': 6.0}   # 正弦波醒来两小节以后一直抬 6 dB 到退场。11-20 副歌的音挪回来后试过去掉，用户：还是太轻 → 加回
MIN_BOOST = {'synthHi': 9.0}   # 11-20 用户：太轻，8 → 9
LO_BOOST = {}
for k, (nm, on) in enumerate(wakes):
    if abs(on - T_DROP) < 1e-6: continue
    end = min(on + 2 * BAR, wakes[k + 1][1] if k + 1 < len(wakes) else on + 2 * BAR)
    others = sum(layers[o] for o, e in wakes if o != nm and e < on)
    diff = lvl(layers[nm], on, end) - lvl(others, on, end)
    boost = float(np.clip(-4 - diff, 0, 24 if nm == 'wind' else 12))
    boost = max(boost, MIN_BOOST.get(nm, 0.0))   # 11-16 用户：正弦波没声音（成片里比整体低 11–18 dB，被盖住）；醒来两小节抬 8 dB   # 木管原曲里就比别的层轻 24 dB（第六版）；第八版在第 32 小节醒，更轻，上限 24
    print(f'  {nm} 醒来时比其它层 {diff:+.1f} dB → 先抬 {boost:.1f} dB')
    if boost <= 0 and not HOLD.get(nm): continue
    hold = HOLD.get(nm, 0.0)
    curve = (hold + (boost - hold) * (1 - cos_step(t, end, BAR / 2))) * (t >= OPEN[nm] - 0.01)
    if nm in LO_BOOST:   # 贝斯：抬的是 150 Hz 以上（泛音，外放听得到、和底鼓分得开）；150 Hz 以下只抬 LO_BOOST，不然低频超标被整段压掉
        from scipy.signal import butter as _bt, sosfiltfilt as _sff
        _lo = _sff(_bt(4, 150, 'lp', fs=SR, output='sos'), layers[nm], axis=0); _hi = layers[nm] - _lo
        lo_curve = np.minimum(curve, LO_BOOST[nm])
        layers[nm] = _hi * (10 ** (curve / 20))[:, None] + _lo * (10 ** (lo_curve / 20))[:, None]
    else:
        layers[nm] = layers[nm] * (10 ** (curve / 20))[:, None]
body = sum(layers.values())
body_ref = sum(unboosted.get(nm, x) for nm, x in layers.items())   # 定分段增益用

# 响度目标
def kweight(x):
    def shelf(f0, G, Q):
        A = 10 ** (G / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
        return np.array(b) / a[0], np.array(a) / a[0]
    def hp(f0, Q):
        w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * Q); c = np.cos(w)
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
        return np.array(b) / a[0], np.array(a) / a[0]
    return lfilter(*hp(38, 0.5), lfilter(*shelf(1500, 4, 1 / np.sqrt(2)), x, axis=0), axis=0)
def lufs(x): return 10 * np.log10(np.mean(np.sum(kweight(x) ** 2, 1)) + 1e-12) - 0.691
# 11-14 用户：军鼓没声音、贝斯往上都听不出来。查出来：底鼓这一行 95% 的能量在 150 Hz 以下（手机、电脑外放放不出来），
# 按全频响度定每段音量，底鼓一进来就把整段压低，150 Hz 以上（能听到的部分）比钩子低 15–20 dB。
# 改成按 150 Hz 以上的响度定每段音量；150 Hz 以下另算，每段全频响度不超过钩子 +1 dB（超了只压低频这一半）。
from scipy.signal import butter, sosfilt, sosfiltfilt
HP150 = butter(4, 150, 'hp', fs=SR, output='sos')
def loud_hi(x): return lufs(sosfilt(HP150, x, axis=0))
hk = hook[int(T_HOOK0 * SR):int(T_DROP * SR)]
ref, ref_hi = lufs(hk), loud_hi(hk)
edges = sorted(WAKE.values()); nW = len(edges)
tgt = [-10 + 10 * i / (nW - 1) for i in range(nW)]
bounds = edges + [min(EXIT.values())]
lo = sosfiltfilt(butter(4, 150, 'lp', fs=SR, output='sos'), body, axis=0); hi = body - lo   # 两半相加 = 原信号
gain, lcut = [], []
for (a_t, b_t), tg in zip(zip(bounds[:-1], bounds[1:]), tgt):
    sl = slice(int(a_t * SR), int(b_t * SR))
    g = tg - (loud_hi(body_ref[sl]) - ref_hi); c = 0.0
    while c < 18 and lufs((hi[sl] + lo[sl] * 10 ** (-c / 20)) * 10 ** (g / 20)) - ref > 1.0: c += 0.5
    gain.append(g); lcut.append(c)
def curve(vals):
    C = np.full(L, vals[0])
    for e, v0, v1 in zip(edges[1:], vals[:-1], vals[1:]): C += (v1 - v0) * cos_step(t, e, BAR / 8)
    return C
G, LC = curve(gain), curve(lcut)
body = (hi + lo * (10 ** (-LC / 20))[:, None]) * (10 ** (G / 20))[:, None]
# 给 自检.py：每一层最终放出来的声音（含醒/退、压低、先抬、分段增益），22050 Hz 单声道
os.makedirs(os.path.join(HERE, 'audio', '分层'), exist_ok=True)
for nm, x in layers.items():
    sf.write(os.path.join(HERE, 'audio', '分层', nm + '.wav'), resample_poly(x.mean(1) * 10 ** (G / 20), 1, 2).astype(np.float32), SR // 2, subtype='FLOAT')
sf.write(os.path.join(HERE, 'audio', '分层', '_钩子.wav'), resample_poly(hook.mean(1), 1, 2).astype(np.float32), SR // 2, subtype='FLOAT')
print('各段低频（150 Hz 以下）压低 dB：', [round(v, 1) for v in lcut])

# 3) 红字音效 + 重放
sfx = load(SFX); ra = int(round(TL['READY'] * SR)); n = min(len(sfx), L - ra)
sfxl = np.zeros((L, 2)); sfxl[ra:ra + n] = sfx[:n] * 10 ** (-9 / 20)
replay = seg(mix, 0.0, T_RP - TL['PH'], DUR)           # 原曲 PH 秒是第 0 小节，对准重放的第一拍
# 11-22（用户：海豚叫没听到；疯狂戴夫那一声喊叫也没有）：游戏的 ZombiesOnYourLawn.ogg 里两声都没有，
# 是 CreditScreen.cpp 放片尾时另外播的音效：FOLEY_SCREAM（scream.ogg）在 Credits_Main 第 330 帧开、336 帧掐断，
# FOLEY_DOLPHIN_APPEARS 在 Credits_Main3 第 65 帧（帧 k 的时刻 = k/(帧数-1) × 帧数/7 fps，三段接着放）。
# 我们的音源 mix.wav 录到了海豚（原曲 121.198，比原文件低 7.2 dB，压在歌声下听不出），没录到尖叫。
# 海豚按录音里的位置同相叠一份原文件，合起来到原文件 0 dB；尖叫用 -2.7 dB、同样的时差（录音比公式早 0.116 s）补上。
def foley(name, song_t, gain, cut=None, lock=False, base=None):   # base：原曲 0 秒在片子里的时刻（默认重放）
    d = load(os.environ.get('PVZ_GAME_DIR', '游戏本体') + r'\sounds' + '\\' + name)
    i0 = int(np.argmax(np.abs(d).max(1) > 0.01 * np.abs(d).max())); d = d[i0:]
    if lock:   # 叠在录音里已有的同一声上：在 ±30 ms 里按互相关找到逐样本对齐的位置（差半个周期就会互相抵消）
        from scipy.signal import fftconvolve as _fc
        s0 = int(round(song_t * SR)); w = int(0.03 * SR)
        seg_ = mix[s0 - w:s0 + w + len(d), :].mean(1); c = _fc(seg_, d.mean(1)[::-1], 'valid')
        k = int(np.argmax(c)); song_t = (s0 - w + k) / SR
        print(f'  {name} 对齐到原曲 {song_t:.4f} s')
    if cut:
        n = int(cut * SR); d = d[:n] * (1 - cos_step(np.arange(n) / SR, cut - 0.03, 0.03))[:, None]
    out = np.zeros((L, 2)); a = int(round(((T_RP - TL['PH']) if base is None else base) * SR + song_t * SR)); n = min(len(d), L - a)
    out[a:a + n] = d[:n] * gain; return out
FOLEY_LAG = 121.198 - (112.0 + 65 / 329 * 330 / 7)                # 录音里海豚的实际位置 − 公式位置
replay = replay + foley('dolphin_appears.ogg', 121.198, 1.0 - 10 ** (-7.2 / 20), lock=True)   # 用户第一次就没听到 → 抬到原文件原样（0 dB）
replay = replay + foley('scream.ogg', 330 / 399 * 400 / 7 + FOLEY_LAG, 10 ** (-2.7 / 20), cut=(336 - 330) / 399 * 400 / 7)
print(f'片尾音效：海豚 原曲 121.20 s（抬到原文件 0 dB），尖叫 原曲 {330 / 399 * 400 / 7 + FOLEY_LAG:.2f} s（{(336 - 330) / 399 * 400 / 7:.2f} s 后掐断）')

# 钩子 → drop 一刀切（模板允许），10 ms 交叉
xf = 0.01
y = hook * (1 - cos_step(t, T_DROP - xf, xf))[:, None] + body + sfxl + replay
# 11-22（用户：前面也加上）：叠层段放的是原曲 38.9–102.9 秒，尖叫（原曲 47.15）也在这一段里 → 照原曲时刻补上；
# 海豚（原曲 121.2）不在叠层段的范围里，只在重放。叠层段那时只有踩镲、底鼓，比重放轻：尖叫按前后 1.5 秒音乐电平的比例跟着降，和重放里比音乐响多少一样。
_ts = 330 / 399 * 400 / 7 + FOLEY_LAG; _fa = T_DROP - SONG_DROP + _ts; _ra = T_RP - TL['PH'] + _ts
from scipy.signal import butter as _bt2, sosfiltfilt as _sff2
_hp = _bt2(4, 300, 'hp', fs=SR, output='sos')   # 只比 300 Hz 以上（尖叫在这一段；叠层段那时只有底鼓撑着低频，全频比会把尖叫放得太响）
def _rms(x, a): return np.sqrt(np.mean(_sff2(_hp, x[int((a - 1.5) * SR):int(a * SR)], axis=0) ** 2))
_k = _rms(y, _fa) / _rms(y, _ra)
y = y + foley('scream.ogg', _ts, 10 ** (-2.7 / 20) * _k, cut=(336 - 330) / 399 * 400 / 7, base=T_DROP - SONG_DROP)
print(f'叠层段尖叫：片子 {_fa:.2f} s，比重放里低 {-20 * np.log10(_k):.1f} dB（那里音乐也低这么多）')

os.makedirs(os.path.join(HERE, 'audio'), exist_ok=True)
tmp = os.path.join(HERE, 'audio', '_tmp.wav'); sf.write(tmp, y.astype(np.float32), SR, subtype='FLOAT')
def meter(p):
    r = subprocess.run([FF, '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='ignore').stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r)[-1])
out = os.path.join(HERE, 'audio', 'score_master.wav')
lim = 0.70
for _ in range(6):
    I, P = meter(tmp)
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', tmp, '-af',
                    f'volume={-14 - I:.3f}dB,aresample=192000,alimiter=limit={lim:.3f}:level=false:attack=2:release=60,aresample=48000',
                    '-c:a', 'pcm_s16le', out], check=True)
    I2, P2 = meter(out)
    if P2 <= -2.0 and abs(I2 + 14) < 0.3: break
    if P2 > -2.0: lim *= 10 ** ((-2.0 - P2 - 0.1) / 20)
    sf.write(tmp, sf.read(tmp)[0] * 10 ** ((-14 - I2) / 20), SR, subtype='FLOAT')
os.remove(tmp)
print(f'配乐 {DUR:.1f} s，{I2:.1f} LUFS，真峰值 {P2:.1f} dBTP')
print('各段相对钩子的增益 dB：', [round(v, 1) for v in gain])
