"""11-14 第三版音符（用户：音波老是快一点、对不上；从贝斯开始很多音没标出来）。
查出来两个原因：
  1. 这首歌是三连音（摇摆）节奏，每拍分 3 份；以前吸到 16 分格（每拍 4 份），三连音第二个音早 36 ms、第三个晚 34 ms。
  2. 贝斯、合成器中音的扒谱只有声音里起音的 1/3–1/2（贝斯 225 个起音只标了 75 个）。
现在：每行的音符 = 这一行在片子里真放出来的那段声音（和 配乐.py 的 ROWS 同一个信号）里的起音，时间不吸格；
旋律行的音高取扒谱里同一刻的音（贝斯取最低、其它取最高），扒谱里没有的用 pyin 测。
合成器高音还加上扒谱里不重新起音的连奏换音（声音没有起音，但音高变了）。
输出 audio/events_秒.json（[秒, 力度, 时长, 音高|null]），再跑 node 转引擎音符.mjs。
用法: python -I 音符_起音.py（旧数据备份为 audio/events_秒_八行备份.json）"""
import json, os, shutil, subprocess, sys
import numpy as np, librosa
from scipy.signal import lfilter, iirnotch

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 起音检测 import energy_onsets
HERE = os.path.dirname(os.path.abspath(__file__))
R = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
FF = os.environ.get('FFMPEG_PATH', 'ffmpeg')
SR = 22050; HOP = 110          # 5 ms
DUR = 160

def load(p):
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32).astype(np.float64)
    return np.pad(x, (0, max(0, SR * DUR - len(x))))[:SR * DUR]

dr = {k: load(R + rf'\鼓组细拆\{k}.wav') for k in ['底鼓', '军鼓', '踩镲', '嗵鼓', '叮叮镲', '碎音镲']}
synth = load(R + r'\合成器.mp3'); hi = load(R + r'\合成器分线\高音线.mp3')
for x in (synth, hi):   # 11025 Hz 尖峰就在 22050 采样的奈奎斯特上，降采样时已滤掉；保险起见再陷一下 10 kHz 以上没意义，跳过
    pass
# 11-14 第六版（用户：能拆的都拆出来，10 行）：弹拨、木管簧片从“合成器中音”里拿出来各成一行；
# “军鼓”按 MIDI（参考MIDI\高还原.mid）其实大多是拍手，改叫拍手。
# 11-14 第十版（用户：舞台段 32 秒有明显的搓碟）：搓碟 = MIDI 轨 4 的鼓 29（Scratch Push），每四小节最后一拍两下（格 12、14），
# 前奏第 7–8 小节一串 8 下。声音全在“底鼓”分轨里（第二下比前一小节同位置响 46 dB）。按 MIDI 时刻把底鼓分轨切出来成一行：
# 第一下和第 4 拍底鼓叠在一起，从起音后 50 ms 起算搓碟（底鼓的“咚”留在底鼓行）；不在拍上的从起音前 40 ms 起（实际声音比 MIDI 早约 20 ms）；到起音后 270 ms。
import pretty_midi as _pm, warnings as _w
_w.filterwarnings('ignore')
SCR = sorted(n.start - 0.025 for n in _pm.PrettyMIDI(os.path.join(HERE, '..', '参考MIDI', '高还原.mid')).instruments[4].notes)
_BAR = 4 * 60 / 105
def scr_gate(n, sr):
    g = np.zeros(n)
    for t in SCR:
        on_beat = round((t % _BAR) / (_BAR / 16)) % 4 == 0
        g[max(0, int((t + (0.05 if on_beat else -0.04)) * sr)):int((t + 0.27) * sr)] = 1
    k = np.hanning(max(3, int(0.006 * sr))); return np.clip(np.convolve(g, k / k.sum(), 'same'), 0, 1)
