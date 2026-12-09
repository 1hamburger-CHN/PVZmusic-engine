"""音符_起音.py 和 自检.py 共用的起音检测（11-14 对拍图核对过：底鼓一下一个点、踩镲每个小鼓包一个点）。
能量用 5 ms 一格、再 25 ms 滑动平均（低音一个周期 15 ms，不平均会把波形起伏当新音——第一版底鼓每下标成 3 个就是这个）；
40 ms 内涨 ≥ 5 dB、离这一行最响处不到 30 dB 才算；时刻取那一段里 5 ms 能量上升最陡的一格（耳朵听到的“咚”，不会提前）。"""
import numpy as np

HOP = 110   # 22050 Hz 下 5 ms

def fine_db(x):
    k = len(x) // HOP
    return 20 * np.log10(np.sqrt(np.mean(x[:k * HOP].reshape(k, HOP) ** 2, 1)) + 1e-9)

def smooth_db(x, n=5):
    e = np.convolve(10 ** (fine_db(x) / 10), np.ones(n) / n, 'same'); return 10 * np.log10(e + 1e-12)

def energy_onsets(x, sr, t0=0.0, t1=None, rise_db=5.0, floor_db=30.0, gap=0.07, top=None):
    """返回 [(秒, 力度0–1)]，秒从 x 开头算。"""
    d = smooth_db(x); f = fine_db(x)
    if top is None:   # 按附近 ±4 秒的最响处算（B 段军鼓整体比副歌轻 10 dB，按整首算会被当成串音丢掉）
        blk = int(2 * sr / HOP); nb = len(d) // blk + 1
        bt = np.array([np.percentile(d[k * blk:(k + 1) * blk], 98) if len(d[k * blk:(k + 1) * blk]) else -100 for k in range(nb)])
        bt = np.array([bt[max(0, k - 2):k + 3].max() for k in range(nb)])
        top = np.repeat(bt, blk)[:len(d)]
        top = np.maximum(top, np.percentile(d[d > -100], 98) - 20)   # 几乎没声音的地方别把串音当音
    else: top = np.full(len(d), top)
    i0 = max(9, int(t0 * sr / HOP)); i1 = len(d) - 2 if t1 is None else min(len(d) - 2, int(t1 * sr / HOP))
    out = []; i = i0
    while i < i1:
        if d[i] > top[i] - floor_db and d[i] - d[i - 8:i].min() >= rise_db and d[i] >= d[i - 1]:
            j = i
            while j + 1 < i1 and d[j + 1] > d[j]: j += 1
            lo = max(1, i - 8); seg = f[lo - 1:j + 2]
            k = lo + int(np.argmax(np.diff(seg))) if len(seg) > 2 else i
            out.append((k * HOP / sr, float(np.clip((d[j] - (top[i] - floor_db)) / floor_db, 0.1, 1))))
            i = j + int(gap * sr / HOP)
        else: i += 1
    return out, d, top
