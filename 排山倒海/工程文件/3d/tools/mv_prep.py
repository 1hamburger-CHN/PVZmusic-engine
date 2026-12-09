# 把一张白底三视图切成 Hunyuan3D 要的 front/left/back 三张方形 RGBA，并记下每张的切法（贴图投影时用）
# 用法：python mv_prep.py <三视图.png> <输出目录> [x切点1 x切点2]
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ni

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
im = np.array(Image.open(src).convert('RGB')).astype(np.float32)
H, W = im.shape[:2]
# 白底：离白色的距离，再连通域填洞。亮色布料靠连通性保住
dist = (255 - im).max(axis=2)
fg = dist > 16
fg = ni.binary_closing(fg, iterations=2)
bgl, n = ni.label(~fg)
border = set(np.unique(np.concatenate([bgl[0], bgl[-1], bgl[:, 0], bgl[:, -1]]))) - {0}
bg = np.isin(bgl, list(border))
# 拳头之间、手臂和身体之间封闭的白底空洞也算背景
for i in range(1, n + 1):
    if i in border: continue
    m = bgl == i
    if m.sum() > 60 and dist[m].mean() < 12: bg |= m
mask = ~bg
mask = ni.binary_opening(mask, iterations=1)
if len(sys.argv) > 4: cuts = [int(sys.argv[3]), int(sys.argv[4])]
else:
    cols = mask.sum(axis=0); gaps = []; i = 0
    while i < W:
        if cols[i] == 0:
            j = i
            while j < W and cols[j] == 0: j += 1
            if i > 0 and j < W: gaps.append((j - i, (i + j) // 2))
            i = j
        else: i += 1
    gaps.sort(reverse=True); cuts = sorted(g[1] for g in gaps[:2])
print('cuts', cuts)
spans = [(0, cuts[0]), (cuts[0], cuts[1]), (cuts[1], W)]
names = ['front', 'left', 'back']
alpha = ni.gaussian_filter(mask.astype(np.float32), .7)
info = {'src': src, 'W': W, 'H': H, 'views': {}}
for nm, (a, b) in zip(names, spans):
    m = mask[:, a:b]; ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min() + a, xs.max() + 1 + a
    h = y1 - y0; w = x1 - x0; S = int(os.environ['S']) if os.environ.get('S') else int(max(h, w) * 1.12)   # 宽物件（围栏）三张要同一比例：S=前视图的值
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    X0, Y0 = cx - S // 2, cy - S // 2
    canvas = np.zeros((S, S, 4), np.float32)
    canvas[..., :3] = 255
    sy0, sy1, sx0, sx1 = max(0, Y0), min(H, Y0 + S), max(a, X0), min(b, X0 + S)
    canvas[sy0 - Y0:sy1 - Y0, sx0 - X0:sx1 - X0, :3] = im[sy0:sy1, sx0:sx1]
    canvas[sy0 - Y0:sy1 - Y0, sx0 - X0:sx1 - X0, 3] = alpha[sy0:sy1, sx0:sx1] * 255
    Image.fromarray(canvas.clip(0, 255).astype(np.uint8), 'RGBA').save(f'{out}/{nm}.png')
    info['views'][nm] = {'S': S, 'X0': int(X0), 'Y0': int(Y0), 'bbox': [int(x0), int(y0), int(x1), int(y1)]}
    print(nm, 'S', S, 'bbox', x0, y0, x1, y1)
json.dump(info, open(f'{out}/views.json', 'w'), ensure_ascii=False, indent=1)
Image.fromarray((mask * 255).astype(np.uint8)).resize((W // 2, H // 2)).save(f'{out}/mask_preview.png')
