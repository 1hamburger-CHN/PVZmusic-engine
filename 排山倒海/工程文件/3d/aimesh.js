// AI 网格的加载与材质：tools/mv_finish.py 输出的 .bin/.json + 三张投影贴图。
// 颜色不走 UV：片元按局部坐标平面投影到正面/侧面/背面三张图，权重存在顶点上。这样能用满原图的分辨率。
import * as THREE from 'three';

const xhr = (url, type) => new Promise((ok, no) => { const q = new XMLHttpRequest(); q.open('GET', url); q.responseType = type; q.onload = () => ok(q.response); q.onerror = () => no(new Error('load ' + url)); q.send(); });
const texLoader = new THREE.TextureLoader();
const loadTex = url => new Promise((ok, no) => texLoader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; ok(t); }, undefined, () => no(new Error('tex ' + url))));

export async function loadAI(prefix, { metal = 0, bump = .004, rough = null, env = 1, hatch = [0, 1, 0], cross = [1, 0, .4] } = {}) {
  const [buf, cfg] = await Promise.all([xhr(prefix + '.bin', 'arraybuffer'), xhr(prefix + '.json', 'json')]);
  const [tF, tL, tB] = await Promise.all(['front', 'left', 'back'].map(k => loadTex(`${prefix}_${k}.jpg`)));
  const { nv, nf, maps } = cfg, P = new Float32Array(buf, 0, nv * 3), N = new Float32Array(buf, nv * 12, nv * 3), W = new Float32Array(buf, nv * 24, nv * 4), F = new Uint32Array(buf, nv * 40, nf * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aW', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(F, 1)); g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough ?? .62, metalness: 0, envMapIntensity: env, side: THREE.DoubleSide });
  const U = { tF: { value: tF }, tL: { value: tL }, tB: { value: tB }, uBump: { value: bump }, uMetal: { value: metal }, uCutOn: { value: 0 }, uCutC: { value: new THREE.Vector3() }, uCutA: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector4(maps.front.su, maps.front.ou, maps.front.sv, maps.front.ov) }, uL: { value: new THREE.Vector4(maps.left.su, maps.left.ou, maps.left.sv, maps.left.ov) }, uB: { value: new THREE.Vector4(maps.back.su, maps.back.ou, maps.back.sv, maps.back.ov) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', 'attribute vec4 aW; varying vec4 vWt; varying vec3 vObj;\n#include <common>').replace('#include <begin_vertex>', 'vWt = aW; vObj = position;\n#include <begin_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vWt; varying vec3 vObj; uniform sampler2D tF, tL, tB; uniform vec4 uF, uL, uB; uniform float uBump, uMetal, uCutOn; uniform vec3 uCutC, uCutA; vec3 pCol; float pMetal, pRough;`)
      .replace('#include <map_fragment>', `
      { vec3 w = vWt.xyz / max(1e-4, vWt.x + vWt.y + vWt.z);
        vec3 a = texture2D(tF, vec2(-vObj.x * uF.x + uF.y, vObj.y * uF.z + uF.w)).rgb, b = texture2D(tL, vec2(vObj.z * uL.x + uL.y, vObj.y * uL.z + uL.w)).rgb, c = texture2D(tB, vec2(vObj.x * uB.x + uB.y, vObj.y * uB.z + uB.w)).rgb;
        pCol = a * w.x + b * w.y + c * w.z;
        { float cf = smoothstep(.08, .34, vWt.w); if (cf < 1.) { vec3 ba = textureLod(tF, vec2(-vObj.x * uF.x + uF.y, vObj.y * uF.z + uF.w), 5.5).rgb, bb = textureLod(tL, vec2(vObj.z * uL.x + uL.y, vObj.y * uL.z + uL.w), 5.5).rgb, bc = textureLod(tB, vec2(vObj.x * uB.x + uB.y, vObj.y * uB.z + uB.w), 5.5).rgb, bl = ba * w.x + bb * w.y + bc * w.z; float n = fract(sin(dot(floor(vObj * 900.), vec3(12.9, 78.2, 37.7))) * 43758.5) - .5; pCol = mix(bl * (1. + n * .1), pCol, cf); } }
        if (uCutOn > .5) { vec3 q = vObj; q.x = abs(q.x); if (q.x > .2 && dot(q - uCutC, uCutA) > 0.) discard; if (!gl_FrontFacing) pCol *= .22; } diffuseColor.rgb = pCol;
        float mx = max(pCol.r, max(pCol.g, pCol.b)), mn = min(pCol.r, min(pCol.g, pCol.b)), sat = (mx - mn) / max(mx, 1e-3), lum = dot(pCol, vec3(.2126, .7152, .0722));
        pRough = mix(.46, .92, smoothstep(.12, .5, lum) * (1. - smoothstep(.2, .55, sat)));      // 皮革偏亮，布偏哑
        float brass = uMetal * smoothstep(.3, .5, sat) * smoothstep(.1, .3, lum) * step(pCol.b, pCol.g);
        pMetal = max(brass * .8, uMetal * (1. - smoothstep(.3, .5, sat)));
        if (uMetal > .5) { pRough = mix(.3, .46, smoothstep(.05, .4, lum)); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = pRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = pMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float hh = dot(pCol, vec3(.3, .59, .11)); vec2 dH = vec2(dFdx(hh), dFdy(hh)) * uBump; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1) * (gl_FrontFacing ? 1. : -1.); vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2); normal = normalize(abs(det) * normal - grad); }`);
  };
  m.customProgramCacheKey = () => 'aimesh';
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.hatchA = new THREE.Vector3(...hatch).normalize(); mesh.userData.hatchB = new THREE.Vector3(...cross).normalize(); mesh.userData.U = U;
  return mesh;
}
