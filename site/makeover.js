// Turns the visitor's own room into another time. The walls, floor and ceiling take on the place's, laid out so that they meet where the
// real ones meet; furniture keeps its shape under the new lights; and everything stays where it is in the room when the camera moves.
const HEAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
const vec3 GREY = vec3(.299, .587, .114);
float lum(vec3 c) { return dot(c, GREY); }
`;
// Sharpens what the finder says (a coarse map) along the edges of the picture it looked at, and mixes in the map before, against flicker.
const REFINE = HEAD + `
uniform sampler2D kinds, shot, before, other; uniform vec3 oldX, oldY; uniform float keep; uniform vec2 dots;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y); vec3 me = textureLod(shot, q, 0.).rgb; vec4 sum = vec4(0.); float all = 0.;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec2 d = vec2(x, y), s = q + d * .8 / dots; vec3 c = textureLod(shot, s, 1.).rgb - me; float w = exp(-dot(c, c) * 90. - dot(d, d) * .14); sum += w * texture(kinds, s); all += w;
  }
  sum /= all; vec2 b = vec2(dot(oldX, vec3(q, 1.)), dot(oldY, vec3(q, 1.))); vec2 e = step(vec2(0.), b) * step(b, vec2(1.));
  // Where somebody stood before, there is nothing to mix in: the new look counts at once.
  b.y = 1. - b.y; vec4 old = texture(before, b); o = mix(sum, old, keep * e.x * e.y * clamp(dot(old, vec4(1.)) + dot(texture(other, b), vec4(1.)), 0., 1.));
}`;
// What the room is like behind the people, remembered from when they stood somewhere else.
const REMEMBER = HEAD + `
uniform sampler2D now, nowA, nowB, was; uniform vec3 oldX, oldY; uniform float trust;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y), b = vec2(dot(oldX, vec3(q, 1.)), dot(oldY, vec3(q, 1.))), e = step(vec2(0.), b) * step(b, vec2(1.));
  float seen = dot(texture(nowA, uv), vec4(1.)) + dot(texture(nowB, uv), vec4(1.)); o = texture(now, uv) + texture(was, vec2(b.x, 1. - b.y)) * clamp(1. - seen, 0., 1.) * trust * e.x * e.y;
}`;
// The room without the people: what is behind them is filled in from around them, coarser the further in.
const EMPTY = HEAD + `
uniform sampler2D frame, mask; uniform float has;
void main() { vec2 q = vec2(uv.x, 1. - uv.y); float m = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; m = max(m, textureLod(mask, vec2(q.x, 1. - q.y) + vec2(cos(a), sin(a)) * .012, 1.).r); } float w = (1. - smoothstep(.06, .3, m) * has) * .996 + .004; o = vec4(textureLod(frame, q, 1.).rgb * w, w); }`;
const MAKE = HEAD + `
uniform sampler2D frame, plate, mask, kindsA, kindsB, pastA, pastB, place0, place1; uniform vec3 toX, toY, mapX, mapY, lamp, deep; uniform vec2 lines, size; uniform vec4 world; uniform float swap, pulse, amount, known, time, whole;
vec2 worldAt(vec2 q) { float asp = size.x / size.y, s = sin(world.w), c = cos(world.w); vec2 p = mat2(c, -s, s, c) * ((q - .5) * vec2(asp, 1.) / world.z); if (world == vec4(0., 0., 1., 0.)) return q; p = p / vec2(asp, 1.) + .5 + world.xy; return 1. - abs(1. - mod(p, 2.)); }
vec3 place(vec2 q, float lod) { q = worldAt(q); return mix(textureLod(place0, q, lod).rgb, textureLod(place1, q, lod).rgb, swap); }
float fold(float v, float a, float b) { float t = mod((v - a) / (b - a), 2.); return a + (b - a) * (1. - abs(1. - t)); }
vec3 bare(vec2 q, float lod) { vec4 c = textureLod(plate, vec2(q.x, 1. - q.y), lod); return c.rgb / max(c.a, 1e-4); }
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  // Drawn top first, like the pictures of the places, because it is used in their stead.
  vec2 q = uv, s = vec2(dot(toX, vec3(q, 1.)), dot(toY, vec3(q, 1.))), m = clamp(vec2(dot(mapX, vec3(q, 1.)), dot(mapY, vec3(q, 1.))), .002, .998); m.y = 1. - m.y;
  vec4 A = texture(kindsA, m), B = texture(kindsB, m), glowB = textureLod(kindsB, m, 4.5);
  // How much the place is stretched here says how blurred a copy to take, so a far camera doesn't make it sparkle.
  float lod = max(0., log2(max(length(dFdx(s)) * 1024., length(dFdy(s)) * 576.)) - .3);
  // A new room altogether: only the place, but it stays put when the camera turns.
  if (whole > 0.) { o = vec4(place(vec2(fold(s.x, 0., 1.), fold(s.y, 0., 1.)), 0.), 1.); return; }
  float who = clamp(1. - dot(A, vec4(1.)) - dot(B, vec4(1.)), 0., 1.);
  // Where somebody stood a moment ago the room carries on, the way it was remembered or else the way it mostly is around there.
  // What the outline misses next to them stays theirs, unless it looks just like the room.
  float gone = who * (1. - smoothstep(.02, .2, textureLod(mask, vec2(q.x, 1. - q.y), 5.).r) * smoothstep(.07, .2, length(textureLod(frame, q, 1.).rgb - bare(q, 3.))));
  vec4 a4 = textureLod(kindsA, m, 5.), b4 = textureLod(kindsB, m, 5.), a5 = texture(pastA, m), b5 = texture(pastB, m); a4 *= a4 * a4; b4 *= b4 * b4;
  float n4 = dot(a4, vec4(1.)) + dot(b4, vec4(1.)) + .00001, n5 = dot(a5, vec4(1.)) + dot(b5, vec4(1.)), sure = smoothstep(.3, .7, n5); n5 += .001;
  A += gone * mix(a4 / n4, a5 / n5, sure); B += gone * mix(b4 / n4, b5 / n5, sure); who -= gone;
  // Until the finder has had its first look, everything only gets the light of the place.
  A *= known; B.x = mix(1., B.x, known); B.yzw *= known; who *= known; glowB *= known;
  vec3 real = textureLod(frame, q, 0.).rgb; float open1 = textureLod(plate, vec2(q.x, 1. - q.y), 1.).a; vec3 mean = bare(q, 5.);
  float y = lum(real), near = lum(bare(q, 3.4)), all = lum(textureLod(plate, vec2(.5), 9.).rgb / max(.01, textureLod(plate, vec2(.5), 9.).a));
  // Edges, creases and shadows of the real surfaces stay visible on the new ones.
  float detail = mix(1., clamp((y + .05) / (near + .05), .42, 1.75), smoothstep(.75, .99, open1)), shade = pow(clamp((lum(mean) + .06) / (all + .06), .3, 2.2), .55);
  float x = fold(s.x, 0., 1.), c0 = lines.x, f0 = lines.y;
  vec3 onWall = place(vec2(x, fold(s.y, c0 + .012, f0 - .012)), lod), onFloor = place(vec2(x, fold(s.y, f0 + .012, .995)), lod), above = c0 > .08 ? place(vec2(x, fold(s.y, .004, c0 - .012)), lod) : place(vec2(x, fold(s.y, .0, .1)), 3.5);
  vec3 air = place(vec2(x, clamp(s.y, .05, .95)), 5.5); float top = max(max(air.r, air.g), max(air.b, .12)); vec3 tint = mix(air / top, lamp, .3); float level = .34 + .75 * smoothstep(.02, .6, lum(air));
  // Things keep their shape and a little of their own colour, in the lights of the place.
  float t = y * y * (3. - 2. * y); t = mix(y, t, .5); vec3 lit = mix(vec3(t), real * (t + .04) / (y + .04), .42) * tint * 1.25 + deep * .3 * (1. - t); lit = lit * level + tint * pow(max(0., detail - 1.), 1.4) * .35;
  float rub = detail * shade;
  vec3 wall = onWall * rub * 1.04 + lit * .1, floorC = onFloor * mix(1., rub, .85) * 1.04 + lit * .1, ceil1 = above * mix(1., rub, .8) + lit * .1;
  // Windows look out on the evening of the place, with a few lights in the distance.
  vec2 g = vec2(s.x * 16. / 9., s.y) * 26.; vec2 id = floor(g); float h = rnd(id); vec2 f = fract(g) - .5 - (vec2(rnd(id + 3.), rnd(id + 7.)) - .5) * .5;
  vec3 out1 = mix(deep * 1.3, mix(lamp, tint, .5), .2 + .55 * y) + mix(lamp, vec3(1.), h * .5) * step(.72, h) * smoothstep(.34, .2, length(f)) * (.35 + .4 * sin(time * (.4 + h) + h * 30.) * .5) * .8; out1 *= mix(.8, 1.15, detail * .5);
  // Pictures and screens show the place itself, in its brightest colours.
  vec3 art = place(vec2(fract(s.x * 1.7 + .13), mix(c0 + .05, f0 - .05, fract(s.y * 1.9 + .2))), 2.) * 1.35 + lamp * .1; art = mix(art, lit, .3) * mix(.75, 1.2, clamp(y, 0., 1.));
  vec3 leaf = mix(lit, vec3(.25, .6, .3) * (t + .05) * tint * 1.5, .45), shine = lamp * (.55 + 1.1 * y + .5 * pulse) + vec3(.35) * y;
  float sum = dot(A, vec4(1.)) + dot(B, vec4(1.)) + who + .001;
  vec3 c = (wall * A.x + floorC * A.y + ceil1 * A.z + out1 * A.w + lit * B.x + art * B.y + leaf * B.z + shine * B.w + real * mix(vec3(1.), tint, .35) * who) / sum;
  c += lamp * glowB.w * (.35 + .35 * pulse) * (1. - B.w) * .9;
  o = vec4(mix(real, clamp(c, 0., 1.), amount), 1.);
}`;

export class Makeover {
  constructor(stage) {
    this.stage = stage; [this.pRefine, this.pEmpty, this.pMake, this.pRemember] = [REFINE, EMPTY, MAKE, REMEMBER].map((s) => stage.program(s));
    this.raw = [stage.texture(), stage.texture()]; this.shot = stage.texture(); this.maps = null; this.known = 0;
  }
  sizes(W, H) {
    const { stage: s } = this, k = Math.min(1, 1280 / Math.max(W, H)), size = [Math.round(W * k), Math.round(H * k)];
    if (this.size?.join() === size.join()) return; if (this.size) s.drop([...this.maps.flat(), ...this.past.flat(), this.plate, this.made]);
    const m = 512 / Math.max(W, H), [w, h] = [Math.round(W * m), Math.round(H * m)]; this.size = size; this.known = 0;
    this.maps = [0, 1].map(() => [s.target(w, h, true), s.target(w, h, true)]); this.past = [0, 1].map(() => [s.target(w >> 1, h >> 1), s.target(w >> 1, h >> 1)]); this.plate = s.target(w, h, true); this.made = s.target(...size, true);
  }
  // A new look at the room: { w, h, kinds }, the picture it was made from, and how that picture lies over the one before (see `between`).
  learn(map, picture, old, keep, W = picture.width, H = picture.height) {
    const { stage: s } = this, { g } = s; this.sizes(W, H);
    for (const n of [0, 1]) {
      const part = (this.parts ||= [])[n]?.length === map.w * map.h * 4 ? this.parts[n] : (this.parts[n] = new Uint8Array(map.w * map.h * 4));
      for (let i = 0, k = n * 4; i < part.length; i += 4, k += 8) { part[i] = map.kinds[k]; part[i + 1] = map.kinds[k + 1]; part[i + 2] = map.kinds[k + 2]; part[i + 3] = map.kinds[k + 3]; }
      g.bindTexture(g.TEXTURE_2D, this.raw[n]); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, map.w, map.h, 0, g.RGBA, g.UNSIGNED_BYTE, part);
    }
    s.load(this.shot, picture, true); this.maps.reverse(); this.past.reverse(); const oldX = old.slice(0, 3), oldY = old.slice(3);
    for (const n of [0, 1]) { const to = this.maps[0][n]; s.run(this.pRefine, to, { kinds: this.raw[n], shot: this.shot, before: this.maps[1][n].tex, other: this.maps[1][1 - n].tex, oldX, oldY, keep: this.known ? keep : 0, dots: [map.w, map.h] }); this.mips(to); }
    for (const n of [0, 1]) s.run(this.pRemember, this.past[0][n], { now: this.maps[0][n].tex, nowA: this.maps[0][0].tex, nowB: this.maps[0][1].tex, was: this.past[1][n].tex, oldX, oldY, trust: this.known ? 1 : 0 });
    this.known ||= 0.01;
  }
  mips(t) { const { g } = this.stage; g.bindTexture(g.TEXTURE_2D, t.tex); g.generateMipmap(g.TEXTURE_2D); }
  // to: from the picture to the place. map: from this picture to the one the room was learned from. lines: ceiling and floor of the place.
  draw({ to, map, lines, lamp, deep, amount = 1, dt = 0.03, time = 0, whole = false }, { frame, mask, places, swap, pulse, W, H, world = [0, 0, 1, 0] }) {
    const { stage: s } = this; this.sizes(W, H); if (this.known) this.known = Math.min(1, this.known + dt * 2.5);
    s.run(this.pEmpty, this.plate, { frame, mask, has: 1 }); this.mips(this.plate);
    s.run(this.pMake, this.made, { frame, mask, whole: whole ? 1 : 0, plate: this.plate.tex, kindsA: this.maps[0][0].tex, kindsB: this.maps[0][1].tex, pastA: this.past[0][0].tex, pastB: this.past[0][1].tex, place0: places[0], place1: places[1], toX: to.slice(0, 3), toY: to.slice(3), mapX: map.slice(0, 3), mapY: map.slice(3), lamp, deep, lines, size: [W, H], world, swap, pulse, amount, known: this.known, time: time % 600 });
    this.mips(this.made); return this.made.tex;
  }
}
