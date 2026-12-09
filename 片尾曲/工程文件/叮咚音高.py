import os
"""叮咚（鼓组细拆\嗵鼓）每一下的音高：起音后 0.03–0.20 s 做 FFT，在 D/F♯/A 附近找最强的基频。写回 audio/events_秒.json。"""
import json, numpy as np, soundfile as sf
B = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
x, sr = sf.read(B + r'\鼓组细拆\嗵鼓.wav'); x = x.mean(1) if x.ndim > 1 else x
ev = json.load(open('audio/events_秒.json', encoding='utf-8'))
cand = np.array([50, 54, 57, 62, 66, 69])   # 只在 D、F♯、A（3、4 两个八度）里挑：全频段搜过一遍，94% 落在 A3 F♯4 D4，其余是串音
f0 = 440 * 2 ** ((cand - 69) / 12)
cnt = {}
for e in ev['叮咚']:
    a = int((e[0] + 0.03) * sr); b = a + int(0.17 * sr)
    seg = x[a:b] * np.hanning(b - a)
    S = np.abs(np.fft.rfft(seg, 1 << 15)); fr = np.fft.rfftfreq(1 << 15, 1 / sr)
    amp = np.array([S[np.abs(fr - f) < f * 0.025].max() for f in f0])
    p = int(cand[amp.argmax()]); e[3] = p
    cnt[p] = cnt.get(p, 0) + 1
json.dump(ev, open('audio/events_秒.json', 'w', encoding='utf-8'), ensure_ascii=False)
N = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
print({f'{N[k%12]}{k//12-1}': v for k, v in sorted(cnt.items(), key=lambda kv: -kv[1])})
