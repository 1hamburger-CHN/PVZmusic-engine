# AI 网格 → 片子能用的模型：去碎片、配准到三视图、算每个顶点该用哪张视图的颜色，输出二进制 + 配置。
# 用法：python mv_finish.py <raw.glb> <prep目录> <三视图原图(可放大版)> <放大倍数> <输出前缀> [面数上限]
# 片内坐标：朝 -z，地面 y=-1.02，头顶 y≈.62，腰带约在 y=0。
import sys, json
import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ni
import fast_simplification

raw, prep, sheet, up, out = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
MAXF = int(sys.argv[6]) if len(sys.argv) > 6 else 700000
NOBROWN = len(sys.argv) > 8 and sys.argv[8] == 'nobrown'
UNIT = len(sys.argv) > 7 and sys.argv[7] == 'unit'   # 部件：高度归一到 1、中心在原点
GROUND, TOP = (-.5, .5) if UNIT else (-1.02, .62)

m = trimesh.load(raw, force='mesh')
print('raw', len(m.vertices), len(m.faces), m.bounds.tolist())
parts = m.split(only_watertight=False)
big = max(len(p.faces) for p in parts)
import os
MINC = float(os.environ.get('MINC', '.002')); keep = [p for p in parts if len(p.faces) > big * MINC]
print('components', len(parts), '->', len(keep))
m = trimesh.util.concatenate(keep)
if len(m.faces) > MAXF:
    v, f = fast_simplification.simplify(np.asarray(m.vertices, np.float32), np.asarray(m.faces), target_count=MAXF)
    m = trimesh.Trimesh(v, f, process=True)
    print('simplified', len(m.vertices), len(m.faces))
trimesh.smoothing.filter_taubin(m, lamb=.5, nu=-.53, iterations=6)

info = json.load(open(f'{prep}/views.json'))
VIEWS = [k for k in ['front', 'left', 'back'] if k in info['views']]
mask = {k: np.array(Image.open(f'{prep}/{k}.png'))[..., 3] > 128 for k in VIEWS}

def splat(a, b, s, dx, dy, shape):
    g = np.zeros(shape, bool); X = np.round(a * s + dx).astype(int); Y = np.round(-b * s + dy).astype(int); ok = (X >= 0) & (X < shape[1]) & (Y >= 0) & (Y < shape[0]); g[Y[ok], X[ok]] = True
    return ni.binary_closing(g, iterations=3)

def fit(a, b, msk):
    # 下采样到 512 做粗搜
    k = 512 / msk.shape[0]; sm = np.array(Image.fromarray(msk).resize((512, 512), Image.NEAREST))
    ys, xs = np.where(sm); s0 = (ys.max() - ys.min()) / (b.max() - b.min()); best = (-1, None)
    for ds in np.linspace(.96, 1.04, 9):
        s = s0 * ds; dx0 = (xs.max() + xs.min()) / 2 - s * (a.max() + a.min()) / 2; dy0 = (ys.max() + ys.min()) / 2 + s * (b.max() + b.min()) / 2
        for ddx in np.arange(-10, 11, 2.5):
            for ddy in np.arange(-10, 11, 2.5):
                g = splat(a, b, s, dx0 + ddx, dy0 + ddy, sm.shape); iou = (g & sm).sum() / max(1, (g | sm).sum())
                if iou > best[0]: best = (iou, (s / k, (dx0 + ddx) / k, (dy0 + ddy) / k))
    return best

V = np.asarray(m.vertices)
# 找朝向：四个绕 y 旋转里，正面、侧面、背面轮廓都最像的那个
rots = {0: lambda p: p, 90: lambda p: np.c_[p[:, 2], p[:, 1], -p[:, 0]], 180: lambda p: np.c_[-p[:, 0], p[:, 1], -p[:, 2]], 270: lambda p: np.c_[-p[:, 2], p[:, 1], p[:, 0]]}
# 片内坐标下：正面相机在 -z，图像向右 = -x；背面相机在 +z，图像向右 = +x；左视相机在 -x，图像向右 = +z
scores = {}
for ang, fn in rots.items():
    P = fn(V); subs = P[np.random.default_rng(1).choice(len(P), min(150000, len(P)), replace=False)]
    ii = [fit(A, subs[:, 1], mask[k])[0] for k, A in [('front', -subs[:, 0]), ('left', subs[:, 2]), ('back', subs[:, 0])] if k in VIEWS]
    scores[ang] = (sum(ii), *ii)
