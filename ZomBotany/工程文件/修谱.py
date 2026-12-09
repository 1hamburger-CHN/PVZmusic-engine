"""按核对报告修网友 ZomBotany MIDI。用法: python -I zb_fix.py <ZomBotany 文件夹>
1 疑似错音：改成原曲里更响的那个音（同一下同音高的所有轨一起改）
2 风琴（DetuneOr.2）：逐音测原曲里低八度有没有同时新起的声音，有就补进「风琴低八度」轨
3 疑似漏音里 MIDI 附近没有对应音的：原曲升 ≥20 dB 的补进「补的漏音」轨（按我们的行分轨），其余进「待听」标记轨
时间一律按 MIDI 时间（原曲秒 − 0.035）。"""
import json, sys, os, collections, warnings
warnings.filterwarnings('ignore'); sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.environ.get('MUSIC_KIT', 'music-kit') + r'\lib')
import pretty_midi
from 音频工具 import Judge

Z = sys.argv[1]; OFF = 0.035
PC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
nn = lambda p: f'{PC[p % 12]}{p // 12 - 1}'
pm = pretty_midi.PrettyMIDI(os.path.join(Z, '参考', '网友MIDI.mid'))
rep = json.load(open(os.path.join(Z, '核对报告.json'), encoding='utf-8'))
U8 = lambda s: s.encode('utf-8').decode('latin-1')   # MIDI 轨名按 UTF-8 字节存中文（mido 只认 latin-1）
J = Judge(os.path.join(Z, '拆好了', '原曲.wav'))
log = []

# 1 错音
for x in [x for x in rep if x['类'] == '疑似错音']:
    to = x.get('to') or x.get('建议') or x.get('ours')
    if isinstance(to, list): to = to[0]
    if to is None:
        log.append(f'- 错音 {x["t"]:.2f}s {nn(x["p"])}：报告没给建议音高，跳过 {x}'); continue
    ro, _ = J.measure(x['t'], x['p']); rn, _ = J.measure(x['t'], int(to))
    if rn is None or ro is None or rn < 3 or rn < ro:
        log.append(f'- 错音 {x["t"]:.2f}s {nn(x["p"])}→{nn(int(to))}：不改，列待听（原音新起 {ro:.1f} dB，建议音新起 {rn:.1f} dB，建议音没有更明显的新起音）'); continue
    n_fix = 0
    for ins in pm.instruments:
        for n in ins.notes:
            if abs(n.start + OFF - x['t']) < 0.03 and n.pitch == x['p']:
                n.pitch = int(to); n_fix += 1
    log.append(f'- 错音 {x["t"]:.2f}s：{nn(x["p"])} → {nn(int(to))}（{n_fix} 个音，轨 {",".join(x["tracks"])}）')

# 2 风琴低八度
org = [i for i in pm.instruments if i.name == 'DetuneOr.2'][0]
low = pretty_midi.Instrument(program=org.program, name=U8('风琴低八度（核对补）'))
hit = tot = 0
for n in org.notes:
    tot += 1
    r, l = J.measure(n.start + OFF, n.pitch - 12)
    if r is not None and r >= 6 and l >= -20:
        hit += 1; low.notes.append(pretty_midi.Note(n.velocity, n.pitch - 12, n.start, n.end))
log.append(f'- 风琴低八度：{tot} 个风琴音里 {hit} 个在原曲里低八度也有新起的声音（升 ≥6 dB、离最响 ≤20 dB），补进「风琴低八度（核对补）」轨')
pm.instruments.append(low)

# 3 其余漏音
M = [(n.start + OFF, n.pitch) for i in pm.instruments if not i.is_drum for n in i.notes]
add = collections.defaultdict(list); listen = []; seen = set()
for x in [x for x in rep if x['类'] == '疑似漏音']:
    t, p = x['t'], x['p']; k = (round(t, 1), p)
    if k in seen: continue
    seen.add(k)
    if any(abs(mt - t) < 0.09 and mp - p in (12, 24, -12, 0) for mt, mp in M): continue
    if any(abs(mt - t) < 0.25 and mp == p for mt, mp in M): continue
    r, _ = J.measure(t, p)
    (add[x['行'][0]] if r is not None and r >= 20 else listen).append((t, p, x.get('e', t + 0.125), r))
for row, L in add.items():
    ins = pretty_midi.Instrument(program=0, name=U8(f'补的漏音·{row}'))
    for t, p, e, r in L: ins.notes.append(pretty_midi.Note(80, p, t - OFF, max(e, t + 0.1) - OFF))
    pm.instruments.append(ins)
mk = pretty_midi.Instrument(program=0, name=U8('待听·疑似漏音（先静音）'))
for t, p, e, r in listen: mk.notes.append(pretty_midi.Note(40, p, t - OFF, max(e, t + 0.1) - OFF))
pm.instruments.append(mk)
log.append(f'- 补的漏音：{sum(map(len, add.values()))} 个（' + '、'.join(f'{k} {len(v)}' for k, v in add.items()) + f'）；待听 {len(listen)} 个')
log.append('- 补的漏音清单：' + '；'.join(f'{t:.2f}s {nn(p)}' for L in add.values() for t, p, e, r in sorted(L)))

out = os.path.join(Z, '修订版.mid'); pm.write(out)
print('\n'.join(log)); print('写好', out)
json.dump(log, open(os.path.join(Z, '修订日志.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
