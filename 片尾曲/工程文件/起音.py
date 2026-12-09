"""每行的起音（音符垫）：从分轨的能量包络找起音，记时间、力度、时长；高音点缀用 basic-pitch 扒的音高。
只给关键帧/画面用，字幕事实另查。输出 audio/events_秒.json：{行名: [[秒, 力度0-1, 时长, 音高或null], ...]}"""
import json, os, sys
import numpy as np, soundfile as sf
sys.stdout.reconfigure(encoding='utf-8')
B = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
SR = 44100; HOP = 441
SRC = {
    '底鼓': [B + r'\鼓组细拆\底鼓.wav'],
    '军鼓+踩镲': [B + r'\鼓组细拆\军鼓.wav', B + r'\鼓组细拆\踩镲.wav'],
    '贝斯': [B + r'\_roformer\贝斯.wav'],
    '叮咚': [B + r'\鼓组细拆\嗵鼓.wav'],
    '钢琴': [B + r'\键盘.mp3'],
    '高音点缀': [B + r'\合成器.mp3'],
    '和声': [B + r'\人声细拆\和声.wav'],
    '向日葵': [B + r'\人声细拆\主唱.wav'],
}
FF = os.environ.get('FFMPEG_PATH', 'ffmpeg')
import subprocess
def load(p):
    if p.endswith('.wav'): return sf.read(p, always_2d=True)[0].mean(1)
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(np.float64)
notes = json.load(open(B + r'\合成器分线\音符.json', encoding='utf-8'))
out = {}
for nm, ps in SRC.items():
    x = sum(load(p)[:SR * 160] for p in ps)
    n = len(x) // HOP
    e = np.sqrt(np.add.reduceat(x[:n * HOP] ** 2, np.arange(0, n * HOP, HOP)) / HOP)
    db = 20 * np.log10(e + 1e-9)
    top = np.percentile(db[db > -90], 97) if np.any(db > -90) else -20
    fl = np.maximum(np.diff(db, prepend=db[0]), 0)
    voc = nm in ('向日葵', '和声')
    ev = []
    i = 1
    while i < n - 1:
        if db[i] > top - 30 and fl[i] > (3 if voc else 4) and fl[i] >= fl[i - 1] and fl[i] >= fl[i + 1]:
            j = i + 1
            while j < n and db[j] > db[i] - 14 and j - i < 200: j += 1
            vel = float(np.clip((db[i:i + 5].max() - (top - 30)) / 30, 0.1, 1))
            ev.append([round(i * HOP / SR, 3), round(vel, 2), round((j - i) * HOP / SR, 3), None])
            i += 6 if not voc else 10
        else: i += 1
    if nm == '高音点缀':
        ev = [[round(a, 3), round(min(1, v * 1.6), 2), round(b - a, 3), int(p)] for a, b, p, v in notes]
    out[nm] = ev
    print(f'{nm}: {len(ev)} 个起音')
os.makedirs('audio', exist_ok=True)
json.dump(out, open('audio/events_秒.json', 'w', encoding='utf-8'), ensure_ascii=False)
