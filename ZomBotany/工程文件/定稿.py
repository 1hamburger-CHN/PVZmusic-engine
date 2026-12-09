"""在 修订版.mid 上采纳 Gemini 核音结果（给Gemini\第1–7批.csv），每条都用原曲 CQT 量过再收，出 定稿.mid。
用法: python -I 工程文件/定稿.py   （在 ZomBotany 文件夹里跑）
采纳规则（11-29）：
  音高二选一：53.78 / 61.78 钢琴 F♯4 → G4（Gemini 高把握；G4 电平高 13 dB）
  八度：只收我们量过同意的（新起和电平都在 Gemini 说的那个八度）；4.03 s 合唱量出来 C4 更响，不改
  贝斯「延续」：删掉这一下，前一个同音延长到它的结尾；「重新弹」：保留
  有没有这个音：Gemini「有」且原曲这一下新起 ≥3 dB → 补（按备注里先提到的乐器分轨）；「有」但量不到 → 列待听；「没有」→ 不补（原 MIDI 里有的就删）
"""
import csv, glob, re, os, sys, collections, warnings
warnings.filterwarnings('ignore'); sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.environ.get('MUSIC_KIT', 'music-kit') + r'\lib')
import pretty_midi
from 音频工具 import Judge

OFF = 0.035
U8 = lambda s: s.encode('utf-8').decode('latin-1')
DE = lambda s: s.encode('latin-1').decode('utf-8', 'replace')
NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
N = {n: i for i, n in enumerate(NAMES)}
nn = lambda p: f'{NAMES[p % 12]}{p // 12 - 1}'
def pitch_of(s):
    m = re.findall(r'([A-G][♯♭]?)(-?\d)', s)[-1]; return N[m[0]] + 12 * (int(m[1]) + 1)

pm = pretty_midi.PrettyMIDI('修订版.mid')
J = Judge('拆好了/原曲.wav')
R = []
for f in sorted(glob.glob('给Gemini/第*批.csv')): R += list(csv.DictReader(open(f, encoding='utf-8-sig')))
log = []
melodic = [i for i in pm.instruments if not i.is_drum]
listen_tr = [i for i in pm.instruments if DE(i.name).startswith('待听')][0]
low_tr = [i for i in pm.instruments if DE(i.name).startswith('风琴低八度')][0]

def find(t, p, tracks):
    return [(i, n) for i in tracks for n in i.notes if abs(n.start + OFF - t) < 0.06 and n.pitch == p]

# 1 音高二选一
for r in R:
    if r['类别'] != '音高二选一': continue
    t = float(r['原曲秒']); to = pitch_of(r['回答'])
    for i, n in find(t, 66, melodic): n.pitch = to; log.append(f'- {t:.2f}s {DE(i.name)} F♯4 → {nn(to)}（Gemini：{r["备注"][:40]}…）')

# 2 八度
for r in R:
    if r['类别'] != '八度': continue
    t = float(r['原曲秒']); old = pitch_of(r['问题'].split('网友写')[1].split('，')[0]); to = pitch_of(r['回答'])
    if to == old: continue
    ro, lo = J.measure(t, old)[0], J.level(t, old); rn, ln = J.measure(t, to)[0], J.level(t, to)
    if rn > ro and ln > lo:
        hits = find(t, old, [i for i in melodic if i is not low_tr])
        for i, n in hits: n.pitch = to
        low_tr.notes = [n for n in low_tr.notes if not (abs(n.start + OFF - t) < 0.06 and n.pitch in (to, old - 12, to - 12))]
        log.append(f'- {t:.2f}s 八度 {nn(old)} → {nn(to)}（{len(hits)} 个音；量：{nn(to)} 新起 {rn:+.1f}/电平 {ln:.1f}，{nn(old)} {ro:+.1f}/{lo:.1f}）')
    else:
        log.append(f'- {t:.2f}s 八度：Gemini 说 {nn(to)}，量出来 {nn(old)} 更响（{nn(old)} 电平 {lo:.1f}、{nn(to)} {ln:.1f}），不改')

# 3 贝斯延续
bass = [i for i in pm.instruments if i.name == 'Beef FM Bs'][0]
for r in R:
    if r['类别'] != '贝斯有没有重新弹': continue
    t = float(r['原曲秒']); p = pitch_of(r['问题'])
    if not r['回答'].startswith('延续'): log.append(f'- {t:.2f}s 贝斯 {nn(p)}：重新弹，保留'); continue
    hit = [n for n in bass.notes if abs(n.start + OFF - t) < 0.06 and n.pitch == p]
    if not hit: log.append(f'- {t:.2f}s 贝斯 {nn(p)}：没找到这个音'); continue
    n = hit[0]; prev = [m for m in bass.notes if m.pitch == p and m.start < n.start - 0.01]
    if prev:
        pv = max(prev, key=lambda m: m.start); pv.end = max(pv.end, n.end)
    bass.notes.remove(n); log.append(f'- {t:.2f}s 贝斯 {nn(p)}：延续，并进前一个音')

# 4 有没有这个音
INS = ['钢琴', '风琴', '合唱', '合成器', '贝斯', '拨弦']
add = collections.defaultdict(list); still = []; dropped = 0; deleted = []
for r in R:
    if r['类别'] != '有没有这个音': continue
    t = float(r['原曲秒']); p = pitch_of(r['问题']); yes = r['回答'].startswith('有')
    in_listen = [n for n in listen_tr.notes if abs(n.start + OFF - t) < 0.06 and n.pitch == p]
    orig = find(t, p, [i for i in melodic if i is not listen_tr])
    rise = J.measure(t, p)[0]
    if in_listen:
        for n in in_listen: listen_tr.notes.remove(n)
        if yes and rise >= 3:
            pos = [(r['备注'].find(w), w) for w in INS if w in r['备注']]
            add[min(pos)[1] if pos else '其他'].append((t, p, in_listen[0].end + OFF))
        elif yes: still.append(f'{t:.2f}s {nn(p)}（Gemini 说有，原曲新起只有 {rise:+.1f} dB）')
        else: dropped += 1
    elif orig:   # 原 MIDI 里就有、核对时听不出的
        if yes: log.append(f'- {t:.2f}s {nn(p)}（{DE(orig[0][0].name)}）：Gemini 说有，保留')
        else:
            for i, n in orig: i.notes.remove(n)
            deleted.append(f'{t:.2f}s {nn(p)}（{DE(orig[0][0].name)}）')
pm.instruments.remove(listen_tr)
for k, L in add.items():
    tr = pretty_midi.Instrument(program=0, name=U8(f'补的漏音·{k}（Gemini核）'))
    for t, p, e in L: tr.notes.append(pretty_midi.Note(80, p, t - OFF, max(e, t + 0.1) - OFF))
    pm.instruments.append(tr)
log.append(f'- 疑似漏音：补 {sum(map(len, add.values()))} 个（' + '、'.join(f'{k} {len(v)}' for k, v in add.items()) + f'），Gemini 说没有的 {dropped} 个不补')
if deleted: log.append('- 原 MIDI 里删掉（Gemini 说原曲没有）：' + '；'.join(deleted))
log.append('- 还没定（列在这里，没进 MIDI）：' + ('；'.join(still) if still else '无'))
log.append(f'- 风琴低八度轨剩 {len(low_tr.notes)} 个')
pm.write('定稿.mid')
open('定稿日志.md', 'w', encoding='utf-8').write('# 定稿日志（采纳 Gemini 核音，11-29）\n\n' + '\n'.join(log) + '\n')
print('\n'.join(log))
