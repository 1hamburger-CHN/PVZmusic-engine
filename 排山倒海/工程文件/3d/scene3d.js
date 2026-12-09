// 排山倒海 · 3D 段（2026-11-11 重置）：声道归位以后，原版屋顶关从音轨画面上长出来。
// 镜头一开始和 2D 画面完全对齐（俯视，音轨图平铺在屋顶上）→ 瓦片一列列鼓起、天亮、花盆冒出、植物从后往前长出来，
// 同时镜头往左绕到植物身后 → 推近后排西瓜投手 → 甩出西瓜、镜头跟着飞 → 砸中橄榄球僵尸的头盔裂开 → 汁水糊满镜头、化开回到音轨。
// 模型全部是 Codex 三视图 → Hunyuan 网格（3d/models/），屋顶瓦片用游戏自己的 background5 贴图。
// film.js 在世界画完、字幕之前调 draw(g, cv, t)：cv 里此刻就是这一帧的 2D 音轨画面，拿来当开头那张平铺的图。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadAI } from './aimesh.js';
import { getImage } from '/引擎/画面/reanim.js';

const HERE = new URL('.', import.meta.url).href;
let S0 = 0, LEN = 12, BEAT = 0.5;
let tp, R, scene, cam, trackTex, trackMat, sun, hemi, amb, skyMat, out;
const M = {};                 // 模型
const tiles = [];             // { mesh, col, row }
let volley = [], REL = null, houseParts = [], envList = [], pots, potList = [], plants = [], zombies = [], melonpult = null, melon, halves = [], chunks, drops;

// ---------------------------------------------------------------- 小工具
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeIO = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x, k = 1.9) => { x = clamp(x); const c = k + 1; return 1 + c * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2); };   // 带回弹
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- 布局（世界单位 = 2D 画面的 100 px）
// 2D 音轨网格：x 24..1896、y 212..1040 → 世界 x -9.36..9.36、z -3.28..5.0。屋顶 5 行（游戏本来的行数）× 11 列铺在同一块地方。
const GX0 = -9.36, GZ0 = -3.28, CW = 1.7, CH = 1.656, ROWS = 5;
const colX = (c) => GX0 + CW * (c + 0.5);
const rowZ = (r) => GZ0 + CH * (r + 0.5);
const TILE_TOP = 0.12;
// 屋顶坡度照游戏源码（Board.cpp：屋顶关第 0–4 列每往左一列低 20 像素，列宽 80 → 坡度 1:4；第 5 列起是平的）
const SLOPE = 0.25, SLOPE_A = Math.atan(SLOPE);
// 真实的人字顶（侧面看）：左边 5 列从屋檐往右升到屋脊（第 5 列左边界），过了屋脊右边往下斜，僵尸从那一面爬上来
const PITCH = 0, PT = 0;   // 屋面沿行方向是平的（不把 2D 图的错觉搬进 3D）
const RIDGE_X = GX0 + 5 * CW;
const roofY = (x, z) => -SLOPE * Math.abs(RIDGE_X - x) - PT * (z - GZ0);
const ROOF = { c0: 0, c1: 13, r0: 0, r1: 4 };         // 严格照原版：5 行；左边 5 列斜坡 + 右边 9 列平顶（游戏里能种的是前 9 列，后 5 列是僵尸进场那段）
// 原版屋顶图 background5 里每块瓦的位置（量出来的）：平顶列边界、行边界；斜坡 5 列的行线是斜的（每往左 1 像素低 0.27 像素）
const BG_FLAT_X = [667, 743, 820, 900, 980, 1060, 1140, 1220, 1300, 1380], BG_SLOPE_X = [237, 337, 420, 503, 583, 667];
const BG_Y = [83, 175, 260, 343, 423, 513], BG_K = 0.27, BG_X5 = 667;
const GROUND = -7.2;
const ROAD_X = 26;                                    // 马路（僵尸来的那一侧）                                  // 两层楼下面是花园
// 站位：从后往前（音轨的左边 = 房子那头）。整列都种上（这一关的规则）
const LINEUP = ['melonpult', 'melonpult', 'magnet', 'chomper', 'tallnut'];
const POT_COLS = 8;                                     // CutScene.cpp：这一关预先摆 8 列花盆
const HERO = { col: 0, row: 2 };                        // 镜头跟的那只西瓜投手
const SIZE = { pot: 0.56, melonpult_body: 0.78, melonpult_arm: 1.07, melon: 0.44, melon_split: 0.46, magnet: 1.05, chomper: 1.2, tallnut: 1.6, pumpkin: 0.78, football: 2.15, zombie: 2.0, conehead: 2.45, buckethead: 2.3 };
const HEAD = { football: 0.86, zombie: 0.84, conehead: 0.66, buckethead: 0.7 };   // 头在模型高度的哪儿（西瓜砸这里）
const SOIL = 0.86;                                    // 花盆里土面在盆高的哪儿
const YAW = { pumpkin: Math.PI };                     // mv_finish 按轮廓找朝向，南瓜头前后轮廓一样，转反了

// 时间点（段内秒，段从一个强拍开始；120 BPM，一小节 2 秒）
const K = {
  tileA: 0.25, tileStep: 0.1, tileDur: 0.5,             // 瓦片一列列鼓起
  potA: 1.0, potStep: 0.09, potDur: 0.4,
  plantA: 1.5, plantStep: 0.16, plantDur: 0.6,
  dayA: 0.4, dayB: 2.6,
  orbitA: 0.25, gameB: 2.5, turnA: 3.0, orbitB: 4.5,     // 俯视 → 游戏原本的视角（停一下）→ 往左转到植物身后
  push: [5.6, 6.8], cock: [6.4, 7.32], fire: 7.4, release: 7.47, hit: 9.5,        // 砸中在窗口 14 第 24 行（拍点）；糊满后停一秒左右再出红字
  slowB: 10.8, splat: 9.52, cover: 9.92, reveal: 13.0,      // 砸中就糊上镜头，糊满后等红字；重放第一拍（段内 12 秒）起往下淌着化开
};

