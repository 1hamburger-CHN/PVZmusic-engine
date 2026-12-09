"""11-14 第二版分行（用户：去掉人声；行太少）→ 改写 audio/events_秒.json：
  踩镲     = 鼓组细拆 踩镲 + 叮叮镲 + 碎音镲 的起音（每小节都在，−42 dB，当 drop 后唯一留下的那层）
  军鼓     = 鼓组细拆 军鼓 的起音
  合成器中音 / 合成器高音 = 合成器分线\\音符.json 按 分线.json 的 音符线（0 低 1 中 2 高；低线并进中音）
  钢琴     = 原来的 basic-pitch 音符里，只留键盘分轨在 ±20 ms 内真有起音的（扒谱多出来的约 30% 去掉）
  底鼓、贝斯、叮咚不变；去掉 军鼓+踩镲、高音点缀、和声、向日葵。
用法: python -I 音符_八行.py（在 工程文件 目录里跑）"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
B = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
FF = os.environ.get('FFMPEG_PATH', 'ffmpeg')
SR = 44100; HOP = 441
def load(p):
    if p.endswith('.wav'): return sf.read(p, always_2d=True)[0].mean(1)
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(np.float64)
def env(x):
    n = len(x) // HOP
    e = np.sqrt(np.add.reduceat(x[:n * HOP] ** 2, np.arange(0, n * HOP, HOP)) / HOP)
    db = 20 * np.log10(e + 1e-9)
    return db, np.maximum(np.diff(db, prepend=db[0]), 0)
def onsets(x):   # 和 起音.py 同一个做法
    db, fl = env(x); n = len(db)
    top = np.percentile(db[db > -90], 97) if np.any(db > -90) else -20
    ev = []; i = 1
    while i < n - 1:
        if db[i] > top - 30 and fl[i] > 4 and fl[i] >= fl[i - 1] and fl[i] >= fl[i + 1]:
            j = i + 1
            while j < n and db[j] > db[i] - 14 and j - i < 200: j += 1
            vel = float(np.clip((db[i:i + 5].max() - (top - 30)) / 30, 0.1, 1))
            ev.append([round(i * HOP / SR, 3), round(vel, 2), round((j - i) * HOP / SR, 3), None]); i += 6
        else: i += 1
    return ev

P = os.path.join(HERE, 'audio', 'events_秒.json')
ev = json.load(open(P, encoding='utf-8'))
ev['踩镲'] = onsets(sum(load(B + rf'\鼓组细拆\{k}.wav')[:SR * 160] for k in ['踩镲', '叮叮镲', '碎音镲']))
ev['军鼓'] = onsets(load(B + r'\鼓组细拆\军鼓.wav'))
notes = json.load(open(B + r'\合成器分线\音符.json', encoding='utf-8'))
line = json.load(open(B + r'\合成器分线\分线.json', encoding='utf-8'))['音符线']
assert len(line) == len(notes), (len(line), len(notes))
vmax = max(v for *_, v in notes)
ev['合成器高音'] = [[round(a, 3), round(min(1, 0.25 + v / vmax), 2), round(b - a, 3), int(p)] for (a, b, p, v), l in zip(notes, line) if l == 2]
ev['合成器中音'] = [[round(a, 3), round(min(1, 0.25 + v / vmax), 2), round(b - a, 3), int(p)] for (a, b, p, v), l in zip(notes, line) if l < 2]
_, fl = env(load(B + r'\键盘.mp3'))
real = lambda t: fl[max(0, int(t * SR / HOP) - 2):int(t * SR / HOP) + 3].max() > 3   # ±20 ms 内有起音
before = len(ev['钢琴']); ev['钢琴'] = [e for e in ev['钢琴'] if real(e[0])]
print(f'钢琴：{before} → {len(ev["钢琴"])} 个音（去掉键盘分轨里找不到起音的）')
for k in ['军鼓+踩镲', '高音点缀', '和声', '向日葵']: ev.pop(k, None)
for k in ev: print(f'  {k}: {len(ev[k])}')
json.dump(ev, open(P, 'w', encoding='utf-8'), ensure_ascii=False)
