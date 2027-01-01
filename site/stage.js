// Draws every picture of the video on the graphics chip: the place, the people in it, the film look, the effects
// and the title. The preview, the finished video and the live camera all use it, so they always match.
import { gradeOf } from './lib/looks.js';
import { DEFAULTS, rgb } from './lib/settings.js';

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0., 1.); }`;

// Softens flicker by mixing in a little of the mask before. Red is how sure it is of a person, green of clothes.
const MASK = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D now, before; uniform float keep;
void main() { vec4 n = texture(now, vec2(uv.x, 1. - uv.y)); o = vec4(mix(vec2(n.a, n.g), texture(before, uv).rg, keep), 0., 1.); }`;

// Positions are measured from the top left, in parts of the picture.
const PLACE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D frame, mask, place0, place1, title, plate; uniform float bare, glued; uniform vec4 box, world; uniform vec3 cam, glowColour, shot; uniform vec2 size, frameSize, tone;
uniform vec4 heroAt; uniform int heroKind; uniform float hero, time; uniform float cut, pulse, swap, light, shadow, softness, roomLight, glow, line, sticker, copies, behind, firm, worn, feet, shine; uniform bool cover;
vec2 inBox(vec2 q) { return (q - box.xy) / box.zw; }
float inside(vec2 q) { vec2 e = step(vec2(0.), q) * step(q, vec2(1.)); return e.x * e.y; }
vec3 pic(vec2 q, float lod) { return textureLod(frame, q, lod).rgb; }
// A hat is part of the person: how much of each dot it covers is in the see-through channel of the dressed picture.
float hat(vec2 q, float lod) { return worn > 0. ? textureLod(frame, q, lod).a * inside(q) : 0.; }
float body(vec2 q, float lod) { return textureLod(mask, vec2(q.x, 1. - q.y), lod > 0. ? lod + 1. : 0.).r * inside(q); }
float soft(vec2 q, float lod) { return max(body(q, lod), hat(q, lod > 0. ? lod + 2. : 0.)); }
vec2 worldAt(vec2 q) { float asp = size.x / size.y, s = sin(world.w), c = cos(world.w); vec2 p = mat2(c, -s, s, c) * ((q - .5) * vec2(asp, 1.) / world.z); if (world == vec4(0., 0., 1., 0.)) return q; p = p / vec2(asp, 1.) + .5 + world.xy; return 1. - abs(1. - mod(p, 2.)); } // past its edge the place goes on mirrored
vec3 room(vec2 q, float lod) { q = worldAt(q); return mix(textureLod(place0, q, lod).rgb, textureLod(place1, q, lod).rgb, swap); }
float around(vec2 q, float r, float lod) { float s = 0.; vec2 k = r / vec2(256.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s += soft(q + vec2(cos(a), sin(a)) * k * vec2(1., box.z * size.x / (box.w * size.y)), lod); } return s / 8.; }
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
// Broken plates: how far to the nearest crack, and a number for each plate.
vec2 plates(vec2 p) { vec2 id = floor(p); float a = 9., b = 9., n = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = id + vec2(x, y); float d = length(c + .15 + .7 * vec2(rnd(c), rnd(c + 7.7)) - p); if (d < a) { b = a; a = d; n = rnd(c + 3.3); } else if (d < b) b = d; } return vec2(b - a, n); }
// Turns whoever is there into something else. The pattern is fixed to the head, so it moves and grows with the body.
vec3 changed(vec3 me, vec3 bg, vec2 q, vec2 f, float m) {
  float s = sin(-heroAt.w), k = cos(-heroAt.w); vec2 p = mat2(k, s, -s, k) * ((q - heroAt.xy) * vec2(size.x / size.y, 1.)) / max(.16, heroAt.z); float y = dot(me, vec3(.299, .587, .114)), front = hero * 1.75 - length(p - vec2(0., 1.1)) / 9.5 - noise(p * 2.6) * .16; if (hero < .995 && front <= 0.) return me;
  float full = hero >= .995 ? 1. : smoothstep(0., .05, front), hot = (1. - smoothstep(.0, .11, front)) * step(hero, .995); vec3 c;
  vec2 tx = 2. / max(frameSize, vec2(64.));
  float gx = dot(pic(clamp(f + vec2(tx.x, 0.), 0., 1.), 1.) - pic(clamp(f - vec2(tx.x, 0.), 0., 1.), 1.), vec3(.299, .587, .114));
  float gy = dot(pic(clamp(f + vec2(0., tx.y), 0., 1.), 1.) - pic(clamp(f - vec2(0., tx.y), 0., 1.), 1.), vec3(.299, .587, .114));
  vec3 N = normalize(vec3(-gx * 10., -gy * 10., 1.)); float fres = pow(1. - smoothstep(.42, .98, m), 1.6);
  if (heroKind == 1) { // volcanic basalt stone with glowing magma fissures
    vec2 big = plates(p * 2.1 + .35 * vec2(noise(p * 3.), noise(p * 3. + 9.))), few = plates(p * 6.3);
    float fbm = noise(p * 14.) * .6 + noise(p * 32.) * .4, h = min(big.x * 1.6, .5) + min(few.x, .2) * .45 + fbm * .1;
    vec3 rockN = normalize(vec3(-dFdx(h) * size.y * heroAt.z * .09, -dFdy(h) * size.y * heroAt.z * .09, 1.));
    float diff = clamp(dot(rockN, normalize(vec3(-.35, -.5, .8))), .25, 1.35), spec = pow(max(0., dot(rockN, normalize(vec3(.2, -.4, .9)))), 14.) * .22;
    float t = smoothstep(.04, .82, y); c = mix(vec3(.16, .14, .13), vec3(.62, .56, .5), t) * (.7 + .42 * big.y) * (.76 + .48 * fbm) * diff + vec3(.75, .68, .62) * spec;
    float gapB = smoothstep(.0, .09, big.x), gapS = smoothstep(.0, .05, few.x), heat = .78 + 1.15 * pulse + .35 * sin(time * 2.4 + big.y * 9.);
    c *= mix(.28, 1., gapB) * mix(.7, 1., gapS);
    c += vec3(.95, .24, .03) * (1. - smoothstep(.0, .085, big.x)) * heat + vec3(1., .62, .12) * (1. - smoothstep(.0, .042, big.x)) * heat + vec3(1., .92, .65) * (1. - smoothstep(.0, .018, big.x)) * .95;
    c += vec3(1., .38, .08) * fres * .35;
  } else if (heroKind == 2) { // translucent glacial crystal with subsurface scatter & Fresnel rim
    vec2 big = plates(p * 1.7 + noise(p * 2.) * .45), fine = plates(p * 5.2);
    float t = smoothstep(.02, .78, y + (big.y - .5) * .22);
    vec3 deep = mix(vec3(.03, .16, .38), vec3(.14, .52, .78), t), sss = vec3(.22, .78, .96) * smoothstep(.18, .72, y) * .32;
    float spec = pow(max(0., dot(N, normalize(vec3(-.3, -.5, .82)))), 22.) * .85;
    c = mix(deep, vec3(.72, .93, 1.), smoothstep(.35, .92, t)) + sss + vec3(1.) * spec;
    c += (1. - smoothstep(.0, .032, big.x)) * vec3(.8, .96, 1.) * .75 + (1. - smoothstep(.0, .022, fine.x)) * vec3(.55, .85, 1.) * .25;
    c += step(.986, rnd(floor(p * 48.) + floor(time * 3.))) * .9 + vec3(.65, .92, 1.) * fres * .85 + vec3(.4, .8, 1.) * pulse * .14;
  } else if (heroKind == 3) { // physically-inspired metallic gold reflecting the live room
    vec2 rq = clamp(q + N.xy * .04, 0., 1.); vec3 env = cut > 0. ? room(rq, 5.) : pic(rq, 5.); float envL = dot(env, vec3(.299, .587, .114));
    float spec = pow(max(0., dot(N, normalize(vec3(-.25, -.45, .85)))), 18.), t = clamp(sqrt(y) * .92 + .06 + .09 * sin(p.y * 5. + y * 14. + time * .7), 0., 1.);
    vec3 gold = mix(vec3(.13, .055, .01), vec3(.86, .52, .1), smoothstep(.05, .5, t)); gold = mix(gold, vec3(1., .9, .55), smoothstep(.5, .82, t)); gold = mix(gold, vec3(1., .99, .93), smoothstep(.84, 1., t));
    c = mix(gold, gold * (.7 + env * 1.1), .3) + vec3(1., .94, .72) * (spec * .12 + fres * (.35 + .35 * envL)) + vec3(1., .8, .4) * pulse * .12 * t;
  } else if (heroKind == 4) { // volumetric chromatic hologram
    float scan = .74 + .26 * sin(q.y * size.y * 1.15 / max(1., size.y / 540.)), roll = smoothstep(.06, .0, abs(fract(q.y * .85 - time * .25) - .5));
    float jitter = step(.96, rnd(vec2(floor(q.y * 28.), floor(time * 14.)))) * .006;
    float yR = dot(pic(clamp(f + vec2(jitter + .002, 0.), 0., 1.), 0.), vec3(.299, .587, .114));
    float yB = dot(pic(clamp(f - vec2(jitter + .002, 0.), 0., 1.), 0.), vec3(.299, .587, .114));
    vec3 holo = vec3(glowColour.r * (.16 + 1.35 * smoothstep(.0, .8, yR)), glowColour.g * (.16 + 1.35 * smoothstep(.0, .8, y)), glowColour.b * (.16 + 1.35 * smoothstep(.0, .8, yB)));
    c = holo * scan + glowColour * roll * .55 + vec3(1.) * smoothstep(.62, 1., y) * .38;
    c = mix(bg, c, .84 - .1 * sin(time * 23.) * sin(time * 7.)) + glowColour * fres * 1.05;
  } else if (heroKind == 6) { // our own comic suit in teal and yellow: a fine weave, panel seams, halftone shadows & ink rim
    vec2 g = p * vec2(18., 21.); vec2 h1 = fract(g) - .5, h2 = fract(g + .5) - .5;
    float hexD = min(length(h1), length(h2)), weave = .88 + .18 * smoothstep(.34, .46, hexD);
    float seam = smoothstep(.045, .012, abs(abs(p.x) - (.38 + max(0., p.y - .3) * .22))) + smoothstep(.05, .012, abs(p.y - .55 - abs(p.x) * .28));
    bool accent = abs(p.x) > .42 + max(0., p.y - .3) * .22 || p.y < .52 + abs(p.x) * .28;
    vec3 base = accent ? vec3(1., .74, .16) : vec3(.04, .42, .4);
    float shade = smoothstep(.08, .85, y), toon = (floor(shade * 3.5 + .25) + .35) / 3.85;
    mat2 rot = mat2(.8, .6, -.6, .8); float dotH = length(fract(rot * q * size / 7.) - .5), rDot = sqrt(clamp(.7 - shade * 1.1, 0., .6)) * .55;
    c = base * (.45 + .85 * toon) * weave;
    c = mix(c, c * .52, smoothstep(rDot + .08, rDot - .08, dotH) * step(.02, rDot) * .7);
    c = mix(c, vec3(.06, .06, .1), clamp(seam, 0., 1.) * .85);
    c += vec3(1., .96, .9) * pow(max(0., dot(N, normalize(vec3(-.3, -.4, .85)))), 12.) * .45;
    c = mix(c, glowColour * 1.15, fres * (.65 + .35 * pulse));
  } else { // deep-space nebula with parallax stars & aurora rim
    vec2 a = q * vec2(size.x / size.y, 1.), w = vec2(noise(a * 2.5 + time * .04), noise(a * 2.5 - time * .03 + 4.1));
    float n = noise(a * 3.2 + w * 1.2 + time * .05) * .6 + noise(a * 7.5 - w * .8 - time * .06) * .4, t = smoothstep(.1, .82, y);
    c = mix(vec3(.02, .02, .08), vec3(.46, .1, .64), smoothstep(.32, .74, n)) + vec3(.05, .42, .68) * smoothstep(.48, .86, noise(a * 4.2 + w + 5.));
    for (int i = 0; i < 2; i++) { vec2 g = a * (26. + 26. * float(i)), id = floor(g), fv = fract(g) - .5; float r = rnd(id + float(i) * 9.); float tw = .55 + .45 * sin(time * (1.2 + 3.2 * r) + r * 40.); float star = smoothstep(.26, .0, length(fv)) + smoothstep(.04, .0, abs(fv.x)) * smoothstep(.28, .0, abs(fv.y)) * .45 + smoothstep(.04, .0, abs(fv.y)) * smoothstep(.28, .0, abs(fv.x)) * .45; c += step(.86, r) * star * tw; }
    c += vec3(.52, .58, 1.) * t * t * .55 + vec3(.62, .48, 1.) * fres * .8;
  }
  return mix(me, c, full) + vec3(1., .55, .15) * hot * (heroKind == 1 || heroKind == 3 ? 1.2 : 0.) + vec3(.5, .8, 1.) * hot * (heroKind == 1 || heroKind == 3 ? 0. : 1.);
}
// The mask is small, so near an edge it follows the colours of the sharp picture.
float person(vec2 q) {
  float m = body(q, 0.), near = bare > 0. ? body(q, 3.) : m;
  if (m < 0.03 || min(m, near) > 0.97) return m;
  vec3 me = pic(q, 0.), one = vec3(0.); vec2 px = 3.2 / vec2(256.); float sum = 0., all = 0., n = .001;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 d = vec2(x, y); vec3 a = pic(q + d * px, 1.), c = a - me; float b = body(q + d * px, 0.);
    float w = exp(-dot(c, c) * 75. - dot(d, d) * 0.25); sum += w * b; all += w; b = max(0., b - .6); one += a * b; n += b;
  }
  m = sum / all; if (bare <= 0.) return m;
  // It is known what the empty room looks like there, so every doubtful dot is compared with that and with the person.
  // Colour counts more than brightness, so skin in front of a pale wall stays. Where the two look alike, nothing is taken away.
  vec4 r = vec4(0.); for (float lod = 3.2; lod < 8. && r.a < .03; lod += 1.4) r = textureLod(plate, vec2(q.x, 1. - q.y), lod);
  vec3 empty = r.rgb / max(r.a, 1e-4), far = one / n - empty, d = me - empty; float apart = dot(far, far), known = smoothstep(.01, .04, r.a), alike = known * smoothstep(.035, .12, apart), like = clamp(dot(d, far) / max(.001, apart), 0., 1.), grey = dot(d, vec3(.3333)), other = length(vec2(grey * .8, length(d - grey) * 2.2));
  m *= 1. - alike * (1. - smoothstep(.09, .17, other)) * (1. - smoothstep(.12, .5, like));
  // A mix of the two is the soft edge of hair and fingers.
  m = mix(m, min(m, smoothstep(.08, .7, like)), alike * (1. - smoothstep(.05, .1, length(d - far * like))) * (1. - smoothstep(.9, .99, near)));
  // Nothing like the room, so a sleeve close to the camera isn't lost.
  return max(m, smoothstep(.08, .28, body(q, 0.)) * smoothstep(.28, .48, other) * known);
}
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y), f = inBox(q); vec3 c; float who = 0.;
  if (cut > 0.) {
    // When the camera comes closer, the place grows less than the people in front of it.
    vec2 b = glued > 0. ? clamp(f, 0., 1.) : (q / shot.z + shot.xy - .5) / cam.z + .5 + cam.xy; vec3 bg;
    bg = room(b, 0.);
    bg *= roomLight * (1. + pulse * .13);
    if (behind > 0.) { vec4 t = texture(title, (q / shot.z + shot.xy - .5) + .5); bg = bg * (1. - t.a * behind) + t.rgb * behind; }
    float e = .06 + softness * .2, m = soft(f, 5.) < .004 ? 0. : max(smoothstep(firm - e, firm + e, person(f)), hat(f, 0.));
    // Copies stand further back, smaller and a little darker.
    for (int k = int(copies) * 2; k >= 1; k--) {
      float n = ceil(float(k) / 2.), s = mod(float(k), 2.) * 2. - 1., z = 1. - .13 * n; vec2 foot = vec2(box.x + box.z * .5, min(1.02, box.y + box.w));
      vec2 g = inBox((q - foot - vec2(s * n * .235, -.028 * n)) / z + foot); float a = smoothstep(.4, .62, soft(g, 0.)); vec3 them = pic(clamp(g, 0., 1.), 0.) * (1. - .17 * n);
      bg *= 1. - .3 * shadow * soft(g - vec2(0., .02), 4.); bg = mix(bg, them * mix(vec3(1.), normalize(room(vec2(q.x, .4), 6.) + .08) * 1.73, .35 * light), a);
    }
    // Someone seen down to their feet stands on the floor: it mirrors them a little, and their shadow lies on it.
    if (feet > 0.) {
      float under = f.y - feet; vec2 up = vec2(f.x, feet - under * 1.15);
      if (under > -.02 && under < .5) { float fade = smoothstep(.42, .0, under) * smoothstep(-.012, .004, under), a = soft(up, 2.5) * fade * shine; bg = mix(bg, bg * .55 + pic(clamp(up, 0., 1.), 2.5) * .5, a); }
      float lay = soft(vec2(f.x - under * .7, feet - .012 - abs(under) * 3.4), 4.) * smoothstep(.2, .0, abs(under)); bg *= 1. - .8 * shadow * lay;
      bg *= 1. - .3 * shadow * soft(f - vec2(.01, .015), 4.) * (1. - m);
    } else bg *= 1. - .5 * shadow * soft(f - vec2(.012, .03), 4.) * (1. - m);
    // Only worked out where they show: these are by far the slowest lines on a phone.
    float wide = glow + line > 0. ? around(f, 13., 3.) : 0.;
    if (glow > 0.) { float near = around(f, 5., 2.); bg += glowColour * (1.15 * near + .75 * wide) * glow * (.75 + .6 * pulse); }
    if (line > 0.) { float ring = smoothstep(.02, .22, around(f, 3.4, 0.)) * (1. - m); bg = mix(bg, mix(glowColour, vec3(1.), .55), ring); bg += glowColour * wide * .8 * (.7 + .5 * pulse); }
    if (sticker > 0.) bg = mix(bg, glowColour, smoothstep(.05, .2, around(f, 4.5, .5)));
    c = bg; who = m;
    if (m > .003) {
    vec3 me = pic(clamp(f, 0., 1.), 0.);
    // Along the edge a little of the old background is mixed into the picture, so the colour is taken from further in.
    if (m > .01 && m < .985 && hat(f, 0.) < .5) {
      vec2 d = 2.5 / vec2(512.), way = vec2(body(f + vec2(d.x * 2., 0.), 1.) - body(f - vec2(d.x * 2., 0.), 1.), body(f + vec2(0., d.y * 2.), 1.) - body(f - vec2(0., d.y * 2.), 1.)); float l = length(way);
      if (l > .02) me = mix(me, pic(clamp(f + way / l * d * 2.6, 0., 1.), 1.), .85 * (1. - smoothstep(.55, .985, m)));
    }
    if (hat(f, 0.) < .5) me = clamp((me - tone.x) * tone.y, 0., 1.);
    if (hero > 0.) me = changed(me, bg, q, f, m);
    if (light > 0.001) {
      // The room lights the people from 4 directions: ambient tint, side rim lamps, and floor bounce light.
      vec3 all = room(vec2(q.x, .38), 7.), floorB = room(vec2(q.x, .88), 6.), left = room(vec2(max(0., q.x - .35), .35), 5.), right = room(vec2(min(1., q.x + .35), .35), 5.);
      float top = max(max(all.r, all.g), max(all.b, .1)), sum = dot(all, vec3(.299, .587, .114)); vec3 tint = all / top;
      me *= mix(vec3(1.), mix(vec3(1.), tint, .34) * clamp(1.03 + sum * .3, 1., 1.12), light); me = clamp(me, 0., 1.); me = mix(me, me * me * (3. - 2. * me), .28 * light);
      vec2 px = 3. / vec2(256.); float turn = soft(f + vec2(px.x, 0.), 1.5) - soft(f - vec2(px.x, 0.), 1.5), up = soft(f - vec2(0., px.y), 1.5) - soft(f + vec2(0., px.y), 1.5), edge = m * (1. - smoothstep(.45, .95, soft(f, 2.2)));
      float night = 1. - .82 * smoothstep(.12, .45, sum); // in a dark room the lamps draw an edge on people; in daylight they don't
      me += ((left * max(turn, 0.) + right * max(-turn, 0.)) * 1.75 * m + floorB * max(up, 0.) * .75 * m + all * edge * .36) * night * light;
      me = mix(me, room(b, 4.) * roomLight, edge * .24 * light);
    }
    c = mix(bg, me, m); }
  } else {
    float s = inside(f);
    if (cover && s < .5) {
      vec2 k = size / frameSize; float z = max(k.x, k.y); vec2 b = (q - .5) * k / z + .5; vec3 a = vec3(0.);
      for (int i = 0; i < 12; i++) { float t = float(i) * 2.4; a += pic(b + vec2(cos(t), sin(t)) * .012 * sqrt(float(i)), 4.); }
      c = a / 12. * .72;
    } else {
      c = pic(f, 0.);
      if (hero > 0.) {
        float e = .06 + softness * .2, m = soft(f, 5.) < .004 ? 0. : max(smoothstep(firm - e, firm + e, person(f)), hat(f, 0.));
        if (m > .003) { c = mix(c, changed(c, c, q, f, m), m); who = m; }
      }
    }
  }
  o = vec4(c, who);
}`;

// Blurs a place like a lens focused on the people, not the wall. Done once for each place, not for every picture.
const LENS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D place; uniform vec2 size; uniform float blur;
void main() {
  vec2 r = vec2(size.y / size.x, 1.) * blur * .05; float lod = max(0., log2(blur * .05 * size.y * .3)), n = 1.5; vec3 c = textureLod(place, uv, lod).rgb * n;
  for (int i = 1; i < 48; i++) { float t = float(i) * 2.39996, d = sqrt(float(i) / 48.); vec3 s = textureLod(place, uv + vec2(cos(t), sin(t)) * d * r, lod).rgb; float w = 1. + 2. * max(s.r, max(s.g, s.b)); c += s * w; n += w; }
  o = vec4(c / n, 1.);
}`;