// ---------------------------------------------------------------- 初始化
export async function init({ W, H, T, EP }) {
  const cfg = EP.三维 || {};
  S0 = T(cfg.at ?? 12); LEN = cfg.len ?? 12; BEAT = (EP.BAR || 2) / 4;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.setPixelRatio(1); R.setSize(W, H, false);
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  out = cv;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);

  // 天：大球内壁渐变（夜→昼在 draw 里混）
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uDay: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform float uDay;
      void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.4 + .15, 0., 1.);
        vec3 dayC = mix(vec3(.66,.85,1.), vec3(.16,.47,.9), pow(h, .8)), nightC = mix(vec3(.10,.07,.22), vec3(.02,.02,.08), h);
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;   // 抖动，免得渐变出台阶
        gl_FragColor = vec4(mix(nightC, dayC, uDay) + n / 255., 1.); }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 96, 64), skyMat));
  await buildClouds();

  scene.fog = new THREE.Fog('#a9d4fb', 30, 110);
  hemi = new THREE.HemisphereLight('#cfe6ff', '#6b3b22', 0.6); scene.add(hemi);
  amb = new THREE.AmbientLight('#ffffff', 0.15); scene.add(amb);
  sun = new THREE.DirectionalLight('#fff1d6', 2.6); sun.position.set(-9, 15, 8); sun.target.position.set(1, 0, 0.9);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 1, far: 80 }); sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // 音轨图：平铺在屋顶上，正好填满俯视镜头
  trackTex = new THREE.Texture(); trackTex.colorSpace = THREE.SRGBColorSpace; trackTex.minFilter = THREE.LinearFilter; trackTex.generateMipmaps = false;
  trackMat = new THREE.MeshBasicMaterial({ map: trackTex, transparent: true, toneMapped: false, depthWrite: false });
  trackMat.userData.wipe = { value: -99 }; trackMat.userData.cut = { value: 0 };
  trackMat.onBeforeCompile = (s) => {
    s.uniforms.uWipe = trackMat.userData.wipe; s.uniforms.uCut = trackMat.userData.cut;
    s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vW;\n#include <common>').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vW; uniform float uWipe; uniform float uCut;\n#include <common>')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= 1. - smoothstep(vW.x - .25, vW.x + .25, uWipe);\n if (vW.x > -9.36 && vW.x < 9.36 && vW.z > -3.28 && vW.z < 5.0) diffuseColor.a *= 1. - uCut;');   // 网格那块由瓦片自己带着画面（瓦片还平铺时先不挖，免得瓦缝里漏底）
  };
  tp = new THREE.Mesh(new THREE.PlaneGeometry(19.2, 10.8), trackMat); tp.rotation.x = -Math.PI / 2; tp.position.y = -0.002; tp.renderOrder = 2;
  scene.add(tp);

  await buildRoof();
  await loadModels();
  place();
  window.__3d = { M, plants, scene, get cam() { return cam; }, tiles };
}

// 游戏菜单的云当天上的云
async function buildClouds() {
  for (const [k, x, y, z, s] of [[4, 40, 22, -60, 30], [5, 60, 30, 30, 26], [7, 75, 18, -10, 34], [6, 50, 26, 70, 22]]) {
    const im = await getImage('IMAGE_REANIM_SELECTORSCREEN_CLOUD' + k);
    const tx = new THREE.CanvasTexture(toCanvas(im)); tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    sp.scale.set(s, s * im.height / im.width, 1); sp.position.set(x, y, z); sp.userData.cloud = true; scene.add(sp);
  }
}
const toCanvas = (im) => { if (im instanceof HTMLCanvasElement) return im; const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c; };

// 屋顶：每格一块瓦，顶面用 background5 的 16 种瓦片（和 2D 音轨同一套），侧面是陶土色
async function buildRoof() {
  const bg = toCanvas(await getImage('IMAGE_BACKGROUND5'));
  // 每块瓦的顶面 = 原图里同一位置那块瓦（斜坡的先把平行四边形拉正）
  const topMat = (col, row) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const xs = col < 5 ? BG_SLOPE_X : BG_FLAT_X, i = col < 5 ? col : col - 5;
    const XL = xs[i], XR = xs[i + 1], YT = BG_Y[row], YB = BG_Y[row + 1], sx = (XR - XL) / 256, sy = (YB - YT) / 256;
    const k = col < 5 ? BG_K : 0;
    // 目标(u,v) ← 原图(x,y)：u = (x-XL)/sx，v = (y - YT - k(X5 - x))/sy
    g.setTransform(1 / sx, k / sy, 0, 1 / sy, -XL / sx, (-YT - k * BG_X5) / sy); g.drawImage(bg, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .78, metalness: 0 });
    const U = { uImg: { value: trackTex }, uMix: { value: 0 }, uC: { value: new THREE.Vector2(colX(col), rowZ(row)) }, uSz: { value: 1 } };
    mat.userData.U = U;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', 'uniform vec2 uC; uniform float uSz; varying vec2 vImg;\n#include <common>')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvImg = vec2((uC.x + position.x + 9.6) / 19.2, (5.4 - (uC.y + position.z * uSz)) / 10.8);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', 'uniform sampler2D uImg; uniform float uMix; varying vec2 vImg;\n#include <common>')
        .replace('#include <colorspace_fragment>', 'if (uMix < 1.) { vec2 q = clamp(vImg, 0., 1.); gl_FragColor.rgb = mix(texture2D(uImg, q).rgb, gl_FragColor.rgb, uMix); }\n#include <colorspace_fragment>');
    };
    return mat;
  };
  const side = new THREE.MeshStandardMaterial({ color: '#7a3a22', roughness: .85 });
  const D = CH / Math.cos(PITCH) - 0.03, geo = new THREE.BoxGeometry(CW - 0.03, 0.3, D), geoS = new THREE.BoxGeometry(CW / Math.cos(SLOPE_A) - 0.03, 0.3, D);
  for (let col = ROOF.c0; col <= ROOF.c1; col++) for (let row = ROOF.r0; row <= ROOF.r1; row++) {
    const sl = col < 5;
    const top = topMat(col, row), m = new THREE.Mesh(geoS, [side, side, top, side, side, side]);
    m.position.set(colX(col), -99, rowZ(row)); m.rotation.set(PITCH, 0, sl ? SLOPE_A : -SLOPE_A); m.castShadow = true; m.receiveShadow = true;
    m.userData.y1 = roofY(colX(col), rowZ(row)) + TILE_TOP - 0.15 * Math.cos(PITCH);
    m.userData.rz = m.rotation.z; m.userData.U = top.userData.U;
    scene.add(m); tiles.push({ mesh: m, col, row });
  }
  await buildHouse(bg);
}