print('orient', {k: [round(x, 3) for x in v] for k, v in scores.items()})
ang = max(scores, key=lambda k: scores[k][0]); P = rots[ang](V)
k = (TOP - GROUND) / (P[:, 1].max() - P[:, 1].min()); P = (P - np.array([0, P[:, 1].min(), 0])) * k + np.array([0, GROUND, 0])
P[:, 0] -= (P[:, 0].max() + P[:, 0].min()) / 2
P[:, 2] -= (P[:, 2].max() + P[:, 2].min()) / 2 if UNIT else np.median(P[(P[:, 1] > -.1) & (P[:, 1] < .1), 2])
m.vertices = P
faces = np.asarray(m.faces)
N = np.asarray(m.vertex_normals)

# 每张视图：世界坐标 → 放大后三视图里的归一化坐标
Tm = {}
subs = P[np.random.default_rng(2).choice(len(P), min(200000, len(P)), replace=False)]
for key, A in [('front', -subs[:, 0]), ('left', subs[:, 2]), ('back', subs[:, 0])]:
    if key not in VIEWS: continue
    iou, (s, dx, dy) = fit(A, subs[:, 1], mask[key]); vw = info['views'][key]
    # 预处理画布 → 原图像素：加上 X0/Y0；再乘放大倍数
    Tm[key] = {'iou': float(iou), 's': float(s), 'dx': float(dx + vw['X0']), 'dy': float(dy + vw['Y0'])}
    print(key, 'iou', round(iou, 3), Tm[key])

# 可见性：简单 z 缓冲（点足够密），挡住的视图权重归零
def vis(a, b, depth, res=640):
    lo = min(a.min(), b.min()); hi = max(a.max(), b.max()); gx = ((a - lo) / (hi - lo) * (res - 1)).astype(int); gy = ((b - lo) / (hi - lo) * (res - 1)).astype(int)
    Z = np.full((res, res), np.inf); np.minimum.at(Z, (gy, gx), depth); Z = ni.minimum_filter(Z, 3)
    return depth <= Z[gy, gx] + .022

W = np.zeros((len(P), 4), np.float32)    # front, side, back, 备用
Vf = vis(P[:, 0], P[:, 1], P[:, 2]); Vb = vis(P[:, 0], P[:, 1], -P[:, 2]); Vl = vis(P[:, 2], P[:, 1], P[:, 0]); Vr = vis(P[:, 2], P[:, 1], -P[:, 0])
pw = 4.0
W[:, 0] = Vf * np.clip(-N[:, 2], 0, 1) ** pw
W[:, 2] = Vb * np.clip(N[:, 2], 0, 1) ** pw
side = np.where(N[:, 0] < 0, Vl, Vr) * np.abs(N[:, 0]) ** pw
W[:, 1] = side * 1.15                    # 侧面图略占优，减少正面图被拉长
if not UNIT:                             # 脸只用正面图：侧面图的头发投到脸上会变成条纹；胸口前襟同理
    faceF = (P[:, 1] > .42) & (N[:, 2] < -.12) & (np.abs(P[:, 0]) < .1)
    W[faceF, 1] = 0; W[faceF, 0] += .05