_kick = dr['底鼓'] + (load(R + r'\_roformer\鼓组.wav') - sum(dr.values())); _g = scr_gate(len(_kick), SR)
ROWS = {   # 和 配乐.py 一致
    '踩镲': dr['踩镲'] + dr['叮叮镲'] + dr['碎音镲'],
    '底鼓': _kick * (1 - _g),
    '搓碟': _kick * _g,
    '拍手': dr['军鼓'],
    '贝斯': load(R + r'\_roformer\贝斯.wav'),
    '合成器': synth - hi + sum(load(R + rf'\{k}.mp3') for k in ['弦乐', '铜管']),
    '叮咚': dr['嗵鼓'],
    '合成器高音': hi,
    '钢琴': load(R + r'\键盘.mp3'),
    '弹拨': load(R + r'\弹拨.mp3'),
    '木管': load(R + r'\木管簧片.mp3'),
}
# 11-22：合成器行里漏的正弦波（MIDI 轨 10 的基频 ±40 音分）和 配乐.py 一样挪走，再在干净的合成器声音上找起音
from scipy.signal import stft as _stft0, istft as _istft0
S10_EARLY = [(n.start - 0.025, n.end - 0.025, n.pitch) for n in _pm.PrettyMIDI(os.path.join(HERE, '..', '参考MIDI', '高还原.mid')).instruments[10].notes]
def strip_sine(x):
    fr, tt, Z = _stft0(x, SR, nperseg=2048, noverlap=2048 - 128)
    m = np.zeros(Z.shape)
    for a, b, q in S10_EARLY:
        f0 = 440 * 2 ** ((q - 69) / 12)
        m[np.ix_((fr > f0 * 2 ** (-0.4 / 12)) & (fr < f0 * 2 ** (0.4 / 12)), (tt >= a - 0.03) & (tt <= b + 0.05))] = 1.0
    k = np.hanning(9); m = np.clip(np.apply_along_axis(lambda r: np.convolve(r, k / k.sum(), 'same'), 1, m) * 1.5, 0, 1)
    _, y = _istft0(Z * (1 - m), SR, nperseg=2048, noverlap=2048 - 128)
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]
ROWS['合成器'] = strip_sine(ROWS['合成器'])
MELODIC = {'贝斯': (30, 330, 'low'), '合成器': (80, 1200, 'high'), '合成器高音': (200, 2000, 'high'), '钢琴': (80, 2000, 'high'),
           '弹拨': (150, 2000, 'high'), '木管': (150, 2000, 'high')}

P = os.path.join(HERE, 'audio', 'events_秒.json')
old = json.load(open(P, encoding='utf-8'))
bk = os.path.join(HERE, 'audio', 'events_秒_八行备份.json')
if not os.path.exists(bk): shutil.copy(P, bk)
# 扒谱音符（音高来源）：贝斯/钢琴 = basic-pitch（备份里的），合成器两行 = 合成器分线 音符.json
notes = json.load(open(R + r'\合成器分线\音符.json', encoding='utf-8'))
line = json.load(open(R + r'\合成器分线\分线.json', encoding='utf-8'))['音符线']
TR = {
    '贝斯': [(a, a + d, p) for a, v, d, p in old['贝斯'] if p is not None],
    '钢琴': [(a, a + d, p) for a, v, d, p in json.load(open(os.path.join(HERE, 'audio', 'events_秒_七行备份.json'), encoding='utf-8'))['钢琴'] if p is not None],
    '合成器高音': [(a, b, int(p)) for (a, b, p, v), l in zip(notes, line) if l == 2],
    '合成器': [(a, b, int(p)) for (a, b, p, v), l in zip(notes, line) if l < 2],
}
# 11-22：合成器扒谱里和正弦波（轨 10）同时（60 ms 内）同音名的是漏进来的正弦波，不当合成器的音高
_n0 = len(TR['合成器'])
TR['合成器'] = [(a, b, p) for a, b, p in TR['合成器'] if not any(abs(a - s) < 0.06 and p % 12 == q % 12 for s, e, q in S10_EARLY)]
print(f'  合成器扒谱：去掉正弦波的 {_n0 - len(TR["合成器"])} 个')

