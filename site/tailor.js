// Makes new clothes out of the ones people are wearing: suits, dresses, denim, sequins. The person finder says which dots of
// the picture are clothes. Those get the cloth of the time, and keep their own shape, folds and light. Nothing is ever taken
// off or made shorter. It draws on the same graphics link as stage.js, before the hats and glasses go on.
import { CLOTHS } from './lib/wardrobe.js';
import { rgb } from './lib/settings.js';

// The outline of the clothes is small, so along an edge it follows the colours of the sharp picture. What comes out is only
// the clothes, so blurring it gives how bright they are around a dot, without the wall behind them mixed in.
const CUT = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D frame, mask; uniform vec2 size;
float at(vec2 q) { vec2 m = texture(mask, vec2(q.x, 1. - q.y)).rg; return min(m.x * 1.2, m.y); }
void main() {
  if (textureLod(mask, vec2(uv.x, 1. - uv.y), 4.).g < .004) { o = vec4(0.); return; } // no clothes anywhere near
  float c = at(uv); vec3 me = texture(frame, uv).rgb; vec2 px = vec2(1.6 / 256.) * vec2(min(1., size.y / size.x), min(1., size.x / size.y));
  float low = c, top = c; for (int i = 0; i < 8; i++) { float a = float(i) * .7854, b = at(uv + vec2(cos(a), sin(a)) * px * 3.); low = min(low, b); top = max(top, b); }
  if (top > .05 && low < .95) {
    float sum = 0., all = 0.; for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec2 d = vec2(x, y); vec3 a = textureLod(frame, uv + d * px, 1.).rgb - me; float w = exp(-dot(a, a) * 90. - dot(d, d) * .09); sum += w * at(uv + d * px); all += w; }
    c = sum / all;
  }
  c = smoothstep(.34, .66, c); o = vec4(me * c, c);
}`;

// Everything here is measured in centimetres from the hollow of the neck: x to the side, y down.
const SEW = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D frame, cut; uniform vec2 size; uniform float time; uniform int count;
uniform vec4 body[6], more[6], colours[24]; // body: neck x, neck y, dots in a centimetre, lean. more: cloth, how far turned, waist, how much shows
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float soft = .1; // how many centimetres one dot of the picture is, so that fine patterns fade out instead of flickering
float line(float d, float w) { return smoothstep(w + soft, max(0., w - soft), abs(d)); }
float disc(vec2 p, float r) { return smoothstep(r + soft, r - soft, length(p)); }
float stripe(float x, float gap, float w) { float d = abs(fract(x / gap + .5) - .5) * gap; return smoothstep(w + soft, max(0., w - soft), d) * smoothstep(gap * .55, gap * .2, soft); }
vec2 spin(vec2 p, float a) { float s = sin(a), k = cos(a); return mat2(k, s, -s, k) * p; }
// One flower: a middle and petals.
vec4 flower(vec2 p, float r, float n, vec3 petal, vec3 heart) { float a = atan(p.y, p.x), d = length(p), e = r * (.68 + .32 * abs(cos(a * n * .5))); float on = smoothstep(e + soft, e - soft, d); return vec4(mix(petal * (.86 + .2 * d / r), heart, smoothstep(r * .3 + soft, r * .3 - soft, d)), on); }
vec3 scatter(vec2 p, vec3 c, float gap, float r, float n, vec3 a, vec3 b, vec3 heart, float often) {
  vec2 id = floor(p / gap); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 k = id + vec2(x, y); float h = rnd(k + 3.7); if (h > often) continue; vec2 m = (k + .5 + (vec2(rnd(k), rnd(k + 9.1)) - .5) * .55) * gap; vec4 f = flower(spin(p - m, h * 40.), r * (.7 + .6 * rnd(k + 5.)), n, rnd(k + 1.3) > .5 ? a : b, heart); c = mix(c, f.rgb, f.a); } return c;
}
// Tartan: broad bands both ways that mix where they cross, with thin lines between.
vec3 tartan(vec2 p, float g, vec3 a, vec3 b, vec3 l) { float u = smoothstep(.02, .06, abs(fract(p.x / g) - .5) - .22), v = smoothstep(.02, .06, abs(fract(p.y / g) - .5) - .22); vec3 c = mix(a, b, (u + v) * .5); float w = g * .016; c = mix(c, l, .75 * max(stripe(p.x + g * .02, g, w), stripe(p.y + g * .02, g, w))); return mix(c, c * .55, .8 * max(stripe(p.x - g * .5, g, w * 1.7), stripe(p.y - g * .5, g, w * 1.7))); }
vec4 thing(vec2 p, vec3 c, float g) { return vec4(c, g); }
// How far to the side the opening of a jacket is, at each height.
float opening(float y, float deep, float wide) { return wide * (1. - clamp((y + 5.) / (deep + 5.), 0., 1.)); }

// The colour of the cloth at one spot, and how much it shines. raw: a, b, c, d are its four colours. p: the spot. f: the fold it lies in.
vec4 cloth(int k, vec2 p, float waist, float f, vec3 a, vec3 b, vec3 c, vec3 d) {
  float side = abs(p.x), x = p.x * (1. + .00035 * p.x * p.x), low = smoothstep(waist - .35, waist + .35, p.y), weave = .94 + .1 * noise(p * vec2(3.2, 7.)) * smoothstep(.5, .1, soft); vec2 q = vec2(x, p.y); vec3 o = a; float shine = 0.;
  if (k <= 3) { // suits. 1: plain, 2: pinstripes, 3: checks. b: shirt, c: tie or none, d: lines
    o = a * weave; if (k == 2) o = mix(o, d, .6 * stripe(x, 2.4, .09)); if (k == 3) { o = mix(o, d, .34 * (stripe(x, 5.2, .5) + stripe(p.y, 5.2, .5))); o = mix(o, d, .5 * max(stripe(x - 2.6, 5.2, .09), stripe(p.y - 2.6, 5.2, .09))); }
    float v = opening(p.y, 33., 8.2), e = side - v; if (p.y < 33.) {
      float lap = p.y < 9. ? 4.6 + .16 * p.y : 6.9 * smoothstep(33., 11., p.y), in1 = smoothstep(soft, -soft, e);
      o *= 1. - .42 * smoothstep(1.6, .0, e - lap) * step(lap, e) * step(e, lap + 1.6); o = mix(o, o * 1.13 + .012, step(0., e) * step(e, lap)); o *= 1. - .6 * line(p.y - 8.4 - e * .34, .13) * step(0., e) * step(e, lap + .4);
      vec3 shirt = b * (1. - .3 * smoothstep(-2.6, 0., e)) * (.97 + .03 * weave); float tip = side * 1.05 - 1.2, col = step(p.y, tip + 1.2) * step(p.y, 5.4); shirt *= 1. - .25 * line(p.y - tip - 1.2, .22) * step(p.y, 6.);
      if (c.r >= 0.) { float w = p.y < 1.6 ? 2.1 + .1 * p.y : 1.5 + p.y * .092; vec3 t = c * (.8 + .4 * step(.5, fract((x + p.y) / 4.4))) * (1. - .35 * smoothstep(w * .3, w, side)); t *= 1. - .4 * line(p.y - 2., .25); shirt = mix(shirt, t, smoothstep(w + soft, w - soft, side) * step(-2.8, p.y) * (1. - col * step(2.1, side))); shine = .1 * step(side, w); }
      else shirt *= 1. - .3 * disc(vec2(x, mod(p.y, 7.) - 3.5), .5);
      o = mix(o, shirt, in1);
    } else if (p.y < waist + 16.) { o *= 1. - .55 * line(x - 1.4, .14); vec2 u = vec2(x + .4, p.y - 36.5); for (int i = 0; i < 2; i++) { float r = disc(u - vec2(0., float(i) * 10.), .95); o = mix(o, a * .45 + .06 * disc(u - vec2(-.2, float(i) * 10. - .25), .4), r); } }
    o *= 1. - .5 * line(p.y - 17. - .1 * (x - 8.), .16) * step(8.5, x) * step(x, 18.); o = mix(o, b * .82, step(10.4, x) * step(x, 15.6) * step(15.9 + .1 * (x - 8.), p.y) * step(p.y, 16.9 + .1 * (x - 8.)));
    o *= 1. - .45 * line(p.y - waist - 8., .2) * step(9., side) * step(side, 19.); if (p.y > waist + 20.) o *= 1. - .18 * line(side - 10., .3);
    return thing(p, o, shine);
  }
  if (k == 4) { // beads in fans, over the whole dress. b: gold, c: second bead
    vec2 g = vec2(9., 10.5), u = q / g; float row = floor(u.y); u.x += mod(row, 2.) * .5; vec2 s = (fract(u) - vec2(.5, 1.)) * g; float r = length(s), t = atan(s.x, -s.y); vec3 bead = b * (.7 + .8 * rnd(floor(p * 2.4)));
    o = a * (.86 + .2 * noise(p * 1.7)); o = mix(o, bead, max(max(line(r - 8.6, .24), line(r - 7.4, .12)), max(line(r - 4.2, .16), step(r, 8.6) * step(4.2, r) * line(sin(t * 6.) * r / 6., .1)))); o = mix(o, mix(c, bead, .3), disc(s + vec2(0., 2.4), 1.1));
    float hem = smoothstep(waist + 12., waist + 14., p.y); o = mix(o, mix(a * .55, b * .85, stripe(x + sin(p.y * .3) * .3, 1.1, .2)), hem * .9); float glint = pow(rnd(floor(p * 2.) + floor(f * 9.)), 22.); return thing(p, o + b * glint * 1.4, .35);
  }
  if (k == 5) { // spots. b: spot, c: belt and collar
    float g = 5.2; vec2 u = q / g; u.x += mod(floor(u.y), 2.) * .5; o = mix(a * weave, b, disc((fract(u) - .5) * g, 1.25)); o = mix(o, c, line(p.y - waist, 1.5)); o = mix(o, c, smoothstep(soft, -soft, side - 9.) * smoothstep(soft, -soft, p.y - 3.2 + abs(side - 5.) * .5) * .96); return thing(p, o, .05);
  }
  if (k == 6) { // small flowers. b, c: petals, d: leaves
    o = a * weave; o = scatter(p + 40., o, 3.1, .8, 3., d, d * .8, d, .7); o = scatter(p, o, 5.4, 1.75, 5., b, c, vec3(.95, .85, .45), .85); o *= 1. - .35 * line(p.y - waist, .7); return thing(p, o, 0.);
  }
  if (k == 7) { // big flowers of the sixties
    o = a; o = scatter(p + 13., o, 9.5, 3., 8., d, b, a, .75); o = scatter(p, o, 15., 5.4, 6., b, c, d, .9); return thing(p, o * weave, 0.);
  }
  if (k == 8) { // tie-dye: a spiral from the middle of the chest
    vec2 u = p - vec2(0., 17.); float r = length(u), t = atan(u.y, u.x) / 6.2832, w = fract(t * 3. + r * .035 + .16 * (cloud(p * .22) - .5)), e = w * 4.; vec3 h = e < 1. ? mix(a, b, smoothstep(.25, .75, e)) : e < 2. ? mix(b, c, smoothstep(.25, .75, e - 1.)) : e < 3. ? mix(c, d, smoothstep(.25, .75, e - 2.)) : mix(d, a, smoothstep(.25, .75, e - 3.));
    float white = smoothstep(.56, .9, cloud(vec2(t * 34., r * .32))) * .85 + .25 * smoothstep(.5, .8, cloud(p * .6)); o = mix(h, vec3(.96, .94, .9), clamp(white, 0., .85)); return thing(p, mix(o, vec3(.2, .28, .42) * (.8 + .4 * noise(p * .5)), low), 0.);
  }
  if (k == 9) { // seventies curves, with a wide open collar. b, c, d: the bands
    vec2 g = vec2(13., 17.), u = q / g; u.x += mod(floor(u.y), 2.) * .5; vec2 s = (fract(u) - .5) * g; float r = length(s * vec2(1., .74)); o = r < 2. ? d : r < 3.7 ? b : r < 5.2 ? a : r < 6.4 ? c : a; float w = .16 + soft; o = mix(o, b, .0 * w);
    float v = opening(p.y, 17., 5.), e = side - v, wing = step(0., e) * smoothstep(soft, -soft, e - 9.5 + max(0., p.y + 1.) * .3) * smoothstep(soft, -soft, p.y - 9.5 + e * .35); o = mix(o, a * 1.05, wing); o *= 1. - .45 * wing * line(p.y - 9. + e * .35, .35); o *= 1. - .4 * line(x, .1) * step(17., p.y) * (1. - low); if (p.y > 16.) o = mix(o, vec3(.93, .9, .82), disc(vec2(x, mod(p.y, 8.) - 4.), .55) * (1. - low));
    vec3 leg = vec3(.93, .88, .76) * (.95 + .08 * weave); leg = mix(leg, vec3(.24, .13, .07), line(p.y - waist - 1.6, 1.7)); leg = mix(leg, vec3(.85, .65, .25), line(p.y - waist - 1.6, 1.3) * line(x, 1.9) * (1. - line(p.y - waist - 1.6, .7) * line(x, 1.2))); return thing(p, mix(o, leg, low), .22 * (1. - low));
  }
  if (k == 10) { // sequins. b: the glint
    vec2 u = vec2(q.x, q.y) / 1.05; u.x += mod(floor(u.y), 2.) * .5; vec2 id = floor(u), s = fract(u) - .5; float h = rnd(id), turn = rnd(id + 4.4), lit = pow(max(0., sin(h * 6.28 + f * 5. + p.x * .09 + time * (.5 + turn))), 6.), far = smoothstep(1.1, .35, soft); o = a * (.5 + .75 * mix(.5, h, far)) * mix(1., .62 + .5 * smoothstep(.55, .3, length(s)), far); o += b * mix(.16, lit * 1.25, far) * smoothstep(.52, .3, length(s)); o += b * step(.988, rnd(id + floor(time * 6.))) * disc(s * 1.05, .3 + soft) * 1.2; return thing(p, o, .5);
  }
  if (k == 11) { // eighties shapes. b, c, d: neon
    vec2 g = vec2(12.), id = floor(q / g); o = a; for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++) { vec2 m = id + vec2(xx, y); float h = rnd(m), t = rnd(m + 2.2); vec2 s = spin(q - (m + .5 + (vec2(h, t) - .5) * .5) * g, h * 6.28); vec3 e = t < .33 ? b : t < .66 ? c : d; float on;
      if (h < .25) on = line(s.y - 1.5 * sin(s.x * 1.1), .55) * step(abs(s.x), 6.); else if (h < .5) on = line(length(s) - 3., .55); else if (h < .75) on = max(-s.y - 2., abs(s.x) * .87 + s.y * .5 - 2.) < 0. ? 1. : 0.; else on = step(max(abs(s.x) - 4.6, abs(s.y) - 2.8), 0.) * stripe(s.x, 1.7, .4); o = mix(o, e, on); }
    o = mix(o, vec3(.08), .8 * disc(mod(q + 3., 6.) - 3., .32) * step(.5, rnd(floor((q + 3.) / 6.)))); return thing(p, mix(o, vec3(.42, .56, .74) * (.72 + .55 * cloud(p * .55)), low), .05);
  }
  if (k == 12 || k == 13) { // 12: a plaid shirt, 13: the same worn open over a T-shirt. d: T-shirt
    o = tartan(q, 11., a, b, c) * weave; if (k == 13) { float w = 6.5 + .09 * p.y + .7 * sin(p.y * .16); float e = side - w; o *= 1. - .4 * smoothstep(1.4, 0., e) * step(0., e); o = mix(o, d * weave * (1. - .35 * smoothstep(-2.4, 0., e)), smoothstep(soft, -soft, e)); } else { o *= 1. - .35 * line(side - 1.5, .1); o = mix(o, vec3(.9), disc(vec2(x, mod(p.y, 8.) - 4.), .5)); float e = side - p.y * .2 - 1.; o *= 1. - .4 * line(p.y - 7. + side * .35, .2) * step(1., side) * step(side, 9.); }
    o *= 1. - .3 * line(p.y - 16., .15) * step(6.5, side) * step(side, 16.); vec3 leg = vec3(.25, .36, .53) * (.75 + .5 * cloud(p * .5)); return thing(p, mix(o, leg, low), 0.);
  }
  if (k == 14 || k == 15) { // denim. 15: washed with acid. b: stitching, d: T-shirt
    float grain = noise(vec2(p.x * 5. + p.y * 5., p.y * 5. - p.x * 5.) * vec2(1., .22)) * smoothstep(.45, .12, soft); o = a * (.84 + .26 * grain); o = mix(o, vec3(.74, .82, .92), k == 15 ? smoothstep(.42, .72, cloud(p * .42)) * .85 : .3 * smoothstep(.45, .85, cloud(p * .17 + 3.)));
    if (p.y < waist + 8.) { float w = 4.2 + .04 * p.y, e = side - w; float s = max(max(line(e - 3., .1), line(p.y - 12., .1) * step(3., e)), max(line(p.y - 12.8, .1) * step(3., e), line(side - 13. + p.y * .12, .1) * step(13., p.y))); s *= .5 + .5 * step(.35, fract((p.x + p.y) * .9)); o = mix(o, b, .75 * s); o *= 1. - .3 * line(p.y - 21., .3) * step(8., side) * step(side, 17.); o = mix(o, vec3(.75, .73, .66), disc(vec2(e - 1.4, mod(p.y, 9.) - 4.5), .7)); float wing = smoothstep(soft, -soft, e - 8.) * smoothstep(soft, -soft, p.y - 6.5 + (e) * .25) * step(0., e); o = mix(o, a * 1.12, wing * .8); o *= 1. - .4 * line(p.y - 6.5 + e * .25, .22) * step(0., e) * step(e, 8.); o *= 1. - .45 * smoothstep(1.2, 0., e) * step(0., e); o = mix(o, d * weave * (1. - .35 * smoothstep(-2.4, 0., e)), smoothstep(soft, -soft, e)); }
    else o = mix(o, b, .55 * line(side - 11.5, .1)); return thing(p, o, 0.);
  }
  if (k == 16) { // a leather jacket over a T-shirt. b: zip, d: T-shirt
    o = a * (.8 + .5 * noise(p * vec2(.35, .6)) + .16 * noise(p * 4.)); float v = opening(p.y, 40., 9.5), mid = x - max(0., 26. - p.y) * .16, e = side - v; float lap = 7.6 * smoothstep(33., 10., p.y); o *= 1. - .6 * smoothstep(1.4, 0., e - lap) * step(lap, e) * step(e, lap + 1.4); o = mix(o, o * 1.5 + .02, step(0., e) * step(e, lap)); o *= 1. - .7 * line(p.y - 8. - e * .4, .16) * step(0., e) * step(e, lap);
    float teeth = .55 + .45 * step(.5, fract(p.y * 1.3)); o = mix(o, b * teeth, max(line(e, .32) * step(p.y, 40.), line(x, .3) * step(40., p.y) * (1. - low))); o = mix(o, b * teeth, line(p.y - 27. - (x - 6.) * .55, .28) * step(6., x) * step(x, 17.)); o = mix(o, d * weave * (1. - .4 * smoothstep(-2.6, 0., e)), smoothstep(soft, -soft, e + .3)); vec3 leg = vec3(.16, .23, .38) * (.75 + .5 * cloud(p * .4)); float in1 = smoothstep(soft, -soft, e); return thing(p, mix(o, leg, low), .6 * (1. - low) * (1. - in1));
  }
  if (k == 17) { // blocks of colour
    float t = p.y + 2. * sin(x * .1); o = p.x * .5 + p.y < 17. ? a : p.y - p.x * .22 < 31. ? b : c; o = mix(o, d, max(line(p.x * .5 + p.y - 17., .8), line(p.y - p.x * .22 - 31., .8))); o = mix(o, d, .9 * line(x, .28) * (1. - low)); return thing(p, mix(o * weave, d * .92, low), .25);
  }
  if (k == 18) { // velour, with a zip. b: stripe down the side
    o = a * (.9 + .16 * noise(p * vec2(1.6, .7))); o = mix(o, b, .9 * line(x, .24) * (1. - low)); o *= 1. - .35 * line(p.y - waist, 1.2); o = mix(o, b, max(line(p.y - waist - 1.8, .25), line(p.y - waist + 1.8, .25)) * .5); o = mix(o, b, .9 * line(side - 21., .5) * step(p.y, 60.)); return thing(p, o + a * .55 * smoothstep(.95, 1.35, f), .2);
  }
  if (k == 19) { // stripes across. b: stripe, d: below the waist
    o = mix(a * weave, b, stripe(p.y + .012 * x * x, 4.4, 1.05)); return thing(p, mix(o, d * weave, low), 0.);
  }
  if (k == 20) { // a baseball jacket: sleeves in another colour. b: sleeves, c: trim, d: T-shirt
    float arm = smoothstep(18.6 - soft, 18.6 + soft, side + .03 * p.y); o = mix(a * (.9 + .16 * noise(p * 1.4)), b * weave, arm); float cuff = step(waist - 5., p.y) * (1. - low); o = mix(o, mix(a * .8, c, stripe(p.y, 1.9, .36)), cuff * (1. - arm)); float e = side - 3.6 - .05 * p.y; o = mix(o, c, disc(vec2(e - 1.5, mod(p.y, 8.) - 4.), .65)); o *= 1. - .4 * smoothstep(1.2, 0., e) * step(0., e); vec2 l = p - vec2(10.5, 15.); o = mix(o, c, max(line(length(l * vec2(1., .8)) - 3.2, .75) * step(l.x, 1.4), 0.)); o = mix(o, d * weave * (1. - .35 * smoothstep(-2.4, 0., e)), smoothstep(soft, -soft, e)); vec3 leg = vec3(.27, .37, .52) * (.75 + .5 * cloud(p * .5)); return thing(p, mix(o, leg, low), .03);
  }
  if (k == 21) { // camouflage
    float m = cloud(p * vec2(.11, .15)), n = cloud(p * vec2(.13, .17) + 20.); o = m > .56 ? b : n > .57 ? c : cloud(p * .16 + 50.) > .63 ? d : a; return thing(p, o * weave, 0.);
  }
  if (k == 22) { // leopard
    vec2 g = vec2(4.2), id = floor(q / g); o = a * (.9 + .2 * cloud(p * .3)); for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++) { vec2 m = id + vec2(xx, y); vec2 s = q - (m + .5 + (vec2(rnd(m), rnd(m + 8.)) - .5) * .6) * g; float r = length(s * vec2(1., .85 + .3 * rnd(m + 1.))) + .7 * (noise(s * 1.3 + m * 7.) - .5); o = mix(o, b, smoothstep(1.7, 1.4, r)); o = mix(o, c, line(r - 1.45, .38) * step(.25, fract(atan(s.y, s.x) * .48 + rnd(m + 4.)))); } return thing(p, o, .05);
  }
  if (k == 23) { // the night sky
    float n = cloud(p * .1 + vec2(0., time * .02)), m = cloud(p * .17 + 30.); o = mix(a, b, smoothstep(.38, .68, n)); o = mix(o, c, smoothstep(.5, .78, m) * .8); vec2 id = floor(p * .9); o += d * step(.93, rnd(id)) * disc((fract(p * .9) - .5) / .9, .16 + .22 * rnd(id + 2.)) * (.6 + .4 * sin(time * 3. + rnd(id) * 40.)); return thing(p, mix(o, vec3(.07, .07, .1), low), 0.);
  }
  // 24: one colour with a soft collar, such as a silk shirt. b: buttons, d: below the waist
  o = a * weave; float e = side - opening(p.y, 9., 4.); o *= 1. - .35 * line(p.y - 6. + e * .4, .3) * step(0., e) * step(e, 8.); o *= 1. - .3 * line(x, .1) * step(9., p.y) * (1. - low); o = mix(o, b, disc(vec2(x, mod(p.y, 8.) - 4.), .5) * step(9., p.y) * (1. - low)); return thing(p, mix(o, d * weave, low), .3 * (1. - low));
}
void main() {
  vec3 me = texture(frame, uv).rgb; o = vec4(me, 0.); vec4 mine = texture(cut, uv); if (mine.a < .01) return;
  // Whose clothes are these? The nearest neck's, where people beside each other count as further apart than people's own knees.
  int who = -1; float near = 1e9; vec2 at = vec2(0.);
  for (int i = 0; i < count; i++) { vec4 b = body[i]; vec2 d = (uv * size - b.xy) / b.z; float s = sin(b.w), k = cos(b.w); d = vec2(k * d.x + s * d.y, -s * d.x + k * d.y); float r = length(vec2(d.x, d.y > 0. ? d.y * .22 : d.y * 1.6)); if (r < near) { near = r; who = i; at = d; } }
  if (who < 0 || near > 62.) return;
  vec4 b = body[who], m = more[who]; mine.a *= max(max(smoothstep(-9., -5., at.y), smoothstep(9., 13., abs(at.x))), smoothstep(5.5, 8., abs(at.x)) * smoothstep(-13., -10., at.y)); // never on a face or hair
  soft = clamp(.75 / b.z, .03, 1.2);
  // Folds and light come from the clothes that were filmed: how bright each spot is beside what is around it.
  vec3 own = mine.rgb / mine.a; vec4 close = textureLod(cut, uv, log2(max(1., b.z * 7.))), all = textureLod(cut, uv, log2(max(1., b.z * 38.)));
  float y = lum(own), n = lum(close.rgb) / max(.01, close.a), w = lum(all.rgb) / max(.01, all.a), fold = exp(.28 * tanh(2.6 * log((y + .06) / (n + .06)))), light = exp(.14 * tanh(1.9 * log((n + .06) / (w + .06)))); // folds are mild: anything stronger is a print on the old clothes
  at.x -= m.y * 9. * smoothstep(0., 12., at.y + 4.); vec4 c = cloth(int(m.x + .5), at, m.z, fold, colours[who * 4].rgb, colours[who * 4 + 1].rgb, colours[who * 4 + 2].a > .5 ? colours[who * 4 + 2].rgb : vec3(-1.), colours[who * 4 + 3].rgb);
  float bend = 1. - .3 * smoothstep(12., 27., abs(at.x)), level = colours[who * 4].a; vec3 now = max(vec3(0.), c.rgb) * fold * light * level * bend; now += c.a * (.1 + c.rgb * .9) * smoothstep(1.02, 1.5, fold * light) * .8;
  o.rgb = mix(me, clamp(now, 0., 1.), mine.a * m.w);
}`;