if 'left' not in VIEWS: W[:, 1] = 0; W[:, 0] += .02
# 全被挡住的顶点：退回到法线最对得上的视图
zero = W[:, :3].sum(1) < 1e-3
W[zero, 0] = np.clip(-N[zero, 2], 0, 1) + .01; W[zero, 2] = np.clip(N[zero, 2], 0, 1) + .01; W[zero, 1] = np.abs(N[zero, 0]) + .01
if os.environ.get('SKINFIX'):
    # 侧面图里挡在身前的手会被投到后面的衣服上；脸侧会混进侧面图的眼睛（重影）。按颜色和位置把这些侧面权重去掉
    sh0 = np.array(Image.open(sheet).convert('RGB').resize((info['W'], info['H']), Image.BILINEAR)).astype(np.float32)
    t = Tm['left']; X = np.clip((P[:, 2] * t['s'] + t['dx']).astype(int), 0, info['W'] - 1); Y = np.clip((-P[:, 1] * t['s'] + t['dy']).astype(int), 0, info['H'] - 1); cs0 = sh0[Y, X]
    skin = (cs0[:, 0] > 150) & (cs0[:, 0] - cs0[:, 2] > 28) & (cs0[:, 0] >= cs0[:, 1])
    if UNIT:
        bad = (N[:, 2] < -.15) & (np.abs(P[:, 0]) < .3) & (P[:, 1] > -.36) & (P[:, 1] < .16)
    else:
        hand = (np.abs(P[:, 0]) > .205) & (P[:, 1] < -.1) & (P[:, 1] > -.45)
        bad = skin & ~hand & (P[:, 1] < .3)
    print('skinfix side weights removed', int(bad.sum()))
    W[bad, 1] = 0; fb = bad & (W[:, :3].sum(1) < 1e-3); W[fb, 0] = np.clip(-N[fb, 2], 0, 1) + .02; W[fb, 2] = np.clip(N[fb, 2], 0, 1) + .02
W[:, :3] /= W[:, :3].sum(1, keepdims=True)
# 权重沿网格磨平一点，接缝不至于太硬
adj = trimesh.smoothing.laplacian_calculation(m, equal_weight=True)
for _ in range(3): W[:, :3] = adj.dot(W[:, :3])

KEEP = os.environ.get('KEEP')   # 只留这些框里的部分（局部坐标 x0,x1,y0,y1;...），切掉伸出去的皮带
if KEEP:
    bx = [[float(v) for v in b.split(',')] for b in KEEP.split(';')]; ok = np.zeros(len(P), bool)
    for x0, x1, y0, y1 in bx: ok |= (P[:, 0] > x0) & (P[:, 0] < x1) & (P[:, 1] > y0) & (P[:, 1] < y1)
    f2 = faces[ok[faces].all(1)]; mm = trimesh.Trimesh(P, f2, process=False); pp = mm.split(only_watertight=False); bigp = max(len(q.faces) for q in pp); pp = [q for q in pp if len(q.faces) > bigp * .005]; mm2 = trimesh.util.concatenate(pp); tree = __import__('scipy.spatial', fromlist=['cKDTree']).cKDTree(P); _, ids = tree.query(mm2.vertices); W = W[ids]; N = N[ids]; P = np.asarray(mm2.vertices); faces = np.asarray(mm2.faces); print('keep faces', len(faces))
if NOBROWN:
    # 用正面图和侧面图取样判断顶点颜色：棕色皮革的三角形删掉，再只留大块
    sh1 = np.array(Image.open(sheet).convert('RGB').resize((info['W'], info['H']), Image.BILINEAR)).astype(np.float32)
    def samp(key, A):
        t = Tm[key]; X = np.clip((A * t['s'] + t['dx']).astype(int), 0, info['W'] - 1); Y = np.clip((-P[:, 1] * t['s'] + t['dy']).astype(int), 0, info['H'] - 1); return sh1[Y, X]
    cf = samp('front', -P[:, 0]); cs = samp('left', P[:, 2]) if 'left' in VIEWS else cf
    col = (cf * W[:, :1] + cs * W[:, 1:2] + cf * W[:, 2:3]) / np.maximum(1e-4, W[:, :3].sum(1, keepdims=True))
    brown = ((col[:, 0] - col[:, 2]) > 22) & (col.mean(1) < 112)
    kill = brown[faces].sum(1) >= 2; keepF = faces[~kill]
    mm = trimesh.Trimesh(P, keepF, process=False); pp = mm.split(only_watertight=False); bigp = max(len(q.faces) for q in pp); pp = [q for q in pp if len(q.faces) > bigp * .01]
    mm2 = trimesh.util.concatenate(pp); tree = __import__('scipy.spatial', fromlist=['cKDTree']).cKDTree(P); _, ids = tree.query(mm2.vertices); W = W[ids]; N = N[ids]; P = np.asarray(mm2.vertices); faces = np.asarray(mm2.faces); print('nobrown faces', len(faces))
