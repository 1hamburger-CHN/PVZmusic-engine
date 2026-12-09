"""有音高的几行用 basic-pitch 扒成音符（音高、起止、力度），写进 audio/events_秒.json 替换能量起音。
贝斯只留最低的一条线；钢琴、和声、主唱去掉泛音冒充的音。鼓类几行不动（没有音高）。"""
import json, logging, sys, warnings, os
sys.path.insert(0, os.environ.get('STEMS_ROOT', 'stems') + r'\脚本')
logging.disable(logging.WARNING); warnings.filterwarnings('ignore')
sys.stdout.reconfigure(encoding='utf-8')
from 合成器分线 import transcribe, deghost
B = os.environ.get('STEMS_ROOT', 'stems') + r'\结果\实拆\ZombiesOnYourLawn_分族11_人声'
ROWS = {'贝斯': (B + r'\_roformer\贝斯.wav', 0.4, 0.2), '钢琴': (B + r'\键盘.mp3', 0.45, 0.25),
        '和声': (B + r'\人声细拆\和声.wav', 0.5, 0.3), '向日葵': (B + r'\人声细拆\主唱.wav', 0.5, 0.3)}
ev = json.load(open('audio/events_秒.json', encoding='utf-8'))
for nm, (p, on, fr) in ROWS.items():
    notes = deghost(transcribe(p, on, fr), 0.6)
    if nm == '贝斯':   # 同一时刻只留最低音
        notes = [n for n in notes if not any(m[2] < n[2] and m[0] <= n[0] + 0.03 and m[1] >= n[0] + 0.03 for m in notes)]
    if nm in ('和声', '向日葵'):   # 人声：同一时刻只留最响的一个音（扒谱会把颤音拆成几个）
        notes = [n for n in notes if not any(m is not n and m[3] > n[3] and m[0] <= n[0] + 0.02 and m[1] >= n[0] + 0.02 for m in notes)]
    amax = max(a for *_, a in notes) if notes else 1
    ev[nm] = [[round(s, 3), round(min(1, 0.25 + a / amax), 2), round(e - s, 3), int(pt)] for s, e, pt, a in notes]
    ps = [n[2] for n in notes]
    print(f'{nm}: {len(notes)} 个音，音高 {min(ps)}–{max(ps)}')
json.dump(ev, open('audio/events_秒.json', 'w', encoding='utf-8'), ensure_ascii=False)
