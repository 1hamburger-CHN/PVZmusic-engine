# 一次加载模型，批量生成网格。用法：python mv_batch.py <prep目录>=<输出.glb> ...
import sys, time, os, gc
import torch
from PIL import Image
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained('tencent/Hunyuan3D-2mv', subfolder='hunyuan3d-dit-v2-mv', variant='fp16')
pipe.enable_flashvdm()
_enc, _exp = pipe.encode_cond, pipe._export
def enc(*a, **k):
    pipe.model.to('cpu'); pipe.vae.to('cpu'); torch.cuda.empty_cache(); pipe.conditioner.to('cuda'); r = _enc(*a, **k); pipe.conditioner.to('cpu'); torch.cuda.empty_cache(); pipe.model.to('cuda'); return r
def exp(*a, **k):
    pipe.model.to('cpu'); torch.cuda.empty_cache(); pipe.vae.to('cuda'); return _exp(*a, **k)
pipe.encode_cond, pipe._export = enc, exp
for job in sys.argv[1:]:
    prep, out = job.split('=')
    if os.path.exists(out): print('skip', out, flush=True); continue
    images = {k: Image.open(f'{prep}/{k}.png').convert('RGBA') for k in ['front', 'left', 'back', 'right'] if os.path.exists(f'{prep}/{k}.png')}
    t = time.time()
    try:
        mesh = pipe(image=images, num_inference_steps=int(os.environ.get('STEPS', 30)), octree_resolution=int(os.environ.get('OCT', 384)), num_chunks=20000, generator=torch.manual_seed(12345), output_type='trimesh')[0]
        mesh.export(out); print('DONE', out, 'sec', round(time.time() - t), 'views', list(images), 'faces', len(mesh.faces), flush=True)
    except Exception as e:
        print('FAIL', out, repr(e)[:200], flush=True)
    gc.collect(); torch.cuda.empty_cache()
print('ALLDONE', flush=True)
