// Codex 三视图提示词。每张：白底、正交、左→右 = 正面 / 左侧面 / 背面，三个视图同一比例、底边对齐、中间留宽白缝（mv_prep.py 按白缝切）。
// 用法：node prompts.mjs <名> [<名>...]   在本目录里跑，产物 <名>.png
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REF = path.join(HERE, '..', 'ref');
const CLI = (process.env.CODEX_IMAGE_CLI || 'codex-image.mjs');

const SHEET = `Character turnaround model sheet for 3D modeling, 3 orthographic views side by side on a pure white background, left to right: FRONT view, LEFT SIDE view (profile facing left), BACK view. All three views same scale, same height, feet/base on the same baseline, generous white gaps between the views so they never touch. Camera at exact eye level (mid-height of the subject), true orthographic projection, no top-down tilt, and all three views show the SAME pose. Wide landscape image about 2400x1000.
Style: high-end stylized 3D game render in the style of Plants vs. Zombies: Garden Warfare — chunky, rounded, toy-like proportions, smooth sculpted forms with fine hand-painted surface detail (subtle veins, pores, fibers, scuffs), rich saturated colors, slight soft subsurface glow on leaves and fruit.
Lighting must be soft, even, frontal studio light so the colors read as clean albedo: no cast shadows on the background, no dramatic rim light, no ground shadow, no text, no labels, no grid.`;