def rms_db(x, n=1024, hop=HOP):
    r = librosa.feature.rms(y=x.astype(np.float32), frame_length=n, hop_length=hop, center=True)[0]
    return 20 * np.log10(r.astype(np.float64) + 1e-9)
def fine_db(x):   # 5 ms 不重叠窗：定时刻用（不居中，不会提前）
    k = len(x) // HOP
    return 20 * np.log10(np.sqrt(np.mean(x[:k * HOP].reshape(k, HOP) ** 2, 1)) + 1e-9)
def refine(fine, i, back=8, fwd=8):
    """起音时刻 = 附近 5 ms 能量上升最陡的那一格（耳朵听到的“咚”）。"""
    lo = max(1, i - back); seg = fine[lo - 1:i + fwd + 1]
    return lo + int(np.argmax(np.diff(seg)))

DRUMS = {'踩镲', '底鼓', '拍手', '叮咚'}
def find_onsets(row, x):
    fine = fine_db(x)
    # 鼓：分轨干净，直接用 5 ms 能量（第一版，底鼓/军鼓每两小节一模一样，可信）
    # 有音高的行：低音一个周期 15 ms，5 ms 窗会把波形本身的起伏当新音 → 用 23 ms 窗判断“是不是真起来了”
    chk = fine if row in DRUMS else rms_db(x, 512)
    top = np.percentile(chk[chk > -90], 97)
    env = librosa.onset.onset_strength(y=x.astype(np.float32), sr=SR, hop_length=HOP, aggregate=np.median, lag=2, max_size=3)
    pk = librosa.util.peak_pick(env.astype(np.float64), pre_max=6, post_max=6, pre_avg=20, post_avg=6, delta=float(np.percentile(env, 90) * 0.35), wait=12)
    out = []
    for i in pk:
        a, b = max(0, i - 8), min(len(chk) - 1, i + 8)
        lvl = chk[i:b + 1].max()
        rise = lvl - chk[a:i + 1].min()
        if lvl < top - 30 or rise < 4: continue           # 太轻 / 没真的起来（串音、长音抖动）
        j = refine(fine, i)
        out.append((j * HOP / SR, float(np.clip((lvl - (top - 30)) / 30, 0.1, 1))))
    # 11-14 对拍图：鼓只用 起音检测.energy_onsets（上面的办法把底鼓一下标成 3 个、踩镲漏一半）；有音高的行两种办法合起来补漏
    en, _, _ = energy_onsets(x, SR)
    if row in DRUMS: return dedupe(en), fine, chk, top
    return dedupe(out + [(t, v) for t, v in en if not any(abs(t - o) < 0.07 for o, _ in out)]), fine, chk, top

def dedupe(out, gap=0.07):   # 70 ms 内只留一个
    res = []
    for t, v in sorted(out):
        if res and t - res[-1][0] < gap:
            if v > res[-1][1]: res[-1] = (t, v)
        else: res.append((t, v))
    return res

F0 = {}
def f0_track(row, x):   # 单音行（贝斯）整首测一遍音高，5 ms 一格
    if row not in F0:
        fmin, fmax, _ = MELODIC[row]
        f0, vf, _ = librosa.pyin(x.astype(np.float32), fmin=fmin, fmax=fmax, sr=SR, frame_length=4096, hop_length=HOP, center=True)
        F0[row] = librosa.hz_to_midi(f0)
    return F0[row]

def pitch_changes(row, x, db, top, fine):
    """单音行的连奏换音：音高稳定地换到另一个半音（至少 60 ms），换的那一刻算一个新音。"""
    m = f0_track(row, x); out = []
    cur = None; k = 0; n = len(m)
    while k < n:
        if np.isnan(m[k]) or db[min(k, len(db) - 1)] < top - 30: k += 1; continue
        q = int(round(m[k])); e = k
        while e < n and not np.isnan(m[e]) and abs(m[e] - q) < 0.6: e += 1
        if e - k >= 12:                                    # 稳住 60 ms 才算
            if q != cur: out.append((refine(fine, k, 6, 6) * HOP / SR, 0.5))
            cur = q; k = e
        else: k += 1
    return out