export class Tailor {
  constructor(stage) { this.stage = stage; this.pCut = stage.program(CUT); this.pSew = stage.program(SEW); }
  surface(w, h) {
    if (this.w === w && this.h === h) return; const { g } = this.stage; this.w = w; this.h = h;
    for (const t of [this.cut, this.out]) if (t) { g.deleteTexture(t.tex); g.deleteFramebuffer(t.fb); } this.cut = this.stage.target(w, h, true); this.out = this.stage.target(w, h, true);
  }
  // `bodies`: [{ x, y, cm, lean, turn, waist, show, level, cloth: { id, colour }, tie }], in pixels of the picture. Returns the picture
  // with their new clothes, or null if nobody gets any.
  draw(frame, mask, w, h, bodies, time = 0) {
    const all = bodies.filter((b) => CLOTHS[b.cloth?.id] && b.show > 0.01 && b.cm > 0.5).slice(0, 6); if (!all.length) return null;
    const { stage } = this, { g } = stage; this.surface(w, h); stage.run(this.pCut, this.cut, { frame, mask, size: [w, h] }); g.bindTexture(g.TEXTURE_2D, this.cut.tex); g.generateMipmap(g.TEXTURE_2D);
    const colours = all.flatMap((b) => { const c = CLOTHS[b.cloth.id], own = b.cloth.colour ? rgb(b.cloth.colour) : c.colours[0]; return [...own, b.level ?? 0.95, ...c.colours[1], 1, ...(c.colours[2] && b.tie !== false ? [...c.colours[2], 1] : [0, 0, 0, 0]), ...(c.colours[3] || c.colours[1]), 1]; });
    stage.run(this.pSew, this.out, { frame, cut: this.cut.tex, size: [w, h], time: time % 600, count: all.length, body: all.flatMap((b) => [b.x, b.y, b.cm, b.lean || 0]), more: all.flatMap((b) => [CLOTHS[b.cloth.id].kind, b.turn || 0, b.waist || 43, b.show]), colours });
    g.bindTexture(g.TEXTURE_2D, this.out.tex); g.generateMipmap(g.TEXTURE_2D); return this.out.tex;
  }
}