// 房子：屋顶下面的墙（剖面跟着屋顶坡度），两层楼下是花园草地（游戏前院的草地贴图）
async function buildHouse(bg) {
  const x0 = colX(ROOF.c0) - CW / 2 + 0.05, x1 = colX(ROOF.c1) + CW / 2 - 0.05, z0 = rowZ(ROOF.r0) - CH / 2 + 0.05, z1 = rowZ(ROOF.r1) + CH / 2 - 0.3;
  // 房子主体：顶面跟着屋面（两个方向的坡），往下到花园地面
  const wg = new THREE.BoxGeometry(x1 - x0, 1, z1 - z0, 280, 1, 16); wg.translate((x0 + x1) / 2, 0.5, (z0 + z1) / 2);
  { const P = wg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, P.getY(i) > 0.5 ? roofY(x, z) - 0.2 : GROUND); } wg.computeVertexNormals(); }
  const wall = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: '#f1dfc4', roughness: .9 })); wall.receiveShadow = wall.castShadow = true; scene.add(wall);
  houseParts.push(wall);
  // 前面的屋檐 + 墙顶（原图 y 505–600 那条：瓦片下沿、封檐、圆窗的拱），上沿跟着屋顶坡度
  { const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const XA = BG_SLOPE_X[0], XB = BG_FLAT_X[9], YA = 505, YH = 95, sx = (XB - XA) / 2048, sy = YH / 192;
    // 斜坡段往下错开后，底下几行在原图外面：先铺墙面的颜色（取原图屋檐下面的墙色），不然空着就是黑的
    { const t1 = document.createElement('canvas'); t1.width = t1.height = 1; const g1 = t1.getContext('2d'); g1.drawImage(bg, 900, 592, 1, 1, 0, 0, 1, 1); const d = g1.getImageData(0, 0, 1, 1).data; g.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; g.fillRect(0, 0, 2048, 192); }
    // 斜坡段每列往下错开（和瓦片同一个剪切），拉成一条平的
    for (let x = 0; x < 2048; x += 2) { const bx = XA + x * sx, off = bx < BG_X5 ? BG_K * (BG_X5 - bx) : 0; g.drawImage(bg, bx, YA + off, 2 * sx, Math.min(YH, 600 - YA - off), x, 0, 2, Math.min(YH, 600 - YA - off) / sy); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const pg = new THREE.PlaneGeometry(x1 - x0 + 0.5, 1.45, 128, 1), P = pg.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) + (x0 + x1) / 2; P.setY(i, P.getY(i) + roofY(x, z1) - 0.62); }
    pg.translate((x0 + x1) / 2, 0, 0);
    const eave = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: t, roughness: .85 })); eave.position.z = z1 + 0.32; eave.receiveShadow = true; scene.add(eave); houseParts.push(eave);
    // 后沿：同一条装饰翻过来朝后
    const pb = pg.clone(); for (let i = 0, P2 = pb.attributes.position; i < P2.count; i++) P2.setY(i, P2.getY(i) - roofY(P2.getX(i), z1) + roofY(P2.getX(i), z0));
    const eb = new THREE.Mesh(pb, new THREE.MeshStandardMaterial({ map: t, roughness: .85, side: THREE.DoubleSide })); eb.position.set(0, 0, z0 - 0.32);   // 屋脊不在正中，不能转 180°（会把坡左右翻过来），用双面 eb.receiveShadow = true; scene.add(eb); houseParts.push(eb);
    // 两头山墙：取这条装饰的一段（瓦片下沿 + 封檐），沿行方向贴一圈
    for (const [xe, yaw] of [[x0 - 0.3, -Math.PI / 2], [x1 + 0.3, Math.PI / 2]]) {
      const te = t.clone(); te.needsUpdate = true; te.wrapS = THREE.RepeatWrapping; te.repeat.x = (z1 - z0 + 0.7) / (x1 - x0 + 0.5); te.offset.x = 0.04;
      const ge = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0 + 0.7, 1.45), new THREE.MeshStandardMaterial({ map: te, roughness: .85, side: THREE.DoubleSide }));
      ge.rotation.y = yaw; ge.position.set(xe, roofY(xe, 0) - 0.62 + 0.0, (z0 + z1) / 2); ge.receiveShadow = true; scene.add(ge); houseParts.push(ge);
    } }
  const lawn = toCanvas(await getImage('IMAGE_BACKGROUND1')), c = document.createElement('canvas'); c.width = c.height = 512;
  c.getContext('2d').drawImage(lawn, 300, 120, 480, 380, 0, 0, 512, 512);
  const gt = new THREE.CanvasTexture(c); gt.colorSpace = THREE.SRGBColorSpace; gt.wrapS = gt.wrapT = THREE.MirroredRepeatWrapping; gt.repeat.set(26, 26); gt.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: gt, roughness: .95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = GROUND; ground.receiveShadow = true; scene.add(ground); houseParts.push(ground);
  { // 马路：前院图右边那条（沥青 + 白色虚线），两边石板人行道（取前院图石板那一条）
    const rc = document.createElement('canvas'); rc.width = 256; rc.height = 512; const g = rc.getContext('2d');
    g.fillStyle = '#4b505c'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${hash(i, 1) > .5 ? '255,255,255' : '0,0,0'},${0.04 + hash(i, 2) * 0.05})`; g.fillRect(hash(i, 3) * 256, hash(i, 4) * 512, 2 + hash(i, 5) * 3, 2 + hash(i, 6) * 3); }
    g.fillStyle = '#e8e6df'; g.fillRect(118, 40, 20, 200); g.fillRect(118, 296, 20, 200);
    g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, 6, 512); g.fillRect(250, 0, 6, 512);
    const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace; rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(1, 24); rt.anisotropy = 8;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 200), new THREE.MeshStandardMaterial({ map: rt, roughness: .9 }));
    road.rotation.x = -Math.PI / 2; road.position.set(ROAD_X, GROUND + 0.02, 0); road.receiveShadow = true; scene.add(road); houseParts.push(road);
    const sc = document.createElement('canvas'); sc.width = 128; sc.height = 512; sc.getContext('2d').drawImage(lawn, 1000, 60, 55, 440, 0, 0, 128, 512);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; st.wrapT = THREE.RepeatWrapping; st.repeat.set(1, 30); st.anisotropy = 8;
    for (const dx of [-4.6, 4.6]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 200), new THREE.MeshStandardMaterial({ map: st, roughness: .9 }));
      sw.position.set(ROAD_X + dx, GROUND + 0.09, 0); sw.receiveShadow = true; scene.add(sw); houseParts.push(sw); }
  }
}

async function loadModels() {
  const names = ['pot', 'melonpult_body', 'melonpult_arm', 'melon', 'melon_split', 'magnet', 'chomper', 'tallnut', 'pumpkin', 'football', 'zombie', 'conehead', 'buckethead', 'chimney', 'gadget', 'tree', 'hedge', 'tuft', 'house', 'picket', 'woodfence', 'patio', 'grill'];
  await Promise.all(names.map(async (n) => {
    try { M[n] = await loadAI(HERE + 'models/' + n, { bump: .003 }); M[n].userData.name = n; }
    catch (e) { console.warn('3D 模型还没有：' + n); }
  }));
}

// 把一个 unit 模型（高 1、居中）缩放到 h 高、脚底放在 y0；返回外层 group（转向在外层，生长缩放在 inner）
function rig(name, h, x, y0, z, faceX = true) {
  const g = new THREE.Group(), inner = new THREE.Group();
  g.add(inner); g.position.set(x, y0, z); if (faceX) g.rotation.y = -Math.PI / 2;   // 模型正面朝 -z，转到朝 +x（僵尸来的方向）
  if (M[name]) { const m = M[name].clone(); m.scale.setScalar(h); m.position.y = h * 0.5; m.rotation.y = YAW[name] || 0; inner.add(m); }
  scene.add(g); return { g, inner };
}

function place() {
  // 花盆：8 列 × 5 行
  for (let c = 0; c < POT_COLS; c++) for (let r = 0; r < ROWS; r++) {
    const p = rig('pot', SIZE.pot, colX(c), TILE_TOP + roofY(colX(c), rowZ(r)), rowZ(r)); p.g.rotation.y += (hash(c, r) - .5) * 0.5; potList.push({ ...p, c, r });
  }
  for (let c = 0; c < LINEUP.length; c++) for (let r = 0; r < ROWS; r++) {
    const kind = LINEUP[c], x = colX(c), z = rowZ(r), base = TILE_TOP + roofY(x, z) + SIZE.pot * SOIL;
    const P = { kind, c, r, parts: [] };
    if (kind === 'melonpult') {
      const b = rig('melonpult_body', SIZE.melonpult_body, x, base, z);
      // 投臂：支点在头顶后方，平时向后斜躺，篮里放一个西瓜
      const A = SIZE.melonpult_arm, pivot = new THREE.Group(); pivot.position.set(0, SIZE.melonpult_body * 0.9, SIZE.melonpult_body * 0.08); b.inner.add(pivot);
      if (M.melonpult_arm) { const a = M.melonpult_arm.clone(); a.scale.setScalar(A); a.position.y = A * 0.5; pivot.add(a); }
      // 篮子中心：模型高 0.72 处、往正面 0.09；西瓜坐在篮口里（篮口方向 = 局部 -z）
      const seat = new THREE.Group(); seat.position.set(0, A * 0.72, -A * 0.09); pivot.add(seat);
      if (M.melon) { const ml = M.melon.clone(); ml.scale.setScalar(SIZE.melon); ml.position.set(0, 0, -SIZE.melon * 0.32); ml.rotation.x = Math.PI / 2; seat.add(ml); P.melon = ml; }
      Object.assign(P, b, { pivot, seat });
      if (c === HERO.col && r === HERO.row) melonpult = P;
      P.dt = c === HERO.col && r === HERO.row ? 0 : c * 0.07 + hash(c * 5 + 3, r * 7 + 1) * 0.04;   // 一排一起甩，第二列晚半拍不到
    } else if (kind === 'tallnut') {
      Object.assign(P, rig('tallnut', SIZE.tallnut, x, base - 0.04, z));
      const pk = rig('pumpkin', SIZE.pumpkin, x, base - 0.18, z); P.pump = pk;
    } else Object.assign(P, rig(kind, SIZE[kind], x, base, z));
    P.g.rotation.y += (hash(r, c * 3) - .5) * 0.18;
    plants.push(P);
  }
  // 僵尸：每行 2–3 只（橄榄球、普通、路障、铁桶混着），主角橄榄球在中间那行最前面；新模型没到时先用橄榄球顶着
  const ZS = [[HERO.row, 'football', 8.6], [HERO.row, 'conehead', 10.5], [HERO.row, 'zombie', 12.1],
    [0, 'conehead', 9.2], [0, 'football', 10.9], [0, 'buckethead', 12.5],
    [1, 'zombie', 8.9], [1, 'buckethead', 10.7],
    [3, 'buckethead', 9.0], [3, 'zombie', 10.6], [3, 'conehead', 12.3],
    [4, 'football', 9.4], [4, 'zombie', 11.1], [4, 'conehead', 12.7]];
  ZS.forEach(([r, type, col], i) => {
    const kind = M[type] ? type : 'football', x0 = colX(col);
    const z = rig(kind, SIZE[kind], x0, TILE_TOP + roofY(x0, rowZ(r)), rowZ(r), false);
    z.g.rotation.y = Math.PI / 2 + (hash(i, 61) - .5) * 0.25;    // 朝 -x 走向植物，各歪一点
    zombies.push({ ...z, r, x0, sp: 0.035 + hash(i, 62) * 0.02, ph: i === 0 ? 0 : hash(i, 63), kind });
  });
  placeEnv();
  if (melonpult && melonpult.melon) {
    const P = melonpult; P.inner.scale.setScalar(1); P.pivot.rotation.x = armAngle(P, K.release); P.g.updateMatrixWorld(true);
    REL = P.melon.getWorldPosition(V(0, 0, 0)); P.inner.scale.setScalar(0.0001);
  }
  // 其余西瓜投手一起出手：各自的出手点、各自那行最前面的僵尸
  for (const P of plants) {
    if (P.kind !== 'melonpult' || P === melonpult || !P.melon) continue;
    P.inner.scale.setScalar(1); P.pivot.rotation.x = armAngle(P, K.release + P.dt); P.g.updateMatrixWorld(true);
    P.rel = P.melon.getWorldPosition(V(0, 0, 0)); P.inner.scale.setScalar(0.0001);
    P.target = zombies.filter((z) => z.r === P.r).sort((a, b) => a.x0 - b.x0)[0];
    if (P.target) P.target.hitT = Math.min(P.target.hitT ?? 99, K.hit + P.dt);
    const ml = M.melon.clone(); ml.scale.setScalar(SIZE.melon); ml.visible = false; scene.add(ml); P.fly = ml;
    volley.push(P);
  }
  if (zombies[0]) zombies[0].hitT = K.hit;
  // 飞出去的西瓜（单独一份）、裂开的两半、果肉碎块、汁水滴
  if (M.melon) { melon = M.melon.clone(); melon.scale.setScalar(SIZE.melon); melon.visible = false; scene.add(melon); }
  if (M.melon_split) for (let i = 0; i < 2; i++) { const h = M.melon_split.clone(); h.scale.setScalar(SIZE.melon_split); h.visible = false; scene.add(h); halves.push(h); }
  const N = 46, cg = new THREE.IcosahedronGeometry(1, 1);
  chunks = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#ff3346', roughness: .35, emissive: '#5a0010' }), N); chunks.visible = false; chunks.castShadow = true; scene.add(chunks);
  chunks.userData.seed = [...Array(N)].map((_, i) => ({ v: V((hash(i, 1) - .2) * 2.4, hash(i, 2) * 3.2 + .8, (hash(i, 3) - .5) * 3.4), s: .035 + hash(i, 4) * .07, spin: hash(i, 5) * 9 }));
  const D = 140; drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff5266', roughness: .15, transparent: true, opacity: .85, emissive: '#3a0008' }), D); drops.visible = false; scene.add(drops);
  drops.userData.seed = [...Array(D)].map((_, i) => ({ v: V((hash(i, 11) - .25) * 4.2, hash(i, 12) * 4 + .6, (hash(i, 13) - .5) * 4.6), s: .012 + hash(i, 14) * .03 }));
}

// 周围的景：照原版屋顶图（background5）——左边砖烟囱、屋脊上的天线、屋后的草和小花、探出屋脊的大树、下面花园的灌木，远处几栋邻居家
function placeEnv() {
  const add = (name, h, x, y, z, yaw = 0, grow = 0) => { const e = rig(name, h, x, y, z, false); e.g.rotation.y = yaw; e.grow = grow; envList.push(e); return e; };
  const back = rowZ(ROOF.r0) - CH * 0.5, front = rowZ(ROOF.r1) + CH * 0.5;
  // 原图 x 坐标 → 列号（斜坡 5 列 + 平顶每列 80）
  const bgCol = (bx) => bx < BG_X5 ? BG_SLOPE_X.findIndex((v, i) => bx < BG_SLOPE_X[i + 1]) + 0.5 : 5 + (bx - BG_X5) / 80;
  const xAt = (bx) => colX(bgCol(bx) - 0.5);
  // 砖烟囱：原图最左边（x 15–215），在山墙外侧、靠后
  { const x = colX(0) - CW * 1.05; add('chimney', 3.9, x, roofY(colX(0), back + 0.9) - CW * 0.6 * SLOPE - 1.3, back + 0.9, 0.12, 1.4); }
  // 屋脊上的天线（x 1130–1290）
  add('gadget', 1.55, xAt(1205), TILE_TOP + roofY(xAt(1205), back + 0.25) - 0.05, back + 0.25, -0.7, 2.2);
  // 屋脊上的草和小花：原图里有的几处（x 465、745、800、965、1010）
  [465, 745, 800, 965, 1010].forEach((bx, i) => { const x = xAt(bx); add('tuft', 0.36 + (i === 1) * 0.12, x, TILE_TOP + roofY(x, back + 0.12) - 0.03, back + 0.12, hash(i, 44) * 6, 1.9 + i * 0.05); });
  // 屋后探出来的那棵树（x 320–560 的浅绿树冠）
  { const x = xAt(440); add('tree', 9.2, x, GROUND, back - 3.4, 0.6, 2.0); }
  // 下面花园的灌木：原图左下角那片，右边边上一丛
  for (let i = 0; i < 7; i++) add('hedge', 2.2 + hash(i, 52) * 0.8, colX(0) - CW * 1.4 - hash(i, 51) * 2.5, GROUND, back + i * 1.9, hash(i, 54) * 6, 2.1);
  for (let i = 0; i < 9; i++) add('hedge', 2.0 + hash(i, 62) * 0.8, colX(-1) + i * 3.2, GROUND, front + 1.4 + hash(i, 63), hash(i, 64) * 6, 2.1);
  add('hedge', 2.6, colX(ROOF.c1) + CW * 1.3, GROUND, rowZ(1), 1, 2.1);
  // 一段围栏模型的宽（unit 模型高 1）
  const widthOf = (n) => { if (!M[n]) return 1; const b = new THREE.Box3().setFromObject(M[n]); return b.max.x - b.min.x; };
  const fence = (n, h, xa, xb, z, yaw, grow) => { const w = widthOf(n) * h * 0.98; for (let x = xa + w / 2; x < xb; x += w) add(n, h, x, GROUND, z, yaw, grow + (x - xa) * 0.004); };
  const fenceZ = (n, h, za, zb, x, yaw, grow) => { const w = widthOf(n) * h * 0.98; for (let z = za + w / 2; z < zb; z += w) add(n, h, x, GROUND, z, yaw, grow); };
  // 前院：白色尖头栅栏（前面一道，两边各一道）
  fence('picket', 1.5, -16, ROAD_X - 5, front + 9, 0, 2.3);
  fenceZ('picket', 1.5, front + 0.5, front + 9, -16, Math.PI / 2, 2.3);
  // 后院：高高的木板墙，墙里遮阳伞桌椅、烧烤炉
  fence('woodfence', 2.8, -16, ROAD_X - 5, back - 9, Math.PI, 2.3);
  fenceZ('woodfence', 2.8, back - 9, back - 0.5, -16, Math.PI / 2, 2.3);
  add('patio', 3.4, -3.5, GROUND, back - 4.5, 0.4, 2.4);
  add('grill', 1.5, 3.2, GROUND, back - 3.2, -0.6, 2.45);
  // 对街和前后的邻居家
  for (const [x, z, yaw, h] of [[ROAD_X + 15, -34, -Math.PI / 2, 13], [ROAD_X + 14, -11, -Math.PI / 2, 12], [ROAD_X + 15, 10, -Math.PI / 2, 13.5], [ROAD_X + 14, 31, -Math.PI / 2, 12],
    [-26, back - 22, 0.15, 12.5], [-2, back - 25, -0.05, 13], [20, back - 23, 0.1, 12], [-24, front + 26, Math.PI, 12], [2, front + 28, Math.PI + 0.08, 13], [ROAD_X - 13, front + 25, Math.PI - 0.1, 12]])
    add('house', h, x, GROUND, z, yaw + Math.PI, 2.3);
  // 街边、院子里的树
  for (const [x, z, h] of [[ROAD_X - 7, -26, 9.5], [ROAD_X - 7, 22, 10], [ROAD_X + 7, -22, 9], [ROAD_X + 7, 0, 10.5], [ROAD_X + 7, 21, 9.5], [-21, -6, 10], [-20, 12, 9], [12, back - 11, 8.5], [10, front + 13, 9.5], [-8, front + 15, 8.5]])
    add('tree', h, x, GROUND, z, hash(x, z) * 6, 2.2);
  for (let i = 0; i < 8; i++) add('hedge', 2.0 + hash(i, 72) * 0.7, ROAD_X - 6 + hash(i, 73), GROUND, -30 + i * 8 + hash(i, 74) * 2, hash(i, 75) * 6, 2.2);
}

// ---------------------------------------------------------------- 时间轴
export const active = (t) => t >= S0 + K.tileA - 0.02 && t < S0 + K.reveal;

// 镜头：先俯视对齐 2D，再绕到身后
const TOP_H = 5.4 / Math.tan(15 * Math.PI / 180);   // 俯视时屋顶刚好填满画面
// 一镜到底：关键机位用三次 Hermite 连起来，切线取前后两个机位的差（速度连续，中途不停）；只有第一帧从静止起步
function herm(keys, s, f) {
  const n = keys.length, T = keys.map((k) => k.t), P = keys.map(f);
  const m = P.map((v, i) => i === 0 ? v.clone().multiplyScalar(0) : i === n - 1 ? v.clone().sub(P[i - 1]).multiplyScalar(0.6 / (T[i] - T[i - 1])) : P[i + 1].clone().sub(P[i - 1]).multiplyScalar(1 / (T[i + 1] - T[i - 1])));
  if (s <= T[0]) return P[0].clone();
  if (s >= T[n - 1]) return P[n - 1].clone().addScaledVector(m[n - 1], s - T[n - 1]);    // 最后一个机位之后按原速度继续漂
  let i = 0; while (s > T[i + 1]) i++;
  const h = T[i + 1] - T[i], x = (s - T[i]) / h, x2 = x * x, x3 = x2 * x;
  return P[i].clone().multiplyScalar(2 * x3 - 3 * x2 + 1).addScaledVector(m[i], h * (x3 - 2 * x2 + x)).addScaledVector(P[i + 1], -2 * x3 + 3 * x2).addScaledVector(m[i + 1], h * (x3 - x2));
}
let CAMKEYS = null;
function camKeys() {
  if (CAMKEYS) return CAMKEYS;
  const heroX = colX(HERO.col), heroZ = rowZ(HERO.row), hy = roofY(heroX, heroZ);
  const orbit = (az, el, dist, tgt) => { const hz = V(-Math.sin(az), 0, Math.cos(az)); return tgt.clone().addScaledVector(hz, dist * Math.cos(el)).add(V(0, dist * Math.sin(el), 0)); };
  const G = V((colX(0) + colX(8)) / 2, -0.35, rowZ(2) - 0.4), B = V(-0.6, roofY(-0.6, heroZ) + 0.2, heroZ);
  const k = (t, az, el, dist, tgt, fov) => ({ t, pos: orbit(az, el, dist, tgt), look: tgt, fov });
  CAMKEYS = [
    // 和 2D 音轨完全对齐的俯视（往 +z 偏一丝，好定“屏幕上方 = -z”）
    { t: K.tileA - 0.02, pos: V(0, TOP_H, 0.0005), look: V(0, 0, 0), fov: 30 },
    k(1.5, 0, 1.3, 19.4, V(-0.2, -0.1, 0.05), 31.5),
    k(2.05, 0.1, 0.72, 15.6, G.clone().lerp(V(0, 0, 0), 0.25), 38),
    k(2.85, 0.42, 0.5, 13.6, G, 42),                                        // 经过游戏原本的视角，不停，接着往左转
    k(3.65, 1.02, 0.34, 11.6, G.clone().lerp(B, 0.55), 42),
    k(4.45, Math.PI / 2, 0.24, 9.6, B, 42),                                  // 植物身后
  ];
  // 生长以后的机位放慢一点（植物身后落在 5.2 秒），之后直接接进西瓜视角
  for (const k of CAMKEYS) if (k.t > 2.05) k.t = 2.05 + (k.t - 2.05) * (3.15 / 2.4);
  return CAMKEYS;
}
function camAt(s) {
  const keys = camKeys();
  let pos = herm(keys, s, (k) => k.pos), look = herm(keys, s, (k) => k.look);
  let fov = herm(keys, s, (k) => V(k.fov, 0, 0)).x;
  // 3) 西瓜视角：植物身后一路飞到主角那颗瓜的正后方，跟着它被甩出去、一路飞到砸中（中间不停）
  const w = easeIO((s - 4.9) / 2.1);
  if (w > 0) {
    const p = povAt(s);
    pos = pos.lerp(p.pos, w); look = look.clone().lerp(p.look, w); fov = lerp(fov, 50, w);
  }
  // 仰角接近 90° 时 up 用“屏幕上方 = 远离镜头的水平方向”，不然 lookAt 会乱转
  const d = pos.clone().sub(look), hz = V(d.x, 0, d.z), el = Math.atan2(d.y, Math.max(1e-6, hz.length()));
  hz.normalize();    // 正俯视时水平分量几乎为零、方向乱跳：偏向 +z，保证屏幕上方 = -z（和 2D 一样）
  const up = V(0, 1, 0).lerp(V(0, 0, -1), clamp((el - 1.2) / (Math.PI / 2 - 1.2))).normalize();   // 陡的机位只出现在开头（方位角 0）
  fov = Math.min(fov, 46) - 6 * ease((s - K.hit + .6) / .6);
  return { pos, look, up, fov };
}

// 西瓜视角：瓜（出手前是出手点，出手后是飞行中的瓜，砸中后是头上那一点）正后方偏上；
// 对过去 0.4 秒做指数加权平均（无状态的平滑），出手那一下镜头被带着走但不抽
const PRE_V = V(1.25, 0.3, 0);   // 出手前镜头也一直往前滑（到出手点正好接上），不在篮子后面干等
function povTarget(s) { return s < K.release ? releasePoint().addScaledVector(PRE_V, s - K.release) : s < K.hit ? melonPos(s) : hitPoint(); }
function povAt(s) {
  const pos = V(0, 0, 0), look = V(0, 0, 0); let ws = 0;
  for (let i = 0; i < 16; i++) {
    const t = s - i * 0.025, wt = Math.exp(-i * 0.025 / 0.1), m = povTarget(t);
    pos.addScaledVector(m.clone().add(V(-1.55, 0.62, 0)), wt); look.addScaledVector(m.clone().add(V(3.2, -0.45, 0)), wt); ws += wt;
  }
  return { pos: pos.multiplyScalar(1 / ws), look: look.multiplyScalar(1 / ws) };
}
function zombieX(z, s) { return z.x0 - z.sp * Math.max(0, Math.min(s, K.hit) - 1.0); }
function headAt(z, t) { const x = zombieX(z, t); return V(x - 0.32, TILE_TOP + roofY(x, rowZ(z.r)) + SIZE[z.kind] * HEAD[z.kind], rowZ(z.r)); }
function hitPoint() { return headAt(zombies[0], K.hit); }
// 别的西瓜：同样的子弹时间曲线，按自己的出手/砸中时间走
function volleyPos(P, s) {
  const r0 = K.release + P.dt, r1 = K.hit + P.dt, x = clamp((s - r0) / (r1 - r0)), u = 0.6 * x + 0.4 * (0.5 + 4 * Math.pow(x - 0.5, 3));
  const a = P.rel, b = headAt(P.target, r1), p = a.clone().lerp(b, u); p.y += 3.3 * 4 * u * (1 - u); return { p, u };
}
function releasePoint() {
  if (REL) return REL.clone();
  const P = melonpult; return V(colX(P.c) + 0.25, TILE_TOP + roofY(colX(P.c), rowZ(P.r)) + SIZE.pot * SOIL + SIZE.melonpult_body * 0.86 + SIZE.melonpult_arm * 0.9 * 0.7, rowZ(P.r));
}
// 子弹时间：出手和砸中前是正常速度，飞到中段几乎停住（u 是飞行进度）
const flightX = (s) => clamp((s - K.release) / (K.hit - K.release));
const flightU = (s) => { const x = flightX(s); return 0.6 * x + 0.4 * (0.5 + 4 * Math.pow(x - 0.5, 3)); };   // 中段慢到六成，不停
function melonPos(s) {
  const a = releasePoint(), b = hitPoint(), u = flightU(s);
  const p = a.clone().lerp(b, u); p.y += 3.3 * 4 * u * (1 - u); return p;
}
// 撞后的慢动作：FX 时间
const fxT = (s) => s < K.hit ? 0 : (s < K.slowB ? (s - K.hit) * 0.38 : (K.slowB - K.hit) * 0.38 + (s - K.slowB));

let CAMNOW = V(0, 99, 0);
function update(s) {
  CAMNOW = camAt(s).pos;
  const beat = (s / BEAT) % 1, pulse = Math.exp(-beat * 6);    // 跟拍子轻轻一压
  const day = ease((s - K.dayA) / (K.dayB - K.dayA));
  skyMat.uniforms.uDay.value = day;
  scene.fog.color.set('#1a1438').lerp(new THREE.Color('#a9d4fb'), day); scene.fog.near = lerp(60, 18, day); scene.fog.far = lerp(160, 75, day);
  sun.intensity = lerp(0.35, 2.7, day); sun.color.set(day > .5 ? '#fff1d6' : '#9fb2ff');
  hemi.intensity = lerp(0.25, 0.65, day); amb.intensity = lerp(0.18, 0.12, day);
  R.toneMappingExposure = lerp(0.8, 1.05, day);
  scene.traverse((o) => { if (o.userData.cloud) { o.material.opacity = day; o.position.z += 0; } });

  // 瓦片鼓起：从左往右一列列，带回弹；音轨图同一列跟着化开
  for (const T of tiles) {
    const st = K.tileA + 0.1 + T.col * 0.07 + T.row * 0.04, k = (s - st) / 0.8;
    const kk = clamp(k), y0 = -0.149;          // 平铺：瓦面正好在画面高度（y=0）
    T.mesh.position.y = lerp(y0, T.mesh.userData.y1, back(kk, 1.6)) + Math.sin(kk * Math.PI) * 0.35;
    if (T.col > 10) { T.mesh.visible = k > 0; T.mesh.position.y = lerp(T.mesh.userData.y1 - 0.8, T.mesh.userData.y1, back(kk, 2.2)); }   // 画面外的瓦片等镜头抬起再从下面长上来
    T.mesh.rotation.z = lerp(0, T.mesh.userData.rz, easeIO(kk));
    const sz = lerp(CH / (CH / Math.cos(PITCH) - 0.03), 1, easeIO(clamp(k * 2.5))); T.mesh.scale.z = sz; T.mesh.userData.U.uSz.value = sz;
    T.mesh.userData.U.uMix.value = T.col > 10 ? 1 : ease((s - st - 0.2) / 0.7);   // 第 11 列往右在音轨画面外面
  }
  trackMat.userData.wipe.value = -99; trackMat.userData.cut.value = ease((s - (K.tileA + 0.12)) / 0.12); trackMat.opacity = 1 - ease((s - 0.9) / 1.3); tp.visible = trackMat.opacity > 0.001;
  // 房子和周围的景：跟着瓦片后面长出来
  for (const h of houseParts) h.visible = true;
  for (const e of envList) { const k = (s - e.grow) / 0.7; e.g.visible = k > 0; e.inner.scale.setScalar(k <= 0 ? 0.0001 : back(k, 1.8)); }
  // 花盆
  for (const p of potList) {
    const k = (s - (K.potA + p.c * K.potStep + p.r * 0.025)) / K.potDur;
    p.inner.scale.setScalar(k <= 0 ? 0.0001 : back(k, 2.6)); p.g.visible = k > 0;
  }
  // 植物从后往前长出来，长好后跟拍子一压
  for (const P of plants) {
    const k = (s - (K.plantA + P.c * K.plantStep + P.r * 0.035)) / K.plantDur;
    const gs = k <= 0 ? 0.0001 : back(k, 2.4), id = idle(P, s), on = clamp(k - 1);
    P.inner.scale.set(gs * (1 + id.sq * on), gs * (1 - id.sq * on), gs * (1 + id.sq * on)); P.g.visible = k > 0;
    P.inner.rotation.set(id.rx * on, 0, id.rz * on);
    if (P.pump) { P.pump.inner.scale.setScalar(k <= 0 ? 0.0001 : back(k - 0.25, 2.4)); P.pump.g.visible = k > 0.25; }
    if (P.kind === 'melonpult') armPose(P, s);
  }
  // 僵尸：远处走过来（整只模型：一摇一晃地往前挪）
  for (const z of zombies) {
    const appear = ease((s - 2.0 - z.ph * 0.6) / 0.8); z.g.visible = appear > 0;
    const x = zombieX(z, s), st = (s * 0.55 + z.ph) % 1;
    z.g.position.set(x, TILE_TOP + roofY(x, rowZ(z.r)) + Math.sin(st * Math.PI * 2) * 0.015 - (1 - appear) * 2.2, rowZ(z.r));
    let tilt = Math.sin(st * Math.PI * 2) * 0.03, lean = 0.08 + Math.sin(st * Math.PI * 2 + 1) * 0.02;
    if (z.hitT !== undefined && s > z.hitT) {   // 砸中：往后一仰，再慢慢回来
      const f = (s - z.hitT) * 0.38; lean -= 0.42 * Math.exp(-f * 2.2) * Math.sin(Math.min(f * 9, Math.PI / 2) + 0) ; tilt *= 0.3;
    }
    z.inner.rotation.set(lean, 0, tilt);
  }
  // 飞行中的西瓜
  if (melon) {
    const fly = s >= K.release && s < K.hit; melon.visible = fly;
    if (fly) { const u = flightU(s); melon.position.copy(melonPos(s)); melon.rotation.set(Math.PI / 2 + u * 2.2, u * 1.2, u * 9); }
    if (melonpult && melonpult.melon) melonpult.melon.visible = s < K.release;
  }
  for (const P of volley) {
    const r0 = K.release + P.dt, r1 = K.hit + P.dt, fly = s >= r0 && s < r1 && P.target;
    P.fly.visible = !!fly; P.melon.visible = s < r0;
    if (fly) { const { p, u } = volleyPos(P, s); P.fly.position.copy(p); P.fly.rotation.set(Math.PI / 2 + u * 2.2, u * 1.2 + P.r, u * 9); if (p.distanceTo(CAMNOW) < 1.0) P.fly.visible = false; }
  }
  // 砸中：两半飞开、果肉碎块、汁水
  const f = fxT(s), H = hitPoint(), hit = s >= K.hit;
  halves.forEach((h, i) => {
    h.visible = hit; if (!hit) return;
    const sg = i ? 1 : -1, v = V(0.9, 2.4 - i * 0.6, sg * 1.6);
    h.position.set(H.x + v.x * f, H.y + 0.1 + v.y * f - 4.9 * f * f, H.z + v.z * f);
    h.rotation.set(sg * f * 6, i * 2 + f * 3, sg * (1.2 + f * 5));
  });
  const dm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  chunks.visible = drops.visible = hit && s < K.reveal;
  if (hit) {
    chunks.userData.seed.forEach((c, i) => {
      const y = Math.max(TILE_TOP + 0.04, H.y + c.v.y * f - 4.9 * f * f);
      e.set(c.spin * f, c.spin * f * .7, 0); q.setFromEuler(e);
      dm.compose(V(H.x + c.v.x * f, y, H.z + c.v.z * f), q, V(c.s, c.s * .8, c.s)); chunks.setMatrixAt(i, dm);
    });
    chunks.instanceMatrix.needsUpdate = true;
    drops.userData.seed.forEach((d, i) => {
      const y = H.y + d.v.y * f - 4.9 * f * f, sc = y < TILE_TOP ? 0.0001 : d.s * (1 - clamp(f / 1.6));
      dm.compose(V(H.x + d.v.x * f, y, H.z + d.v.z * f), q.identity(), V(sc, sc * 1.3, sc)); drops.setMatrixAt(i, dm);
    });
    drops.instanceMatrix.needsUpdate = true;
  }
}

// 植物待机：每种一个节奏，相位按位置错开（和游戏里一样各晃各的）
const IDLE = { melonpult: [1.25, .03, .035], magnet: [1.7, .02, .05], chomper: [1.35, .03, .07], tallnut: [2.3, .012, .018] };
function idle(P, s) {
  const [per, sqA, swA] = IDLE[P.kind] || [1.5, .02, .03], ph = hash(P.c * 7 + 1, P.r * 13 + 2);
  const w = (s / per + ph) * Math.PI * 2;
  let sq = Math.sin(w) * sqA, rx = Math.sin(w + 1.1) * swA, rz = Math.sin(w * 0.5 + ph * 5) * swA * 0.6;
  if (P.kind === 'chomper') {           // 大嘴花隔一阵咂一下嘴：往前一探、压扁
    const cyc = 3.1 + ph * 1.6, u = ((s + ph * 7) % cyc) / 0.32;
    if (u < 1) { const b = Math.sin(u * Math.PI); sq += b * 0.12; rx -= b * 0.18; }
  }
  return { sq, rx, rz };
}
// 投臂（绕局部 x 轴，+ 往后；正面朝 -z）：平时往后放平、篮口朝上托着瓜；蓄力再往后压；出手往前甩过竖直，再落回去
function armAngle(P, s) {
  const rest = 1.38, deep = 1.78, top = -0.35;
  let a = rest + Math.sin((s / 1.25 + hash(P.c * 7 + 1, P.r * 13 + 2)) * Math.PI * 2 + 0.6) * 0.05;
  if (P.dt !== undefined) {            // 一排一起：蓄力、甩出、落回（各自晚 dt）
    const d = P.dt;
    if (s > K.cock[0] + d) a = lerp(rest, deep, easeIO((s - K.cock[0] - d) / (K.cock[1] - K.cock[0])));
    if (s > K.fire + d) a = lerp(deep, top, easeOut((s - K.fire - d) / 0.14));
    if (s > K.fire + d + 0.3) a = lerp(top, rest, back((s - K.fire - d - 0.3) / 0.8, 1.4));
  }
  return a;
}
function armPose(P, s) { P.pivot.rotation.x = armAngle(P, s); }

// ---------------------------------------------------------------- 画
export function draw(g, cv, t) {
  const s = t - S0;
  if (s < K.cover + 0.1) {
    trackTex.image = cv; trackTex.needsUpdate = true;
    update(s);
    const c = camAt(s); cam.position.copy(c.pos); cam.up.copy(c.up); cam.lookAt(c.look);
    // 推近和跟飞时收一点视角，更有速度感
    cam.fov = c.fov; cam.updateProjectionMatrix();
    R.render(scene, cam);
    g.drawImage(out, 0, 0);
    if (s >= K.hit && s < K.hit + 0.12) { g.fillStyle = `rgba(255,250,235,${0.55 * (1 - (s - K.hit) / 0.12)})`; g.fillRect(0, 0, cv.width, cv.height); }
  }
  splat(g, cv.width, cv.height, s);
}

// 出场：汁水糊满镜头，再往下淌着化开，露出夜里的音轨（进场是生长，出场是溅射）
// 每一团 = 不规则的溅射：主体 + 放射状细溅 + 周围小水珠；按先后从砸中的方向扑上来
function splatShape(g, i, x, y, r, stretch) {
  const n = 40, lobes = 7 + Math.floor(hash(i, 31) * 6);
  g.beginPath();
  for (let j = 0; j <= n; j++) {
    const an = j / n * Math.PI * 2;
    let k = 1 + 0.12 * Math.sin(an * 3 + hash(i, 32) * 6) + 0.08 * Math.sin(an * 5 + hash(i, 33) * 6);
    for (let L = 0; L < lobes; L++) {   // 细溅：尖尖地往外冲
      const la = hash(i * 13 + L, 34) * Math.PI * 2, w = 0.06 + hash(i * 13 + L, 35) * 0.08;
      const d = Math.atan2(Math.sin(an - la), Math.cos(an - la));
      k += (0.35 + hash(i * 13 + L, 36) * 0.9) * Math.exp(-(d * d) / (w * w));
    }
    g.lineTo(x + Math.cos(an) * r * k, y + Math.sin(an) * r * k * stretch);
  }
  g.closePath();
}
function splat(g, W, H, s) {
  if (s < K.splat) return;
  const grow = (s - K.splat) / (K.cover - K.splat);
  const fade = ease((s - (K.reveal - 1.0)) / 1.0);       // 化开
  const sag = 46 * clamp((s - K.cover) / (K.reveal - 1.0 - K.cover));   // 糊着时慢慢往下坠
  const N = 14;
  g.save();
  for (let i = 0; i < N; i++) {
    const d = i / N * 0.8, k = easeOut(clamp((grow - d) / 0.35));
    if (k <= 0) continue;
    const bx = (0.08 + 0.84 * hash(i, 21)) * W, by = (0.1 + 0.8 * hash(i, 22)) * H;
    const r = (150 + hash(i, 24) * 260) * (0.55 + 0.45 * k);
    const drip = sag * (0.5 + hash(i, 26)) + fade * fade * (260 + hash(i, 25) * 520), st = 1 + fade * 0.7 + sag * 0.002;
    const a = 1 - fade * 0.95;
    // 主体：半透明汁色，边缘深，中间透一点
    const gr = g.createRadialGradient(bx, by + drip, r * 0.2, bx, by + drip, r * 1.6);
    gr.addColorStop(0, `rgba(238,52,70,${0.9 * a})`); gr.addColorStop(0.6, `rgba(214,26,48,${0.95 * a})`); gr.addColorStop(1, `rgba(150,6,26,${a})`);
    g.fillStyle = gr; splatShape(g, i, bx, by + drip, r * k, st); g.fill();
    // 高光：一条弯弯的亮边（液体表面）
    g.strokeStyle = `rgba(255,200,205,${0.55 * a})`; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.arc(bx - r * 0.12, by + drip - r * 0.1, r * 0.55 * k, Math.PI * 1.1, Math.PI * 1.45); g.stroke();
    // 周围小水珠
    for (let j = 0; j < 7; j++) {
      const an = hash(i * 7 + j, 37) * Math.PI * 2, dd = r * (1.4 + hash(i * 7 + j, 38) * 1.1) * k, rr = 6 + hash(i * 7 + j, 39) * 18;
      g.fillStyle = `rgba(220,30,52,${a})`; g.beginPath(); g.ellipse(bx + Math.cos(an) * dd, by + drip * 1.3 + Math.sin(an) * dd, rr, rr * st, 0, 0, Math.PI * 2); g.fill();
    }
    // 西瓜籽
    if (hash(i, 27) > .4) { g.fillStyle = `rgba(28,10,6,${a})`; g.beginPath(); g.ellipse(bx + (hash(i, 28) - .5) * r * .6, by + drip + (hash(i, 29) - .5) * r * .6, 10, 17, hash(i, 30) * 3, 0, Math.PI * 2); g.fill(); }
  }
  // 盖满的那一下：整屏一层汁色，保证切换时没有缝；化开时从上往下退
  const full = clamp((s - K.cover + 0.12) / 0.12) * (1 - fade);
  if (full > 0) {
    const lg = g.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, `rgba(214,24,46,${full * (1 - fade)})`); lg.addColorStop(clamp(0.4 + fade), `rgba(214,24,46,${full})`); lg.addColorStop(1, `rgba(180,12,34,${full})`);
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
  }
  g.restore();
}