SCALE = {10, 0, 2, 3, 5, 7, 9}   # B♭ 大调（有 E♭ 没有 E）
def pitch_at(row, x, t):
    """先用可靠的来源；测出来是调外音（多半是 pyin 在混在一起的声音里测错了泛音）就换扒谱里那一刻的音，没有就不要这个音高。"""
    fmin, fmax, mode = MELODIC[row]
    tr = TR.get(row, [])
    pick = min if mode == 'low' else max
    def from_tr(win):
        near = [p for a, b, p in tr if abs(a - t) < win]
        if not near: near = [p for a, b, p in tr if a - 0.02 < t + 0.05 < b]   # 那一刻正在响的
        return pick(near) if near else None
    cand = None
    if row in MONO:
        m = f0_track(row, x); i = int((t + 0.03) * SR / HOP); w = m[i:i + 18]; w = w[~np.isnan(w)]
        if len(w): cand = int(round(np.median(w)))
    if cand is None: cand = from_tr(0.06)
    if cand is None:
        s0 = int((t + 0.02) * SR); seg = x[s0:s0 + int(0.12 * SR)]
        if len(seg) >= 2048:
            f0, vf, _ = librosa.pyin(seg.astype(np.float32), fmin=fmin, fmax=fmax, sr=SR, frame_length=2048, hop_length=256)
            f = f0[~np.isnan(f0)]
            if len(f): cand = int(round(librosa.hz_to_midi(np.median(f))))
    if cand is not None and cand % 12 not in SCALE:
        alt = from_tr(0.15)
        cand = alt if alt is not None and alt % 12 in SCALE else None
    return cand
MONO = {'贝斯'}

def piano_onsets(x):
    """11-14 用户：钢琴少好多音。和弦里新按下的音整体能量不一定涨（前面的音还在响），所以按音高分别看：
    CQT 每个半音 20 ms 内涨 8 dB 且够响 = 有音按下；再只留 basic-pitch 扒谱 ±50 ms 内也有音起的（叠层段两种方法共同认出 144 个，原来只标了 92 个）。"""
    C = np.abs(librosa.cqt(x.astype(np.float32), sr=SR, hop_length=HOP, fmin=librosa.note_to_hz('C2'), n_bins=72, bins_per_octave=12))
    D = 20 * np.log10(C + 1e-6); top = np.percentile(D.max(0), 97)
    rise = np.pad(D[:, 4:] - D[:, :-4], ((0, 0), (4, 0)))
    good = (rise > 8) & (D > top - 30)
    env = (np.maximum(rise, 0) * good).sum(0)
    pk = librosa.util.peak_pick(env.astype(np.float64), pre_max=6, post_max=6, pre_avg=10, post_avg=6, delta=float(np.percentile(env[env > 0], 50)), wait=14)
    bp = np.array(sorted(a for a, b, p in TR['钢琴']))
    out = []
    for i in pk:
        t = i * HOP / SR
        if not good[:, i].any() or not len(bp) or np.min(np.abs(bp - t)) > 0.05: continue
        lv = D[:, i:i + 6].max(); out.append((t, float(np.clip((lv - (top - 30)) / 30, 0.1, 1))))
    return dedupe(out)