export const P = {
  melonpult_body: { ref: 'melonpult.png', text: `${SHEET}
Subject: the Melon-pult plant from the reference image, WITHOUT its catapult arm and WITHOUT the basket and melon: only the body — a round striped watermelon head (dark green with lighter green wavy stripes) with a cute determined face (two eyes, small eyebrows, small mouth) sitting on a skirt of thick curly broad green leaves at the base. On top/back of the head there is only a short stub of vine where the catapult arm would attach. Faithful to the reference design, upgraded to detailed 3D.` },
  melonpult_arm: { ref: 'melonpult_fire.png', text: `${SHEET}
Subject: ONLY the catapult arm of the Melon-pult plant from the reference image (the arm raised mid-throw), shown as a separate prop. It is SHORT and works like a spoon / ladle: a short springy green vine coiled like a spring (2 to 3 tight loops, total length about the same as the basket's diameter, with one tiny curly tendril), and at its top end a shallow, wide, round basket shaped like a pie crust / tart shell: golden-tan, a thick scalloped rim made of rounded bulging lobes all the way around, a SHALLOW bowl, darker brown inside, no melon. The basket is joined to the vine at the basket's bottom edge, and the basket's opening faces FORWARD (toward the camera in the front view), perpendicular to the vertical vine. NOT a woven wicker basket, NOT a long pole, NOT a goblet.
Views: FRONT = looking straight into the shallow bowl (a round ring of bulging lobes, dark inside), the coiled vine below it. LEFT SIDE = the vine vertical, the basket seen edge-on as a shallow dish whose opening faces left. BACK = the convex ribbed underside of the basket, the coiled vine below. Same pose and same height in all three views.` },
  melon: { ref: 'melon.png', text: `${SHEET}
Subject: a single whole watermelon projectile from the reference image: slightly elongated oval, glossy dark green rind with bold lighter green wavy stripes running pole to pole, tiny stem nub at one end. Because a watermelon is symmetric, the three views are: side view (long axis horizontal), end view (looking down the long axis, round), and side view from the other side.` },
  melon_split: { ref: 'melon.png', text: `${SHEET}
Subject: ONE half of a watermelon that has just burst open: a half-shell of striped green rind with a jagged broken edge, the open side showing juicy bright red flesh with black seeds and a white-green rind layer between flesh and skin. Views: FRONT = looking straight into the red open face, SIDE = profile showing the dome of rind and the jagged edge, BACK = the striped rind dome.` },
  pot: { ref: 'pot.png', text: `${SHEET}
Subject: the terracotta flower pot from the reference image: round orange-brown clay pot with a thick rolled rim, filled to near the rim with dark moist soil, NO face, no eyes, no mouth, no sprout: a plain pot. Camera at exact eye level, true orthographic (the soil is barely visible, only the rim line), identical silhouette in all three views because the pot is round. Hand-painted clay texture with small chips and scuffs.` },
  magnet: { ref: 'magnet.png', text: `${SHEET}
Subject: the Magnet-shroom plant from the reference image: a big red horseshoe magnet (glossy red painted metal with grey steel tips) forming the mushroom cap, a cute small face on the red curve, sitting on a purple frilly mushroom collar and a short pale-green stem. Faithful to the reference, detailed 3D.` },
  chomper: { ref: 'chomper.png', text: `${SHEET}
Subject: the Chomper plant from the reference image: a big purple carnivorous plant head with pink spots, wide open mouth with green lips and rows of white sharp teeth, pink tongue inside, a few green spikes on top of the head, on a curved green stem with large leaves at the base. Faithful to the reference, detailed 3D, friendly cartoon not scary.` },
  tallnut: { ref: 'tallnut.png', text: `${SHEET}
Subject: the Tall-nut plant from the reference image: a very tall upright brown nut, rough woody shell texture with dents and fibers, big round white eyes with determined look on the front. Faithful to the reference, detailed 3D.` },
  pumpkin: { ref: 'pumpkin.png', text: `${SHEET}
Subject: the Pumpkin shell plant from the reference image as ONE SOLID closed object (for 3D printing style modeling): a wide squat orange jack-o'-lantern with deep ribbed lobes, a small pointed leaf-like horn sticking up at the left and right top edges, and a thick golden-yellow rim ring on top with two small V notches. The top is closed: just inside the rim there is a flat dark-brown shadowed surface (no hollow). Carved face on the FRONT half only: two crescent-shaped eyes (C shapes), a triangle nose, a wide wavy grin with one square tooth notch; every carving is a SHALLOW recessed cut with a golden-yellow beveled edge and dark brown-orange inside, NOT a hole through the shell. The back half is smooth ribbed pumpkin with no carving. The side view shows the ribbed side of the pumpkin and only the very end of the grin at the front edge, never a full face. Smooth clean sculpted surfaces, crisp edges, no lumps.` },
  football: { ref: 'football.png', text: `${SHEET}
Subject: the Football Zombie from the reference image, standing in a neutral slightly hunched stance, legs apart, arms hanging slightly forward and apart from the body: red american-football helmet with grey face mask and white skull decal, grey-green zombie skin, big shoulder pads under a torn red jersey, white pants, red-white socks and black cleats. Goofy cartoon zombie, family friendly, not gory. Faithful to the reference, detailed 3D.` },
  zombie: { ref: 'zombie.png', text: `${SHEET}
Subject: the basic Zombie from the reference image, standing in a neutral slightly hunched stance facing forward, legs apart, both arms hanging slightly forward and apart from the body (arms NOT touching the torso), mouth open: grey-green zombie skin, big round bulging white eyes, a few teeth, a few strands of black hair, torn brown suit jacket, white shirt, red striped tie, ragged dark-blue trousers, brown shoes. Goofy cartoon zombie, family friendly, not gory. Faithful to the reference, detailed 3D.` },
  conehead: { ref: 'conehead.png', text: `${SHEET}
Subject: the Conehead Zombie from the reference image: an orange traffic cone worn on the head like a hat (slightly tilted, wide square base over the forehead), standing in a neutral slightly hunched stance facing forward, legs apart, both arms hanging slightly forward and apart from the body (arms NOT touching the torso), mouth open: grey-green zombie skin, big round bulging white eyes, a few teeth, a few strands of black hair, torn brown suit jacket, white shirt, red striped tie, ragged dark-blue trousers, brown shoes. Goofy cartoon zombie, family friendly, not gory. Faithful to the reference, detailed 3D.` },
  buckethead: { ref: 'buckethead.png', text: `${SHEET}
Subject: the Buckethead Zombie from the reference image: a dented grey metal bucket worn upside-down on the head, covering the top of the head and one eye, with its wire handle hanging across the face like a chin strap, standing in a neutral slightly hunched stance facing forward, legs apart, both arms hanging slightly forward and apart from the body (arms NOT touching the torso), mouth open: grey-green zombie skin, big round bulging white eyes, a few teeth, a few strands of black hair, torn brown suit jacket, white shirt, red striped tie, ragged dark-blue trousers, brown shoes. Goofy cartoon zombie, family friendly, not gory. Faithful to the reference, detailed 3D.` },
  chimney: { ref: 'chimney.png', text: `${SHEET}
Subject: the rooftop brick chimney from the reference image (a cartoon suburban house roof): a tall square chimney of warm red-orange bricks with dark mortar lines, a wider stepped terracotta-brick cap on top with a lighter pinkish band below it, two thin wire antenna sticks with small knobs on top. Chunky hand-painted bricks, slightly irregular. Straight upright (do not lean).` },
  gadget: { ref: 'gadget.png', text: `${SHEET}
Subject: the rooftop satellite dish gadget from the reference image: a pale yellow-green cartoon satellite dish with a purple inner dish and a purple ball-tipped antenna rod, mounted on a short pink-purple ringed base, with a thin curly blue cable. Rounded toy-like shapes.` },
  tree: { ref: 'tree.png', text: `${SHEET}
Subject: a big round stylized garden tree like the bright green leafy tree crown in the reference image: a dense puffy crown made of large clustered leaf clumps (fresh yellow-green with darker green shadows), a short thick brown trunk with a few roots. Lush cartoon foliage, suburban backyard tree.` },
  hedge: { ref: 'hedge.png', text: `${SHEET}
Subject: a rounded garden hedge bush like the green bushes in the reference image: a wide dome-shaped shrub of dense small leaves, fresh green with lighter tips and darker inner shadows. Wider than tall.` },
  tuft: { ref: 'ridge.png', text: `${SHEET}
Subject: a small tuft of rooftop grass with two little white daisy flowers (yellow centers) on thin stems, like the grass and flowers growing on the roof ridge in the reference image. Small clump, cartoon grass blades.` },
  house: { ref: 'house.png', text: `${SHEET}
Subject: a whole cartoon suburban neighbor house in the same style as the player's house in the reference image (Plants vs. Zombies front yard): two stories, warm cream stucco walls, a steep red-orange clay tile roof with chunky tiles, white trim and white gutters with downpipes, an arched wooden front door with a small porch and steps, a few windows with light-blue glass and white frames, a small brick chimney. Chunky toy-like 3D proportions like Plants vs. Zombies: Garden Warfare, NOT flat 2D: real 3D sculpted volumes, soft shading. Views: FRONT = the front facade with the door, LEFT SIDE = the gable side, BACK = the back facade.` },
  picket: { ref: 'picket.png', text: `${SHEET}
Subject: ONE straight segment of the white wooden picket fence from the reference image: 6 vertical white-painted wooden pickets with pointed tops, slightly uneven heights and a little worn paint, fixed to two horizontal rails, standing on the ground. Chunky cartoon proportions, thick boards. FRONT = the face of the fence (all 6 pickets), LEFT SIDE = the fence seen edge-on (thin), BACK = the back with the two rails visible.` },
  woodfence: { ref: 'woodfence.png', text: `${SHEET}
Subject: ONE straight segment of the tall brown wooden backyard plank fence from the reference image: 5 tall weathered wooden planks side by side with rounded tops, wood grain and knots, one small nailed patch board, two horizontal back rails. Chunky cartoon proportions. FRONT = the face of the fence, LEFT SIDE = the fence seen edge-on (thin), BACK = the back with rails and posts.` },
  patio: { ref: 'patio.png', text: `${SHEET}
Subject: the backyard patio set from the reference image as one object: a round dark green metal garden table with a big red-and-white striped sun umbrella through its center, and two dark green metal garden chairs tucked at the left and right sides of the table, a glass of lemonade on the table. Chunky toy-like proportions.` },
  grill: { ref: 'grill.png', text: `${SHEET}
Subject: the round kettle barbecue grill from the reference image: a red glossy kettle grill with a domed lid and a black handle on top, standing on three thin black legs with two small wheels, a small ash pan. Chunky toy-like proportions.` },
};

const run = (name) => new Promise((ok) => {
  const p = P[name];
  const prompt = `${p.text}\nSave the image as ${name}.png in the current folder.`;
  const c = spawn(process.execPath, [CLI, 'generate', '--ref', path.join(REF, p.ref), prompt], { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; c.stdout.on('data', (d) => out += d); c.stderr.on('data', (d) => out += d);
  c.on('close', (code) => { console.log(`[${name}] exit ${code}\n${out.split('\n').filter((l) => /SAVED|error|Error|refus/i.test(l)).join('\n')}`); ok(); });
});

const names = process.argv.slice(2);
if (names.length) await Promise.all(names.map(run));