const FILM = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D scene, title, border, words; uniform vec2 size, slide; uniform float time, on, white, titleOn, titlePop, wordsOn, wordsPop, borderOn, zoom, turn, smear, split, flip, extraPower, extraBeat; uniform int extra, drawn;
uniform float sat, contrast, lift, top, blur, grain, edge, lines, shift, flicker, mono, bright, sharp; uniform vec3 dark, mid, light;
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float cloud(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
// Zooms, slides and turns, folding back at the edges so no gap ever shows.
vec2 warp(vec2 q, float z) { float asp = size.x / size.y; q -= .5; q.x = mix(q.x, -q.x, flip) * asp; float s = sin(turn), k = cos(turn); q = mat2(k, s, -s, k) * q / z; q.x /= asp; q += .5 + slide; return 1. - abs(1. - mod(q, 2.)); }
vec4 tap(vec2 q) { float s = (shift * .001 + split * .014) * on; vec4 c = texture(scene, q); if (s > 0.) { c.r = texture(scene, q + vec2(s, 0.)).r; c.b = texture(scene, q - vec2(s, 0.)).b; } return c; }
vec4 at(vec2 q) {
  if (smear <= .01) return tap(warp(q, zoom));
  vec4 c = vec4(0.); for (int i = 0; i < 10; i++) { float k = float(i) / 9. - .5; c += tap(warp(q + slide * k * smear * .5, zoom * (1. + k * smear * .28))); } return c / 10.;
}
vec3 party(float h) { return .55 + .45 * cos(6.283 * (h + vec3(0., .33, .67))); }
// Things in the air. Each layer is a grid of cells, with one thing in each, moved by the clock.
vec4 air(vec2 q, float who) {
  vec2 p = vec2(q.x * size.x / size.y, q.y); vec3 c = vec3(0.); float a = 0., n = extraPower;
  if (extra == 1) for (int i = 0; i < 4; i++) { // confetti
    float L = float(i), g = 7. + L * 3.5; vec2 u = p * g; u.y += time * (2.4 + L * .7); u.x += sin(time * .8 + L * 2.) * .5; vec2 id = floor(u); float h = rnd(id + L * 17.); if (h > n * .6) continue;
    vec2 f = fract(u) - .5 - (vec2(rnd(id + 3.1), rnd(id + 5.7)) - .5) * .5; float t = time * (2. + 4. * h) + h * 40., s = sin(t), k = cos(t); f = mat2(k, s, -s, k) * f; f.y /= max(.18, abs(sin(t * 1.7)));
    float w = step(abs(f.x), .15) * step(abs(f.y), .1) * (i > 1 ? 1. - who : 1.); c = mix(c, party(rnd(id + 9.)) * (.6 + .5 * abs(sin(t))), w); a = max(a, w);
  } else if (extra == 2) for (int i = 0; i < 3; i++) { // optical lens bokeh with bright aperture rim
    float L = float(i), g = 2.5 + L * 1.6; vec2 u = p * g + vec2(sin(time * .14 + L) * .85, -time * (.11 + .05 * L)); vec2 id = floor(u); float h = rnd(id + L * 11.); if (h > n) continue;
    vec2 f = fract(u) - .5 - (vec2(rnd(id + 1.7), rnd(id + 4.2)) - .5) * .42; float r = .17 + .13 * rnd(id + 8.), d = length(f);
    float disc = smoothstep(r, r - .04, d), rim = smoothstep(r - .07, r - .015, d) * disc;
    float w = (disc * .48 + rim * .65) * (.55 + .45 * sin(time * (.65 + h) + h * 30.)) * (i > 0 ? 1. - who : .65);
    c += party(h * 3. + .1) * w * .58;
  } else if (extra == 3) { float s = cloud(vec2(p.x * 2.2 - time * .16, p.y * 3. - time * .07)) * cloud(vec2(p.x * 3. + time * .11, p.y * 2.4)); s = smoothstep(.12, .5, s) * (.35 + .8 * smoothstep(.75, .0, q.y)) * n * 1.25 * (1. - .55 * who); return vec4(texture(scene, vec2(.5, .6)).rgb * .4 + textureLod(scene, uv, 0.).rgb * .3 + .22, min(.85, s)); }
  else if (extra == 4) for (int i = 0; i < 3; i++) { // sparkles
    float L = float(i), g = 6. + L * 4.; vec2 u = p * g; vec2 id = floor(u); float h = rnd(id + L * 13. + floor(time * .7 + rnd(id) * 5.) * 3.); if (h > n * .5) continue;
    vec2 f = abs(fract(u) - .5 - (vec2(rnd(id + 2.), rnd(id + 6.)) - .5) * .6); float t = fract(time * .7 + rnd(id) * 5.), k = sin(t * 3.1416), w = k * (.012 / (f.x * f.y * 40. + .012)) * smoothstep(.36 * k, 0., length(f)); c += vec3(1., .95, .82) * w;
  } else if (extra == 5) { // multi-band anamorphic film light leaks
    float d = length((q - vec2(1.04 + .1 * sin(time * .5), .3 + .38 * sin(time * .23))) * vec2(1.3, .78));
    float e = length((q - vec2(-.07 + .12 * sin(time * .37), .74 + .2 * cos(time * .31))) * vec2(1.35, .88));
    float streak = exp(-abs(q.y - (.32 + .18 * sin(time * .41))) * 14.) * smoothstep(.9, .0, abs(q.x - .55));
    c = (vec3(1., .46, .12) * smoothstep(.78, .0, d) * (.72 + .28 * sin(time * 1.3)) + vec3(1., .16, .38) * smoothstep(.64, .0, e) * (.62 + .38 * sin(time * .9 + 2.)) + vec3(.35, .75, 1.) * streak * .28) * n * 1.3;
  }
  else if (extra == 7) for (int i = 0; i < 3; i++) { float L = float(i), g = 26. + L * 16.; vec2 u = vec2(p.x + p.y * .12, p.y) * vec2(g, 2.2 + L); u.y += time * (5.5 + L * 1.6) + rnd(vec2(floor(u.x), L)) * 9.; vec2 id = floor(u), f = fract(u); float w = step(rnd(id + L), n * .6) * smoothstep(.16, .0, abs(f.x - .5)) * smoothstep(0., .5, f.y) * smoothstep(1., .85, f.y); c += vec3(.72, .8, .95) * w * .34 * (i > 0 ? 1. - who : 1.); }
  else if (extra == 8) for (int i = 0; i < 5; i++) { float L = float(i), g = 5. + L * 3.4; vec2 u = p * g; u.y += time * (1. + .22 * L); u.x += sin(time * .6 + L * 1.7 + u.y * .4) * .5; vec2 id = floor(u); if (rnd(id + L * 7.) > n * .9) continue; float d = length(fract(u) - .5 - (vec2(rnd(id + 1.), rnd(id + 2.)) - .5) * .6); c += vec3(.95, .97, 1.) * smoothstep(.13, .02, d) * .85 * (i > 1 ? 1. - who : 1.); }
  return a > 0. ? vec4(c, a) : vec4(c, -1.);
}
// Drawn like a printed comic: flat colours, dots in the shadows and ink along every edge. Drawn 2 adds other worlds breaking through on the beat.
vec3 comic(vec2 uv, vec3 c, float who, float unit) {
  vec2 px = unit / size, d = px * 1.5; float slip = 0.; bool other = false; float tick = floor(time * 9.);
  if (drawn == 2) { float row = floor(uv.y * 14.), r = rnd(vec2(row, tick)); if (r > .93 - .2 * extraBeat) { slip = (rnd(vec2(row, tick + 5.)) - .5) * .12; } vec2 cell = floor(uv * vec2(6., 4.)); other = rnd(cell + tick * 1.7) > .97 - .28 * extraBeat; c = at(uv + vec2(slip, 0.)).rgb; vec2 miss = px * (3. + 9. * extraBeat); c.r = mix(c.r, at(uv + vec2(slip + miss.x, 0.)).r, .85); c.b = mix(c.b, at(uv + vec2(slip - miss.x, miss.y)).b, .85); }
  float g[8]; vec2 at8[8] = vec2[8](vec2(-1., -1.), vec2(0., -1.), vec2(1., -1.), vec2(-1., 0.), vec2(1., 0.), vec2(-1., 1.), vec2(0., 1.), vec2(1., 1.)); float rim = 0.;
  for (int i = 0; i < 8; i++) { vec4 s = tap(warp(uv + vec2(slip, 0.) + at8[i] * d, zoom)); g[i] = dot(s.rgb, vec3(.299, .587, .114)); rim = max(rim, abs(tap(warp(uv + at8[i] * d * 2.4, zoom)).a - who)); }
  float ink = length(vec2(g[2] + 2. * g[4] + g[7] - g[0] - 2. * g[3] - g[5], g[5] + 2. * g[6] + g[7] - g[0] - 2. * g[1] - g[2]));
  float y = dot(c, vec3(.299, .587, .114)); c = clamp(mix(vec3(y), c, 1.7), 0., 1.); if (other) c = c.gbr; float top = max(c.r, max(c.g, c.b)) + .001, step1 = (floor(top * 4.2 + .35) + .25) / 4.4; c = c / top * clamp(step1, .12, 1.);
  mat2 lean = mat2(.8, .6, -.6, .8); vec2 dot1 = fract(lean * uv * size / (7.5 * unit)) - .5; float r = sqrt(clamp(.78 - y * 1.25, 0., .7)) * .62; c = mix(c, c * vec3(.42, .36, .62), smoothstep(r + .08, r - .08, length(dot1)) * step(.02, r) * .85);
  float shine = smoothstep(.74, .9, y); c = mix(c, vec3(1., .98, .9), shine * .55); c *= 1. - .92 * smoothstep(.34, .72, ink); if (drawn == 2) c = mix(c, party(time * .6 + uv.y) * 1.1, smoothstep(.25, .7, rim) * .9); else c *= 1. - .95 * smoothstep(.3, .75, rim);
  return clamp(c, 0., 1.);
}
void main() {
  float unit = min(size.x, size.y) / 720.; vec2 px = unit / size; vec4 first = at(uv); vec3 c = first.rgb; float who = first.a;
  if (drawn > 0) c = comic(uv, c, who, unit);
  if (on > 0.) {
    if (blur != 0. && smear <= .01 && drawn == 0) {
      vec3 b = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; b += tap(warp(uv + vec2(cos(a), sin(a)) * px * abs(blur) * 1.7, zoom)).rgb; }
      b /= 8.; c = blur > 0. ? mix(c, b, min(1., .62 * blur + .2) * (1. - sharp * who)) : c + (c - b) * -blur;
      // Subtle warm optical halation around bright highlights on colour film looks.
      if (blur > .25 && mono < .5) { float hi = smoothstep(.68, 1., dot(b, vec3(.299, .587, .114))); c += vec3(1., .36, .14) * hi * min(.14, blur * .14); }
    }
    if (extra > 0 && extra != 6) { vec4 e = air(uv, who); c = e.a >= 0. ? mix(c, e.rgb, e.a) : 1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(e.rgb, 0., 1.)); }
    float y = dot(c, vec3(.299, .587, .114));
    c = mix(vec3(y), c, sat * (1. - mono)); c = (c - .5) * contrast + .5 + bright * .7;
    y = clamp(dot(c, vec3(.299, .587, .114)), 0., 1.);
    // Skin keeps more of its own colour than the room does.
    float tint = 1. - .35 * who * (1. - mono);
    c += tint * (dark * (1. - smoothstep(0., .5, y)) + mid * (1. - abs(y * 2. - 1.)) + light * smoothstep(.5, 1., y));
    c = lift + c * (top - lift);
    vec2 cell = floor(uv * size / max(1., 1.6 * unit));
    c += (rnd(cell + floor(time * 24.) * 17.3) - .5) * grain * 1.25 * (.55 + .45 * (1. - y)) * (1. - .4 * who);
    if (lines > 0.) {
      float roll = fract(uv.y * .9 + time * .11), band = smoothstep(.0, .03, roll) * smoothstep(.09, .03, roll);
      c *= 1. - lines * step(.5, fract(uv.y * size.y / (4. * unit)));
      c += lines * band * (.2 + .24 * (rnd(vec2(floor(uv.x * 90.), floor(uv.y * size.y / 2.) + floor(time * 30.))) - .5));
    }
    if (extra == 6) { // scratches, hairs and dust, new ones twelve times a second
      float k = floor(time * 12.);
      for (int i = 0; i < 4; i++) { float L = float(i), x = rnd(vec2(floor(time * (.7 + L * .4)), L)) + (rnd(vec2(k, L)) - .5) * .006; if (rnd(vec2(k, L + 9.)) < extraPower * .85) c += (L < 2. ? .3 : -.24) * smoothstep(.0018, .0, abs(uv.x - x)) * (.4 + .6 * noise(vec2(uv.y * 9., k))); }
      vec2 d = uv * vec2(size.x / size.y, 1.) * 14.; float h = rnd(floor(d) + k * 3.); if (h < extraPower * .05) { float r = length(fract(d) - .5 + .25 * (noise(d * 6.) - .5)); c = mix(c, vec3(h < extraPower * .025 ? .05 : .95), smoothstep(.17, .1, r) * .85); }
      c *= 1. - extraPower * .1 * rnd(vec2(k, 1.));
    }
    vec2 e = uv - .5; c *= 1. - min(1., edge * smoothstep(.12, .62, dot(e, e) * 1.6));
    c *= 1. + flicker * (sin(time * 41.) * .6 + sin(time * 97.) * .4);
  }
  if (titleOn > 0.) { vec4 t = texture(title, (vec2(uv.x, 1. - uv.y) - .5) / titlePop + .5); c = c * (1. - t.a * titleOn) + t.rgb * titleOn; }
  if (borderOn > 0.) { vec4 t = texture(border, vec2(uv.x, 1. - uv.y)); c = c * (1. - t.a) + t.rgb; }
  c = mix(clamp(c, 0., 1.), vec3(1.), clamp(white, 0., 1.));
  if (wordsOn > 0.) { vec4 t = texture(words, (vec2(uv.x, 1. - uv.y) - .5) / wordsPop + .5); c = c * (1. - t.a * wordsOn) + t.rgb * wordsOn; }
  o = vec4(c, 1.);
}`;
const DRAWN = ['film', 'comic', 'worlds'];
const EXTRAS = ['none', 'confetti', 'bokeh', 'smoke', 'sparkle', 'leaks', 'scratches', 'rain', 'snow'];

// What the camera, the beat and the cuts do to the whole picture at one moment. `since`: seconds since the last cut, or null.
const MIX = ['cut', 'zoom', 'cut', 'cut', 'whip', 'cut', 'flash', 'cut'];
export function motion(f, { time, pulse, beat, since = null, cut = 0 }) {
  const p = (f.beatPower / 100) * pulse, m = { zoom: 1, turn: 0, slide: [0, 0], smear: 0, split: 0, flip: 0, white: 0, cam: [0, 0, 1.03] };
  if (f.beat === 'zoom') m.zoom += 0.13 * p;
  if (f.beat === 'shake') { m.zoom += 0.05 * p; m.slide = [Math.sin(time * 71) * 0.022 * p, Math.cos(time * 83) * 0.018 * p]; m.turn = Math.sin(time * 57) * 0.022 * p; }
  if (f.beat === 'split') m.split = 1.5 * p;
  if (f.beat === 'flash') m.white = 0.55 * p;
  if (f.beat === 'strobe') { m.flip = beat; m.zoom += 0.04 * p; }
  if (f.move === 'push') { const k = 0.5 - 0.5 * Math.cos(time * 0.35); m.cam = [0, -0.006 * k, 1.02 + 0.1 * k]; }
  if (f.move === 'drift') m.cam = [Math.sin(time * 0.55) * 0.032, 0, 1.08];
  if (f.move === 'sway') { m.cam = [Math.sin(time * 1.3) * 0.009 + Math.sin(time * 2.9) * 0.004, Math.sin(time * 1.7) * 0.007, 1.04]; m.turn += Math.sin(time * 1.1) * 0.008; m.zoom += 0.02; }
  if (since != null && since < 0.4) {
    // Mixed: mostly straight cuts, and every now and then a stronger one.
    const kind = f.cutStyle === 'mix' ? MIX[cut % MIX.length] : f.cutStyle, k = Math.exp(-13 * since);
    if (kind === 'zoom') { m.zoom += 0.24 * k; m.smear = 0.9 * k; }
    if (kind === 'whip') { m.slide = [m.slide[0] + (cut % 2 ? 0.5 : -0.5) * k, m.slide[1]]; m.smear = 1.5 * k; }
    if (kind === 'spin') { m.turn += 0.9 * k; m.zoom += 0.3 * k; m.smear = 0.5 * k; }
    if (kind === 'flash') m.white = Math.max(m.white, 0.7 * k);
    if (kind === 'glitch') { m.split = Math.max(m.split, 2.6 * k); m.slide = [m.slide[0] + 0.03 * k * Math.sin(since * 190), m.slide[1]]; }
  }
  return m;
}
// The two sets of lights fade into each other, which takes a tenth of a second.
const lightsAt = (beat, pulse, amount) => { const k = Math.min(1, -Math.log(Math.max(1e-6, pulse)) / 5 / 0.1), s = beat ? k : 1 - k; return 0.5 + (s - 0.5) * amount; };

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!g) throw new Error("This browser can't draw video effects. Try an up-to-date Chrome or Safari.");
    this.quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    [this.pMask, this.pPlace, this.pLens, this.pFilm] = [MASK, PLACE, LENS, FILM].map((f) => this.program(f));
    this.t = Object.fromEntries(['frame', 'rawMask', 'title', 'border', 'words', 'place0', 'place1'].map((n) => [n, this.texture()]));
    this.masks = [this.target(512, 512, true), this.target(512, 512, true)];
    this.keys = {};
  }
  // Phones take the graphics memory away, for example after switching apps. Whoever draws with this then has to make a new one.
  get lost() { return this.g.isContextLost(); }
  program(frag, vert = VERT) {
    const { g } = this, p = g.createProgram(), sh = [];
    for (const [type, src] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]]) {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(`Drawing failed to start: ${g.getShaderInfoLog(s)}`);
      g.attachShader(p, s); sh.push(s);
    }
    g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); sh.forEach((s) => g.deleteShader(s));
    const at = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = g.getActiveUniform(p, i); at[u.name] = [g.getUniformLocation(p, u.name), u.type]; }
    return { p, at };
  }
  texture(mips = false) {
    const { g } = this, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    return t;
  }
  target(w, h, mips = false) {
    const { g } = this, tex = this.texture(mips), fb = g.createFramebuffer();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    if (mips) { g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.generateMipmap(g.TEXTURE_2D); }
    return { tex, fb, w, h };
  }
  load(tex, source, mips) {
    const { g } = this; g.bindTexture(g.TEXTURE_2D, tex);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source);
    if (mips) { g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.generateMipmap(g.TEXTURE_2D); }
  }
  size(w, h) {
    if (this.canvas.width === w && this.canvas.height === h && this.scene) return;
    this.canvas.width = w; this.canvas.height = h;
    if (this.scene) { this.g.deleteTexture(this.scene.tex); this.g.deleteFramebuffer(this.scene.fb); }
    this.scene = this.target(w, h);
  }
  run({ p, at }, to, values) {
    const { g } = this; g.useProgram(p);
    g.bindFramebuffer(g.FRAMEBUFFER, to?.fb || null); g.viewport(0, 0, to?.w || this.canvas.width, to?.h || this.canvas.height);
    this.values({ at }, values);
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.drawArrays(g.TRIANGLES, 0, 3); g.activeTexture(g.TEXTURE0);
  }
  values({ at }, values) {
    const { g } = this; let unit = 0;
    for (const [k, v] of Object.entries(values)) {
      const [loc, type] = at[k] || at[`${k}[0]`] || [];
      if (!loc) continue;
      if (type === g.SAMPLER_2D) { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, v); g.uniform1i(loc, unit++); }
      else if (type === g.BOOL) g.uniform1i(loc, v ? 1 : 0);
      else if (type === g.INT) g.uniform1i(loc, v);
      else if (type === g.FLOAT_MAT3) g.uniformMatrix3fv(loc, false, v);
      else if (Array.isArray(v)) g[`uniform${{ [g.FLOAT_VEC2]: 2, [g.FLOAT_VEC3]: 3, [g.FLOAT_VEC4]: 4 }[type]}fv`](loc, v);
      else g.uniform1f(loc, v);
    }
  }
  picture(source) { this.load(this.t.frame, source, true); this.frame = [source.width, source.height]; this.dressed = null; }
  // Puts clothes of the time on the people in the picture: a list of { points, show, light, wear }, points in its own pixels.
  // `bodies`: who gets new cloth, and where (see tailor.js). That needs the outline of this same picture, so people() comes first.
  dress(people, hands, bodies = [], time = 0) {
    const size = this.frame, sewn = bodies.length && this.tailor ? this.tailor.draw(this.t.frame, this.masks[0].tex, ...size, bodies, time) : null;
    this.dressed = (people?.length && this.dresser ? this.dresser.draw(sewn || this.t.frame, ...size, people, hands) : null) || sewn;
  }
  // `follow` is false for the first picture of a shot, which has nothing to do with the one before.
  // `keep` is how much of the last outline stays, against flicker.
  people(mask, follow = true, keep = 0.22) {
    if (mask.person) this.dots(mask); else this.load(this.t.rawMask, mask); this.masks.reverse();
    this.run(this.pMask, this.masks[0], { now: this.t.rawMask, before: this.masks[1].tex, keep: follow ? keep : 0 });
    this.g.bindTexture(this.g.TEXTURE_2D, this.masks[0].tex); this.g.generateMipmap(this.g.TEXTURE_2D);
  }
  dots({ w, h, person, worn }) {
    const { g } = this, all = (this.both?.length === w * h * 4 ? this.both : (this.both = new Uint8Array(w * h * 4))); for (let i = 0; i < person.length; i++) { all[i * 4 + 3] = person[i]; all[i * 4 + 1] = worn?.[i] || 0; }
    g.bindTexture(g.TEXTURE_2D, this.t.rawMask); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, all);
  }
  // Pictures that stay the same are only sent once.
  place(key, draw) { if (this.keys.place !== key) { this.keys.place = key; for (const b of [0, 1]) this.load(this.t[`place${b}`], draw(b), true); } }
  still(name, key, draw) { if (this.keys[name] !== key) { this.keys[name] = key; this.load(this.t[name], draw()); } }

  // A softer copy of the place for each strength that is in use. Close-ups blur it more, so a few are kept.
  lens(amount, W, H) {
    const step = Math.round(amount / 4) * 4, size = `${W}x${H}`; this.softs ||= new Map();
    if (this.keys.lens !== this.keys.place + size) { this.keys.lens = this.keys.place + size; for (const s of this.softs.values()) s.done = false; if (this.softSize !== size) { for (const s of this.softs.values()) this.drop(s.two); this.softs.clear(); this.softSize = size; } }
    let it = this.softs.get(step); if (!it) { if (this.softs.size >= 3) { const [k, old] = this.softs.entries().next().value; this.softs.delete(k); it = old; it.done = false; } else it = { two: [this.target(W, H, true), this.target(W, H, true)], done: false }; } else this.softs.delete(step);
    this.softs.set(step, it); // the one in use is kept longest
    if (!it.done) { it.two.forEach((t, b) => { this.run(this.pLens, t, { place: this.t[`place${b}`], size: [W, H], blur: (step / 100) ** 1.4 }); this.g.bindTexture(this.g.TEXTURE_2D, t.tex); this.g.generateMipmap(this.g.TEXTURE_2D); }); it.done = true; }
    return it.two.map((t) => t.tex);
  }
  drop(list) { for (const t of list) { this.g.deleteTexture(t.tex); this.g.deleteFramebuffer(t.fb); } }
  // box: where the filmed picture goes, in pixels from the top left. cut: 1 to show only the people, over the place.
  // fx: the visitor's settings. look: the scene's film look, or null to leave the picture as it was filmed.
  // shot: { zoom, from, to } brings the camera closer (see framing in lib/plan.js). feet: how far down the clip people's
  // feet are, or 0 when they can't be seen. bare: without the clothes of the time. tone: [black, strength], which takes the haze out of a pale clip.
  draw({ frameSize, box, cut = 0, beat = 0, pulse = 0, fx = DEFAULTS, look = null, title = 0, titleAge = 9, behind = false, border = false, words = false, wordsPop = 1, white = 0, time = 0, since = null, count = 0, shot = null, feet = 0, tone = [0, 1], firm = 0.55, sharp = 0, bare = false, room = null, hero = null, world = null, drawn = 0 }, to = null) {
    const W = this.canvas.width, H = this.canvas.height, m = look ? motion(fx, { time, pulse, beat, since, cut: count }) : motion(DEFAULTS, { time: 0, pulse: 0, beat: 0 });
    const back = cut && behind, glued = !!room?.glued; // glued: the changed room lies exactly over the clip, wherever that goes
    if (room) m.cam = [0, 0, 1]; // the visitor's own room moves with the camera, so nothing is added
    // The people move a little more than the wall behind them, which gives depth.
    const z = cut && !room ? (fx.size / 100) * (1 + (m.cam[2] - 1.03) * 0.45) : 1; let w = box.w * z, h = box.h * z, x = box.x + (box.w - w) / 2 + (cut && !glued ? (fx.x / 100 - m.cam[0] * 1.7) * W : 0), y = box.y + box.h - h + (cut && !glued ? (fx.y / 100) * H + (z > 1 ? (h - box.h) * 0.45 : 0) : 0), far = [0, 0, 1];
    if (shot) {
      const { zoom, from, to: land } = shot, less = 1 + (zoom - 1) * 0.5, keep = (a, b) => Math.min(1 - 1 / less, Math.max(0, a - b / less));
      x = land[0] * W + (x - from[0] * W) * zoom; y = land[1] * H + (y - from[1] * H) * zoom; w *= zoom; h *= zoom; far = [keep(from[0], land[0]), keep(from[1], land[1]), less];
      if (!cut || glued) { if (w >= W) x = Math.min(0, Math.max(W - w, x)); if (h >= H) y = Math.min(0, Math.max(H - h, y)); }
    }
    const soft = cut && fx.blur > 2 && (!room || room.whole) ? this.lens(Math.min(100, fx.blur * (shot ? 1 + (shot.zoom - 1) * 0.8 : 1)), W, H) : [this.t.place0, this.t.place1];
    const [place0, place1] = room ? [0, 1].fill(this.makeover.draw(room, { frame: this.t.frame, mask: this.masks[0].tex, places: soft, swap: lightsAt(beat, pulse, fx.swap / 100), pulse: pulse * (fx.swap / 100), W: glued ? frameSize[0] : W, H: glued ? frameSize[1] : H, world: world || [0, 0, 1, 0] })) : soft, pop = titleAge < 0.35 ? 1 + 0.3 * (1 - titleAge / 0.35) ** 3 : 1 + 0.025 * pulse;
    this.run(this.pPlace, this.scene, {
      frame: (!bare && this.dressed) || this.t.frame, worn: !bare && this.dressed ? 1 : 0, mask: this.masks[0].tex, place0, place1, plate: room ? this.makeover.plate.tex : this.t.title, bare: room ? 1 : 0, glued: glued ? 1 : 0, box: [x / W, y / H, w / W, h / H], world: room ? [0, 0, 1, 0] : (world || [0, 0, 1, 0]), size: [W, H], frameSize, cut, cover: true, cam: m.cam, shot: far, feet: cut ? feet : 0, tone, shine: (fx.mirror ?? 0) / 100,
      hero: hero?.power || 0, heroKind: hero?.kind || 0, heroAt: hero?.at || [0.5, 0.4, 0.3, 0], time: time % 600,
      pulse: pulse * (fx.swap / 100), swap: lightsAt(beat, pulse, fx.swap / 100), light: fx.light / 100, shadow: (fx.shadow / 100) * (room && !room.whole ? 0.4 : 1), softness: fx.soft / 100, roomLight: fx.roomLight / 100, copies: fx.copies, firm,
      glow: fx.outline === 'glow' ? 1 : 0, line: fx.outline === 'line' ? 1 : 0, sticker: fx.outline === 'sticker' ? 1 : 0, title: this.t.title, behind: back ? title : 0, glowColour: rgb(fx.outlineColour),
    });
    this.run(this.pFilm, to, {
      scene: this.scene.tex, title: this.t.title, border: this.t.border, words: this.t.words, size: [W, H], time: time % 3600, on: look ? 1 : 0, white: Math.max(white, m.white), titleOn: back ? 0 : title, titlePop: pop, wordsOn: words ? 1 : 0, wordsPop, borderOn: border && look ? 1 : 0,
      zoom: m.zoom, turn: m.turn, slide: m.slide, smear: m.smear, split: m.split, flip: m.flip, extra: look ? EXTRAS.indexOf(fx.extra) : 0, extraPower: fx.extraPower / 100, extraBeat: pulse, drawn: drawn || DRAWN.indexOf(fx.drawn), sharp, ...gradeOf(look || 'clean', fx),
    });
  }
  // How long a drawing takes, in milliseconds. Only reading a dot back tells, as that waits for the graphics to finish, so it is done now and
  // then and remembered in between: always waiting slows quick devices down, and never knowing buries slow ones.
  timed(fn) {
    const t = performance.now(), n = this.timings = (this.timings ?? -1) + 1, read = n < 4 || n % 12 === 0; fn(); if (!read) return Math.max(this.took, performance.now() - t);
    this.g.readPixels(0, 0, 1, 1, this.g.RGBA, this.g.UNSIGNED_BYTE, this.dot ||= new Uint8Array(4)); return this.took = performance.now() - t;
  }
  free() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