ev = {}
for row, x in ROWS.items():
    ons, fine, db, top = find_onsets(row, x)
    if row == '钢琴': ons = piano_onsets(x)
    if row in MONO:
        pc = pitch_changes(row, x, db, top, fine)
        ons = dedupe(ons + [(t, v) for t, v in pc if not any(abs(t - o) < 0.07 for o, _ in ons)])
        print(f'  {row} 连奏换音 {len(pc)} 处')
    arr = []
    for k, (t, v) in enumerate(ons):
        nxt = ons[k + 1][0] if k + 1 < len(ons) else t + 0.5
        # 时长：降到起音峰值 −14 dB 或下一个起音
        i = int(t * SR / HOP); pk = db[i:i + 10].max(); j = i + 1
        while j < len(db) and db[j] > pk - 14 and j - i < 200: j += 1
        dur = min(nxt - t, (j - i) * HOP / SR)
        p = pitch_at(row, x, t) if row in MELODIC else None
        # 测不出音高的（合成器中音里的弦乐/铜管等）照样画垫子，不写音名（11-14 自检：这样丢了 26 个听得到的音）
        arr.append([round(t, 3), round(v, 2), round(max(dur, 0.05), 3), p])
    if row in ('合成器高音', '合成器'):   # 连奏换音：扒谱有新音、声音里 70 ms 内没起音
        have = np.array([a[0] for a in arr])
        add = 0
        for a, b, p in TR[row]:
            if len(have) and np.min(np.abs(have - a)) < 0.07: continue
            i = int(a * SR / HOP)
            if db[i:i + 10].max() < top - 30: continue
            arr.append([round(a, 3), 0.5, round(b - a, 3), p]); add += 1
        arr.sort(key=lambda e: e[0]); print(f'  {row} 连奏换音补 {add} 个')
    # 同一刻（70 ms 内）多个音：旋律留最高、贝斯留最低；同一个音 150 ms 内又冒一次（起音和换音各测到一回）只留前一个
    mode = MELODIC.get(row, (0, 0, 'vel'))[2]; m2 = []
    for e in arr:
        if m2 and (e[0] - m2[-1][0] < 0.07 or (e[3] is not None and e[3] == m2[-1][3] and e[0] - m2[-1][0] < 0.15)):
            o = m2[-1]
            if e[3] != o[3] and e[0] - o[0] < 0.07 and ((mode == 'high' and e[3] > o[3]) or (mode == 'low' and e[3] < o[3])): o[3] = e[3]
            o[1] = max(o[1], e[1]); o[2] = round(max(o[2], e[0] + e[2] - o[0]), 3)
        else: m2.append(list(e))
    arr = m2
    ev[row] = arr

# ---------- 11-14 第六版：参考 MIDI（参考MIDI\高还原.mid，网友扒的；MIDI 时间 + SH = 原曲时间）修正 ----------
# 真实拍子：105 BPM 4/4，小节从 0 秒起每 2.2857 秒（底鼓重拍每 4 格一下、拍手在 2/4 拍、句首落小节头，MIDI 也是 4/4 105）。
import pretty_midi, warnings
warnings.filterwarnings('ignore')
MID = os.path.join(HERE, '..', '参考MIDI', '高还原.mid')
SH = json.load(open(os.path.join(HERE, '..', '参考MIDI', '对齐.json')))['shift']
pm = pretty_midi.PrettyMIDI(MID); MI = pm.instruments
BAR = 4 * 60 / 105
mnotes = lambda k: [(n.start + SH, n.end + SH, n.pitch, n.velocity) for n in MI[k].notes]
def near(t, ts, tol): return len(ts) and np.min(np.abs(np.asarray(ts) - t)) < tol

# 1) 每小节按这一行自己的电平把关：比这一行常见的小节低 28 dB 以上 = 只有串音（前奏里底鼓、军鼓分轨里漏进来的康加鼓）
def bar_gate(row, arr):
    x = ROWS[row]; nb = int(np.ceil(159.5 / BAR))   # 原曲 159.4 秒；后面补的零不算
    lv = np.array([10 * np.log10(np.mean(x[int(b * BAR * SR):int((b + 1) * BAR * SR)] ** 2) + 1e-12) for b in range(nb)])
    ok = lv >= np.percentile(lv, 95) - 28
    keep = [e for e in arr if ok[min(nb - 1, int(e[0] / BAR))]]
    return keep, len(arr) - len(keep)
for row in ev:
    ev[row], n = bar_gate(row, ev[row])
    if n: print(f'  {row}：{n} 个音在只有串音的小节里，去掉')

