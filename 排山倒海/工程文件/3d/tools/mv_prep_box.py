# 从白底部件图里按框切出一个物件的几个视角，生成方形 RGBA 和 views.json（格式同 mv_prep.py）
# 用法：python mv_prep_box.py <部件图.png> <输出目录> front=x0,y0,x1,y1 left=x0,y0,x1,y1 [back=...]
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ni

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
im = np.array(Image.open(src).convert('RGB')).astype(np.float32)
H, W = im.shape[:2]
info = {'src': src, 'W': W, 'H': H, 'views': {}}
for arg in sys.argv[3:]:
    nm, box = arg.split('='); x0, y0, x1, y1 = [int(v) for v in box.split(',')]
    crop = im[y0:y1, x0:x1]
    dist = (255 - crop).max(axis=2); fg = ni.binary_closing(dist > 14, iterations=2)
    lab, n = ni.label(~fg); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    # 白底下的软影也切掉：很浅又不饱和的部分
    sat = crop.max(axis=2) - crop.min(axis=2); shadow = (crop.min(axis=2) > 150) & (sat < 14) & ni.binary_dilation(bg, iterations=30)
    mask = ~(bg | shadow); mask = ni.binary_opening(mask, iterations=1)
    lab2, n2 = ni.label(mask); sizes = ni.sum(mask, lab2, range(1, n2 + 1)); keep = [i + 1 for i, s in enumerate(sizes) if s > max(sizes) * .01]; mask = np.isin(lab2, keep)
    ys, xs = np.where(mask); bx0, by0, bx1, by1 = xs.min() + x0, ys.min() + y0, xs.max() + 1 + x0, ys.max() + 1 + y0
    S = int(max(by1 - by0, bx1 - bx0) * 1.12); cx, cy = (bx0 + bx1) // 2, (by0 + by1) // 2; X0, Y0 = cx - S // 2, cy - S // 2
    canvas = np.zeros((S, S, 4), np.float32); canvas[..., :3] = 255
    alpha = np.zeros((H, W), np.float32); alpha[y0:y1, x0:x1] = ni.gaussian_filter(mask.astype(np.float32), .7)
    sy0, sy1, sx0, sx1 = max(0, Y0), min(H, Y0 + S), max(0, X0), min(W, X0 + S)
    canvas[sy0 - Y0:sy1 - Y0, sx0 - X0:sx1 - X0, :3] = im[sy0:sy1, sx0:sx1]; canvas[sy0 - Y0:sy1 - Y0, sx0 - X0:sx1 - X0, 3] = alpha[sy0:sy1, sx0:sx1] * 255
    Image.fromarray(canvas.clip(0, 255).astype(np.uint8), 'RGBA').save(f'{out}/{nm}.png')
    info['views'][nm] = {'S': S, 'X0': int(X0), 'Y0': int(Y0), 'bbox': [int(bx0), int(by0), int(bx1), int(by1)]}
    print(nm, 'S', S, 'bbox', bx0, by0, bx1, by1)
json.dump(info, open(f'{out}/views.json', 'w'), ensure_ascii=False, indent=1)
