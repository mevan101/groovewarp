// Puts hats, glasses, jewellery and moustaches of the time on the people in a picture. Each one is a small 3D model
// (made by sets/wardrobe.py), turned and lit to match the head it sits on. It draws on the same graphics link as stage.js.
import { readFace, poseOf, matrixOf, nudges, distance } from './lib/pose.js';
import { ITEMS } from './lib/wardrobe.js';
import { rgb } from './lib/settings.js';

const FIT = `
uniform mat3 turn; uniform vec2 at, size, nudge; uniform float scale, far, grow; uniform vec3 pivot;
vec4 fit(vec3 p) { vec3 v = turn * ((p - pivot) * grow + pivot); float k = far / (far - v.z + 3.) * scale; return vec4((at + nudge + vec2(v.x, -v.y) * k) / size * 2. - 1., -v.z / 70., 1.); }`;
const VERT = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in float m; layout(location=2) in vec3 n; layout(location=3) in vec4 c;
out vec3 at3, normal; out vec4 colour; flat out int kind; uniform vec3 low, wide; ${FIT}
void main() { at3 = low + p * wide; normal = turn * n; colour = c; kind = int(m * 65535. + .5); gl_Position = fit(at3); }`;
const HEAD = `#version 300 es
layout(location=0) in vec3 p; ${FIT} void main() { gl_Position = fit(p); }`;
const FLAT = `#version 300 es
layout(location=0) in vec2 p; uniform vec2 size; void main() { gl_Position = vec4(p / size * 2. - 1., -1., 1.); }`;
const NOTHING = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(0.); }`;
// Kinds: 0 cloth, 1 satin or plastic, 2 metal, 3 glass, 4 pearl, 5 leather, 6 hair, 7 sequins. 16 marks the part whose colour can be picked.
const CLOTHES = `#version 300 es
precision highp float; in vec3 at3, normal; in vec4 colour; flat in int kind; out vec4 o;
uniform vec3 tint, plain, warm, sunL, sunR; uniform bool glass, neck, tinted; uniform float show, exposure;
float rnd(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// A soft room to reflect: a window above, a floor below and a bright strip on each side.
vec3 around(vec3 r) { float up = smoothstep(-.35, .95, r.y); vec3 c = mix(vec3(.05, .045, .05), vec3(.62, .64, .7), up); c += vec3(1.25) * smoothstep(.72, .97, dot(r, normalize(vec3(-.45, .72, .55)))); c += vec3(.55) * smoothstep(.86, .97, dot(r, normalize(vec3(.8, .25, .5)))); return c; }
void main() {
  int k = kind & 15; if (glass != (k == 3)) discard; if (neck && at3.z < -4.5) discard;
  vec3 n = normalize(normal); float inner = n.z < 0. ? .42 : 1.; n *= sign(n.z + 1e-6);
  vec3 c = colour.rgb; if (tinted && (kind & 16) != 0) { float was = max(.05, dot(plain, vec3(.3, .59, .11))), now = dot(c, vec3(.3, .59, .11)); c = tint * clamp(now / was, .45, 1.5); }
  c = c * c; // to light, and back at the end
  float open = colour.a * inner, away = 1. - n.z; vec3 r = reflect(vec3(0., 0., -1.), n), key = normalize(vec3(-.42, .66, .62)), h = normalize(key + vec3(0., 0., 1.));
  float lit = dot(n, key) * .5 + .5; vec3 sun = mix(sunR, sunL, smoothstep(-.7, .7, -n.x));
  vec3 light = sun * (.22 + 1.05 * lit * lit) * mix(.3, 1., open) + .12 * max(0., n.y) * open; vec3 e = around(r) * warm * (.35 + .65 * open);
  if (k == 3) { // glass
    float dark = clamp(1.02 - dot(colour.rgb, vec3(.3, .59, .11)), .05, .88), streak = smoothstep(.07, .0, abs(fract(at3.x * .085 + at3.y * .12 + .22) - .5) - .055) * .16; vec3 shine = e * (.07 + .5 * pow(away, 3.)) + streak * warm * (.4 + dark);
    shine *= exposure * (.45 + .55 * dark); o = vec4((sqrt(c * exposure * .75) * dark + shine) * show, clamp(dark + dot(shine, vec3(.2)), 0., 1.) * show); return;
  }
  vec3 x = c * light;
  if (k == 0) { float w = .5 + .5 * sin(at3.x * 21. + sin(at3.y * 3.)) * sin(at3.y * 23. + at3.z * 21.); x *= .9 + .14 * w + .1 * (rnd(floor(at3 * 9.)) - .5); x += c * sun * .55 * pow(away, 2.5) * open; }
  if (k == 1) x += (pow(max(0., dot(n, h)), 30.) * .3 + .09 * e + .4 * e * pow(away, 4.)) * sun * open;
  if (k == 2) x = c * e * 1.55 * sun + pow(max(0., dot(n, h)), 90.) * sun * .8;
  if (k == 4) { x = c * light * .82 + pow(max(0., dot(n, h)), 60.) * sun * .8 + e * .16; x += vec3(.1, .02, .05) * away * open; }
  if (k == 5) x += (pow(max(0., dot(n, h)), 14.) * .13 + .05 * e) * sun * open;
  if (k == 6) x = c * sun * (.35 + .8 * lit) * mix(.35, 1., open) + c * sun * .3 * pow(max(0., dot(n, h)), 8.);
  if (k == 7) { vec3 q = floor(at3 * 5.5), f = fract(at3 * 5.5) - .5; vec3 t = normalize(n + (vec3(rnd(q), rnd(q + 3.7), rnd(q + 9.1)) - .5) * .95); x = c * light * .5 + (c * .5 + .5) * pow(max(0., dot(t, h)), 26.) * sun * 2.2 * smoothstep(.62, .25, length(f)) + .12 * e; }
  o = vec4(sqrt(max(x * exposure, 0.)) * show, show);
}`;
// Lays the clothes over the picture, with the shadow they throw on the face. How much of each dot is covered goes in the
// see-through channel, so the cut-out later keeps hats that stick out above someone's hair.
const LAY = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D frame, worn; uniform vec2 size; uniform vec4 heads[6]; uniform int count;
void main() {
  vec4 w = texture(worn, uv); vec3 c = texture(frame, uv).rgb; float dark = 0.;
  for (int i = 0; i < count; i++) {
    vec4 h = heads[i]; float cm = h.z; vec2 d = (uv * size - h.xy) / cm; float on = smoothstep(1.15, .82, length(d / vec2(8.6, 11.5))); if (on <= 0.) continue;
    float lod = log2(max(1., cm)); vec2 low = vec2(.35, -1.) * cm / size;
    dark = max(dark, on * h.w * (.42 * textureLod(worn, uv + low * 2.2, lod + .9).a + .2 * textureLod(worn, uv + low * .7, lod - .6).a));
  }
  o = vec4(c * (1. - dark) * (1. - w.a) + w.rgb, w.a);
}`;

const ball = (() => { // stands in for the skull, and hides the far side of brims and glasses
  const v = [], f = [], n = 20; for (let j = 0; j <= n; j++) for (let i = 0; i < 2 * n; i++) { const a = (Math.PI * j) / n, b = (Math.PI * i) / n; v.push(7.7 * Math.sin(a) * Math.sin(b), 1.6 + 10 * Math.cos(a), -3 + 9.2 * Math.sin(a) * Math.cos(b)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < 2 * n; i++) { const a = j * 2 * n + i, b = j * 2 * n + ((i + 1) % (2 * n)); f.push(a, b, b + 2 * n, a, b + 2 * n, a + 2 * n); } return { v, f };
})();
const pole = (() => { const v = [], f = [], n = 28; for (const y of [-6, -30]) for (let i = 0; i < n; i++) { const a = (6.2832 * i) / n; v.push(5.7 * Math.sin(a), y, -4 + 5.4 * Math.cos(a)); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(i, j, n + j, i, n + j, n + i); } return { v, f }; })();
const get = async (name) => { const r = await fetch(new URL(`./wardrobe/${name}.bin`, import.meta.url)).catch(() => null); if (!r?.ok) throw new Error("Couldn't load the clothes. Check your connection and try again."); return r.arrayBuffer(); };
const files = new Map(), file = (n) => { if (!files.has(n)) files.set(n, get(n).catch((e) => { files.delete(n); throw e; })); return files.get(n); };
let face = null;
// Everything an outfit needs, before it is drawn for the first time.
export const fetchClothes = async (names) => { [face] = await Promise.all([file('face').then((b) => face || readFace(b)), ...names.map(file)]); return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await file(n)]))); };

export const faceShape = () => face;
export class Dresser {
  constructor(stage) {
    this.stage = stage; const g = this.g = stage.g; this.things = new Map();
    this.pThing = stage.program(CLOTHES, VERT); this.pHead = stage.program(NOTHING, HEAD); this.pLay = stage.program(LAY); this.pHand = stage.program(NOTHING, FLAT); this.near = g.createVertexArray(); this.nearest = g.createBuffer(); g.bindVertexArray(this.near); g.bindBuffer(g.ARRAY_BUFFER, this.nearest); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindVertexArray(null);
  }
  async load(names) {
    const got = await fetchClothes(names); this.head ||= this.solid(face.points.flat().map((v, i) => (i % 3 === 2 ? v - 0.12 : v * 0.985)), face.triangles); this.skull ||= this.solid(ball.v, ball.f); this.throat ||= this.solid(pole.v, pole.f);
    for (const n of names) if (!this.things.has(n)) this.things.set(n, this.thing(got[n]));
  }
  has(names) { return !!this.head && names.every((n) => this.things.has(n)); }
  solid(v, f) { const g = this.g, vao = g.createVertexArray(); g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(f), g.STATIC_DRAW); g.bindVertexArray(null); return { vao, n: f.length }; }
  thing(b) {
    const g = this.g, d = new DataView(b), n = d.getUint32(0, true), m = d.getUint32(4, true), num = (k) => d.getFloat32(8 + k * 4, true), vao = g.createVertexArray(); g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Uint8Array(b, 32, n * 16), g.STATIC_DRAW);
    for (const [i, size, type, at] of [[0, 3, g.UNSIGNED_SHORT, 0], [1, 1, g.UNSIGNED_SHORT, 6], [2, 3, g.BYTE, 8], [3, 4, g.UNSIGNED_BYTE, 12]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, type, true, 16, at); }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint8Array(b, 32 + n * 16, m * 2), g.STATIC_DRAW); g.bindVertexArray(null);
    const kinds = new Set(); for (let i = 0; i < n; i++) kinds.add(d.getUint16(32 + i * 16 + 6, true) & 15);
    return { vao, n: m, low: [num(0), num(1), num(2)], wide: [num(3), num(4), num(5)], glass: kinds.has(3) };
  }
  surface(w, h) {
    if (this.w === w && this.h === h) return; const g = this.g; this.w = w; this.h = h;
    for (const t of [this.worn, this.out]) if (t) { g.deleteTexture(t.tex); g.deleteFramebuffer(t.fb); }
    this.rb?.forEach((r) => g.deleteRenderbuffer(r)); if (this.many) g.deleteFramebuffer(this.many);
    this.worn = this.stage.target(w, h, true); this.out = this.stage.target(w, h, true); this.many = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.many);
    const s = Math.min(4, g.getParameter(g.MAX_SAMPLES)); this.rb = [[g.RGBA8, g.COLOR_ATTACHMENT0], [g.DEPTH_COMPONENT16, g.DEPTH_ATTACHMENT]].map(([f, a]) => { const r = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, r); g.renderbufferStorageMultisample(g.RENDERBUFFER, s, f, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, a, g.RENDERBUFFER, r); return r; });
  }
  // `people`: [{ points, show, wear: [{ id, colour }] }], with points in pixels of the picture. `light`: how bright each
  // side of a face is (see `lightOn`). Returns the dressed picture, or null if there is nothing to put on.
  // `hands`: tracked hands, 21 points each. They stay in front of hats and glasses.
  draw(frame, w, h, people, hands = []) {
    if (!this.head) return null; // still loading
    const all = people.map((p) => ({ ...p, pose: poseOf(face, p.points), wear: p.wear.filter((x) => this.things.has(x.id)) })).filter((p) => p.pose && p.wear.length && p.show > 0); if (!all.length || !this.head) return null;
    all.sort((a, b) => b.pose.scale - a.pose.scale); if (all.length > 6) all.length = 6;
    const { g, stage } = this; this.surface(w, h);
    g.bindFramebuffer(g.FRAMEBUFFER, this.many); g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clearDepth(1); g.depthMask(true); g.colorMask(true, true, true, true); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL);
    all.sort((a, b) => a.pose.scale - b.pose.scale); const heads = [], front = new Float32Array(hands.flatMap(handParts));
    if (front.length) { g.bindBuffer(g.ARRAY_BUFFER, this.nearest); g.bufferData(g.ARRAY_BUFFER, front, g.STREAM_DRAW); }
    for (const p of all) {
      const { pose } = p, far = distance(pose, w, h), shift = nudges(face, pose, p.points, far), light = p.light || { left: [1, 1, 1], right: [1, 1, 1], warm: [1, 1, 1], level: 1 };
      const mid = [pose.x + shift.eyes[0], pose.y + shift.eyes[1]]; heads.push(...mid, pose.scale, p.show);
      // A neck turns and leans less than the head on it.
      const [qw, qx, qy, qz] = pose.q, sign = qw < 0 ? -1 : 1, less = [qw * sign, qx * sign * 0.3, qy * sign * 0.45, qz * sign * 0.35], len = Math.hypot(...less), neck = matrixOf(less.map((v) => v / len));
      const base = { size: [w, h], scale: pose.scale, far, grow: 1, pivot: [0, 0, 0], at: [pose.x, pose.y] }, chin = [0, -9.4, 4.3], down = (m) => { const v = [0, 1, 2].map((r) => m[r][0] * chin[0] + m[r][1] * chin[1] + m[r][2] * chin[2]), k = (far / (far - v[2] + 3)) * pose.scale; return [v[0] * k, -v[1] * k]; };
      const a = down(pose.turn), b = down(neck), under = [shift.jaw[0] + a[0] - b[0], shift.jaw[1] + a[1] - b[1]], flat = (m) => [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]];
      g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.BLEND); g.colorMask(false, false, false, false);
      const put = (prog, solid, o) => { g.useProgram(prog.p); stage.values(prog, { ...base, ...o }); g.bindVertexArray(solid.vao); g.drawElements(g.TRIANGLES, solid.n, g.UNSIGNED_SHORT, 0); };
      put(this.pHead, this.head, { turn: flat(pose.turn), nudge: shift.eyes }); put(this.pHead, this.skull, { turn: flat(pose.turn), nudge: shift.brow });
      if (p.wear.some((x) => ITEMS[x.id].slot === 'neck')) put(this.pHead, this.throat, { turn: flat(neck), nudge: under });
      if (front.length) { g.useProgram(this.pHand.p); stage.values(this.pHand, { size: [w, h] }); g.bindVertexArray(this.near); g.drawArrays(g.TRIANGLES, 0, front.length / 2); }
      g.colorMask(true, true, true, true);
      for (const glass of [false, true]) {
        if (glass) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); }
        for (const { id, colour } of p.wear) {
          const t = this.things.get(id), item = ITEMS[id]; if (glass && !t.glass) continue;
          const low = item.slot === 'neck';
          put(this.pThing, t, { turn: flat(low ? neck : pose.turn), nudge: low ? under : shift[item.sits] || shift.eyes, grow: item.grow || 1, pivot: item.pivot || [0, 0, 0], low: t.low, wide: t.wide, glass, neck: low, tinted: !!colour, tint: rgb(colour || '#ffffff'), plain: item.base || [0.5, 0.5, 0.5], sunL: light.left, sunR: light.right, warm: light.warm, exposure: light.level, show: p.show });
        }
      }
      g.depthMask(true); g.disable(g.BLEND);
    }
    g.disable(g.DEPTH_TEST); g.bindVertexArray(null);
    g.bindFramebuffer(g.READ_FRAMEBUFFER, this.many); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.worn.fb); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.bindTexture(g.TEXTURE_2D, this.worn.tex); g.generateMipmap(g.TEXTURE_2D);
    stage.run(this.pLay, this.out, { frame, worn: this.worn.tex, size: [w, h], heads, count: all.length });
    g.bindTexture(g.TEXTURE_2D, this.out.tex); g.generateMipmap(g.TEXTURE_2D); return this.out.tex;
  }
}

// A hand as triangles: the palm, and a strip with a pointed end along every finger bone.
function handParts(h) {
  const v = [], r = Math.hypot(h[0].x - h[9].x, h[0].y - h[9].y) * 0.15, tri = (...p) => p.forEach((q) => v.push(q.x, q.y));
  const palm = [0, 1, 5, 9, 13, 17].map((k) => h[k]), mid = { x: palm.reduce((t, p) => t + p.x, 0) / 6, y: palm.reduce((t, p) => t + p.y, 0) / 6 }, wide = palm.map((p) => { const d = Math.hypot(p.x - mid.x, p.y - mid.y) || 1; return { x: p.x + ((p.x - mid.x) / d) * r, y: p.y + ((p.y - mid.y) / d) * r }; });
  wide.forEach((p, i) => tri(mid, p, wide[(i + 1) % 6]));
  for (const k of [1, 5, 9, 13, 17]) for (let i = k; i < k + 3; i++) {
    const a = h[i], b = h[i + 1], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = ((b.x - a.x) / d) * r, y = ((b.y - a.y) / d) * r, p = [[a, 1], [a, -1], [b, 1], [b, -1]].map(([q, s]) => ({ x: q.x - y * s, y: q.y + x * s }));
    tri(p[0], p[1], p[2], p[1], p[2], p[3], p[2], p[3], { x: b.x + x, y: b.y + y }, p[0], p[1], { x: a.x - x, y: a.y - y });
  }
  // The arm behind it, as far as can be guessed from the way the hand points.
  const x = h[0].x - (h[5].x + h[17].x) / 2, y = h[0].y - (h[5].y + h[17].y) / 2, [a, b, c, d] = [[0, 1], [0, -1], [2.4, 1.3], [2.4, -1.3]].map(([k, s]) => ({ x: h[0].x + x * k - y * s * 0.33, y: h[0].y + y * k + x * s * 0.33 })); tri(a, b, c, b, c, d);
  return v;
}
// Light on a face changes softly from one picture to the next.
const slowly = (a, b) => (typeof a === 'number' ? a + (b - a) * 0.2 : a.map((v, i) => slowly(v, b[i])));
export const softly = (old, now) => (old ? Object.fromEntries(Object.keys(now).map((k) => [k, slowly(old[k], now[k])])) : now);
// How light falls on a face: the brightness of each cheek and the colour of the light, from a small copy of the picture.
let dot = null;
// The colours of someone's clothes under the chin and of their hair, which is how they are known again after a cut.
let signs = null;
export function signsOf(picture, points, w, h) {
  signs ||= Object.assign(document.createElement('canvas'), { width: 2, height: 1 }).getContext('2d', { willReadFrequently: true }); signs.imageSmoothingQuality = 'high';
  const top = points[10], chin = points[152], dx = chin.x - top.x, dy = chin.y - top.y, r = Math.max(2, Math.hypot(dx, dy) * 0.22), kx = picture.width / w, ky = picture.height / h;
  [[chin.x + dx * 0.2, chin.y + Math.abs(dy) * 0.85], [top.x - dx * 0.14, top.y - dy * 0.14]].forEach(([x, y], k) => { const x0 = Math.min(w - 2 * r, Math.max(0, x - r)), y0 = Math.min(h - 2 * r, Math.max(0, y - r)); signs.drawImage(picture, x0 * kx, y0 * ky, 2 * r * kx, 2 * r * ky, k, 0, 1, 1); });
  const d = signs.getImageData(0, 0, 2, 1).data; return [d[0], d[1], d[2], d[4], d[5], d[6]];
}
export function lightOn(picture, points, w, h) {
  dot ||= Object.assign(document.createElement('canvas'), { width: 4, height: 1 }).getContext('2d', { willReadFrequently: true });
  const r = Math.max(2, Math.abs(points[454].x - points[234].x) * 0.12), kx = picture.width / w, ky = picture.height / h; dot.imageSmoothingQuality = 'high';
  [50, 280, 9, 168].forEach((i, k) => dot.drawImage(picture, (points[i].x - r) * kx, (points[i].y - r) * ky, 2 * r * kx, 2 * r * ky, k, 0, 1, 1));
  const d = dot.getImageData(0, 0, 4, 1).data, lum = (k) => (d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11) / 255, a = lum(0), b = lum(1), top = Math.max(a, b, lum(2), 0.04);
  // Skin can be any shade, so only the difference between the two sides is trusted fully; the level is kept within reason.
  const side = (v) => { const k = Math.min(1.12, Math.max(0.5, (v / top) ** 1.6)); return [k, k, k]; };
  return { left: side(a), right: side(b), warm: [1, 1, 1], level: Math.min(1.12, Math.max(0.32, 0.36 + top * 1.05)) };
}