# 2) 踩镲：MIDI 踩镲（轨 0）没响的小节不画（前奏里只有康加鼓，踩镲分轨里那些是串音）
hb = {int(t / BAR) for t, *_ in mnotes(0)}
n0 = len(ev['踩镲']); ev['踩镲'] = [e for e in ev['踩镲'] if int(e[0] / BAR) in hb]; print(f'  踩镲：MIDI 没有踩镲的小节去掉 {n0 - len(ev["踩镲"])} 个')

# 3) 拍手：位置照 MIDI 的拍手（轨 2）+ 军鼓（轨 3），时刻对到分轨里 40 ms 内的起音；分轨里其它“军鼓”多是踩镲/康加串音（力度中位 0.66 vs 0.97）
clap_on, *_ = energy_onsets(ROWS['拍手'], SR, rise_db=3, floor_db=40)
co = np.array([t for t, v in clap_on])
new = []
for t, e, p, v in sorted(mnotes(2) + mnotes(3)):
    if len(co) and np.min(np.abs(co - t)) < 0.04: t = float(co[np.argmin(np.abs(co - t))])
    new.append([round(t, 3), round(v / 127, 2), 0.1, None])
# MIDI 没扒的加花：分轨里力度 ≥ 0.85、MIDI 40 ms 内没有的（副歌前第 32、56 小节那一串、段落最后一格）。
# 前奏（第 8 小节以前没有鼓）里那些在第 2、4 拍的是康加鼓串进来的，不要。
mt = np.array([e[0] for e in new]); fill = [e for e in ev['拍手'] if e[1] >= 0.85 and e[0] >= 8 * BAR and np.min(np.abs(mt - e[0])) > 0.04]
print(f'  拍手：分轨起音 {len(ev["拍手"])} 个 → 照 MIDI {len(new)} 个 + MIDI 没扒的加花 {len(fill)} 个')
ev['拍手'] = sorted(new + [list(e) for e in fill])

# 4) 弹拨：音高和时刻照 MIDI 竖琴（轨 11）；它的声音多半被拆进了 键盘/合成器高音 分轨，那两行里只跟竖琴对得上的音挪过来
harp = mnotes(11)
other = [n for k in (7, 8, 9, 10, 12, 13, 15, 16) for n in mnotes(k)]
def only_harp(t, p):
    h = any(abs(a - t) < 0.05 and q % 12 == p % 12 for a, b, q, v in harp)
    o = any(abs(a - t) < 0.05 and q % 12 == p % 12 for a, b, q, v in other)
    return h and not o
# 11-14 第七版：弹拨行不要了（用户），它的声音留在 键盘/合成器 分轨里照样放，所以这些音不挪走、照画
for row in ():
    n0 = len(ev[row]); ev[row] = [e for e in ev[row] if e[3] is None or not only_harp(e[0], e[3])]
    print(f'  {row}：{n0 - len(ev[row])} 个其实是弹拨（竖琴），挪走')
# ev['弹拨'] 第七版不再输出
ev['搓碟'] = [[round(t - (0 if round((t % _BAR) / (_BAR / 16)) % 4 == 0 else -0.025), 3), 1.0, 0.25, None] for t in SCR]   # 不在拍上的那下，分轨里的搓声比 MIDI 晚约 25 ms（自检对拍量的）   # 第十版：搓碟照 MIDI 时刻

# 5) 贝斯：MIDI 无品贝斯（轨 16，C1 以上）有、我们 60 ms 内没标的，分轨里那个音高确实有声音就补上
Cb = np.abs(librosa.cqt(ROWS['贝斯'].astype(np.float32), sr=SR, hop_length=HOP * 4, fmin=librosa.midi_to_hz(24), n_bins=48, bins_per_octave=12))
Db = 20 * np.log10(Cb + 1e-6); btop = np.percentile(Db.max(0), 97)
have = np.array([e[0] for e in ev['贝斯']]); add = 0
for a, b, q, v in mnotes(16):
    if q < 28 or q >= 72 or near(a, have, 0.06): continue
    i = max(0, int(a * SR / HOP / 4)); w = Db[q - 24, i:i + 6]
    if not w.size or w.max() < btop - 24: continue
    ev['贝斯'].append([round(a, 3), round(v / 127, 2), round(b - a, 3), q]); add += 1