W[:, 3] = np.abs(N[:, 2]) if 'left' not in VIEWS else np.maximum(np.abs(N[:, 2]), np.abs(N[:, 0]))   # 贴图可信度：斜着的地方会拉丝，片元里换成模糊后的本地颜色
P32, N32, W32, F32 = P.astype(np.float32), N.astype(np.float32), W.astype(np.float32), faces.astype(np.uint32)
with open(out + '.bin', 'wb') as f:
    for arr in (P32, N32, W32, F32): f.write(arr.tobytes())
# 从放大的三视图裁三块，存 jpg
im = Image.open(sheet).convert('RGB'); UW, UH = im.size; cuts = {}
for key in VIEWS:
    bb = info['views'][key]['bbox']; pad = 12; x0, y0, x1, y1 = max(0, bb[0] - pad), max(0, bb[1] - pad), min(info['W'], bb[2] + pad), min(info['H'], bb[3] + pad)
    crop = im.crop((int(x0 * up), int(y0 * up), int(x1 * up), int(y1 * up)))
    # 白底绝不能进贴图：前景往里收一点，外面用最近的前景颜色填满，配准差几个像素也不会露白
    vw = info['views'][key]; mk1 = np.zeros((info['H'], info['W']), bool); ms = mask[key]; yy0, xx0 = max(0, vw['Y0']), max(0, vw['X0']); yy1, xx1 = min(info['H'], vw['Y0'] + ms.shape[0]), min(info['W'], vw['X0'] + ms.shape[1]); mk1[yy0:yy1, xx0:xx1] = ms[yy0 - vw['Y0']:yy1 - vw['Y0'], xx0 - vw['X0']:xx1 - vw['X0']]
    mkc = np.array(Image.fromarray(mk1[int(y0):int(y1), int(x0):int(x1)]).resize(crop.size, Image.NEAREST)); mkc = ni.binary_erosion(mkc, iterations=int(2 * up))
    arr = np.array(crop); idx = ni.distance_transform_edt(~mkc, return_distances=False, return_indices=True); arr = arr[idx[0], idx[1]]
    Image.fromarray(arr).save(f'{out}_{key}.jpg', quality=93); t = Tm[key]
    # u = (A * s + dx - x0) / (x1 - x0)；v = (-y * s + dy - y0) / (y1 - y0)，A 的符号见上面
    cuts[key] = {'su': t['s'] / (x1 - x0), 'ou': (t['dx'] - x0) / (x1 - x0), 'sv': -t['s'] / (y1 - y0), 'ov': (t['dy'] - y0) / (y1 - y0), 'iou': t['iou']}
if 'left' not in VIEWS:   # 只有一张图：侧面也用正面图（反正权重是 0，这里只是让贴图齐全）
    import shutil; shutil.copy(f'{out}_front.jpg', f'{out}_left.jpg'); cuts['left'] = dict(cuts['front'])
if 'back' not in VIEWS:   # 没有背面图：正面图穿透过去，当背面用
    im.crop((0, 0, 1, 1)); import shutil; shutil.copy(f'{out}_front.jpg', f'{out}_back.jpg'); c = cuts['front']; cuts['back'] = {'su': -c['su'], 'ou': c['ou'], 'sv': c['sv'], 'ov': c['ov'], 'iou': c['iou']}
json.dump({'nv': len(P32), 'nf': len(F32), 'maps': cuts, 'bounds': [P.min(0).tolist(), P.max(0).tolist()]}, open(out + '.json', 'w'), indent=1)
print('done', out, 'v', len(P32), 'f', len(F32), 'bounds', P.min(0).round(3).tolist(), P.max(0).round(3).tolist())
# 量出两只拳头的位置，给握把定位
for sgn, nm in [(1, '+x'), (-1, '-x')]:
    q = P[(P[:, 0] * sgn > .2) & (P[:, 1] < .05) & (P[:, 1] > -.3)]
    if len(q):
        lo = q[q[:, 1] < q[:, 1].min() + .09]; print('fist', nm, 'center', lo.mean(0).round(3).tolist(), 'ymin', round(float(q[:, 1].min()), 3))