ev['贝斯'].sort(key=lambda e: e[0]); print(f'  贝斯：照 MIDI 补 {add} 个漏标的音')

# 6) 11-20 正弦波（合成器高音）：副歌里它的声音在键盘分轨，配乐.py 按 MIDI 轨 10 把它挪回正弦波行（判断条件同一个）。
#    这些音原来的垫子是从高音线分轨（副歌里只有串音）扒的，对不上 → 挪回来的音一律照 MIDI 轨 10 画，那段时间里原来的垫子去掉
# 11-22（用户：钢琴其实只响了几个音，正弦波的音都划到钢琴里去了；合成器里也漏了正弦波）：查过泛音结构——
#   正弦波 = MIDI 轨 10（主歌/僵尸段在高音线分轨，泛音 −58 dB 以下；副歌在键盘分轨，比真钢琴还响 8 dB）；
#   真钢琴 = 轨 7 旋律 + 轨 8 僵尸段和弦（键盘分轨里起音时那个音高升 20 / 12 dB）；
#   原来钢琴行的垫子副歌里一半是正弦波的音，合成器行主歌 60 个垫子里 28 个是正弦波的音。
#   → 正弦波行全照轨 10；钢琴行全照轨 7 + 轨 8（键盘分轨里起音升 3 dB 以上、或本身够响的才画）；
#     合成器行在去掉正弦波的声音上重新找起音（见上面 strip_sine），扒谱里正弦波的音不当它的音高。
from scipy.signal import stft as _stft
_fr, _tt, _Zk = _stft(ROWS['钢琴'], SR, nperseg=4096, noverlap=4096 - 256)
_Pk = np.abs(_Zk) ** 2
def _rise(a, b, q):
    f0 = 440 * 2 ** ((q - 69) / 12); fm = (_fr > f0 * 2 ** (-0.4 / 12)) & (_fr < f0 * 2 ** (0.4 / 12))
    pre = (_tt >= a - 0.12) & (_tt < a - 0.03); post = (_tt >= a + 0.01) & (_tt <= min(b, a + 0.12))
    if not pre.any() or not post.any(): return 99.0, 0.0
    lv = 10 * np.log10(_Pk[fm][:, post].mean() + 1e-15)
    return 10 * np.log10(_Pk[fm][:, post].mean() / (_Pk[fm][:, pre].mean() + 1e-15)), lv
S10 = mnotes(10)
ev['合成器高音'] = [[round(a, 3), round(v / 127, 2), round(b - a, 3), q] for a, b, q, v in sorted(S10)]
_lv7 = np.median([_rise(a, b, q)[1] for a, b, q, v in mnotes(7)])
def _ok(a, b, q):   # 起音升 3 dB 以上；或同音反复/连着弹升不起来，但本身不比轨 7 中位轻 12 dB 以上
    r, lv = _rise(a, b, q); return r > 3 or lv > _lv7 - 12
pn = [(a, b, q, v) for a, b, q, v in sorted(mnotes(7) + mnotes(8)) if _ok(a, b, q)]
n_old = len(ev['钢琴'])
ev['钢琴'] = [[round(a, 3), round(v / 127, 2), round(b - a, 3), q] for a, b, q, v in pn]
print(f'  正弦波：全照 MIDI 轨 10，{len(S10)} 个；钢琴：照轨 7+8 {len(pn)} 个（MIDI 共 {len(mnotes(7)) + len(mnotes(8))}，原来画 {n_old}）')

for row, arr in ev.items():
    seg = [a for a in arr if 57.14 <= a[0] < 102.9]
    print(f'{row}: 全曲 {len(arr)} 个，叠层段 {len(seg)} 个')
json.dump(ev, open(P, 'w', encoding='utf-8'), ensure_ascii=False)
