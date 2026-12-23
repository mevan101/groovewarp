// Draws every picture of the video on the graphics chip: the place, the people in it, the film look
// and the title. The preview, the finished video and the live camera all use it, so they always match.
import { LOOKS } from './lib/looks.js';

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0., 1.); }`;

// Softens flicker by mixing in a little of the mask before.
const MASK = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D now, before; uniform float keep;
void main() { vec2 q = vec2(uv.x, 1. - uv.y); o = vec4(mix(texture(now, q).a, texture(before, uv).r, keep), 0., 0., 1.); }`;

// Positions are measured from the top left, in parts of the picture.
const PLACE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D frame, mask, place; uniform vec4 box; uniform vec2 size, frameSize; uniform float cut, pulse, lit; uniform bool cover;
vec2 inBox(vec2 q) { return (q - box.xy) / box.zw; }
float inside(vec2 q) { vec2 e = step(vec2(0.), q) * step(q, vec2(1.)); return e.x * e.y; }
vec3 pic(vec2 q, float lod) { return textureLod(frame, q, lod).rgb; }
float soft(vec2 q, float lod) { return textureLod(mask, vec2(q.x, 1. - q.y), lod).r * inside(q); }
// The mask is small, so near an edge it follows the colours of the sharp picture.
float person(vec2 q) {
  float m = soft(q, 0.);
  if (m < 0.03 || m > 0.97) return m;
  vec3 me = pic(q, 0.); vec2 px = 1.3 / vec2(textureSize(mask, 0)); float sum = 0., all = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 d = vec2(x, y); vec3 c = pic(q + d * px, 1.) - me;
    float w = exp(-dot(c, c) * 45. - dot(d, d) * 0.16); sum += w * soft(q + d * px, 0.); all += w;
  }
  return sum / all;
}
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y), f = inBox(q); vec3 c; float who = 0.;
  if (cut > 0.) {
    vec3 bg = textureLod(place, (q - .5) / (1. + pulse * .012) + .5, 0.).rgb * (1. + pulse * .16);
    float m = smoothstep(.36, .72, person(f)), near = soft(f - vec2(0., .02), 4.);
    vec3 light = textureLod(place, vec2(q.x, .35), 6.).rgb;
    bg *= 1. - .34 * near;
    vec3 me = pic(clamp(f, 0., 1.), 0.);
    // A touch of the room's light on the person, strongest along their outline.
    float rim = m * (1. - smoothstep(.4, .8, soft(f, 2.)));
    float bright = max(max(light.r, light.g), max(light.b, .12));
    me = mix(me, me * (light / bright) * 1.15, .16 * lit); me += light * rim * .4 * lit;
    c = mix(bg, me, m); who = m;
  } else {
    float s = inside(f);
    if (cover && s < .5) {
      vec2 k = size / frameSize; float z = max(k.x, k.y); vec2 b = (q - .5) * k / z + .5; vec3 a = vec3(0.);
      for (int i = 0; i < 12; i++) { float t = float(i) * 2.4; a += pic(b + vec2(cos(t), sin(t)) * .012 * sqrt(float(i)), 4.); }
      c = a / 12. * .72;
    } else c = pic(f, 0.);
  }
  o = vec4(c, who);
}`;

const FILM = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D scene, title; uniform vec2 size; uniform float time, on, white, titleOn;
uniform float sat, contrast, lift, top, blur, grain, edge, lines, shift, flicker, mono; uniform vec3 dark, mid, light;
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 at(vec2 q) { float s = shift * .001 * on; return s > 0. ? vec3(texture(scene, q + vec2(s, 0.)).r, texture(scene, q).g, texture(scene, q - vec2(s, 0.)).b) : texture(scene, q).rgb; }
void main() {
  float unit = min(size.x, size.y) / 720.; vec2 px = unit / size; vec3 c = at(uv); float who = texture(scene, uv).a;
  if (on > 0.) {
    if (blur != 0.) {
      vec3 b = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; b += at(uv + vec2(cos(a), sin(a)) * px * abs(blur) * 1.7); }
      b /= 8.; c = blur > 0. ? mix(c, b, .62) : c + (c - b) * -blur;
    }
    float y = dot(c, vec3(.299, .587, .114));
    c = mix(vec3(y), c, sat * (1. - mono)); c = (c - .5) * contrast + .5;
    y = clamp(dot(c, vec3(.299, .587, .114)), 0., 1.);
    // Skin keeps more of its own colour than the room does.
    float tint = 1. - .35 * who * (1. - mono);
    c += tint * (dark * (1. - smoothstep(0., .5, y)) + mid * (1. - abs(y * 2. - 1.)) + light * smoothstep(.5, 1., y));
    c = lift + c * (top - lift);
    vec2 cell = floor(uv * size / max(1., 1.6 * unit));
    c += (rnd(cell + floor(time * 24.) * 17.3) - .5) * grain * 2. * (.55 + .45 * (1. - y)) * (1. - .4 * who);
    if (lines > 0.) c *= 1. - lines * step(.5, fract(uv.y * size.y / (4. * unit)));
    vec2 e = uv - .5; c *= 1. - edge * smoothstep(.12, .62, dot(e, e) * 1.6);
    c *= 1. + flicker * (sin(time * 41.) * .6 + sin(time * 97.) * .4);
  }
  if (titleOn > 0.) { vec4 t = texture(title, vec2(uv.x, 1. - uv.y)); c = c * (1. - t.a * titleOn) + t.rgb * titleOn; }
  o = vec4(mix(clamp(c, 0., 1.), vec3(1.), white), 1.);
}`;

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!g) throw new Error("This browser can't draw video effects. Try an up-to-date Chrome or Safari.");
    this.quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    [this.pMask, this.pPlace, this.pFilm] = [MASK, PLACE, FILM].map((f) => this.program(f));
    this.t = Object.fromEntries(['frame', 'rawMask', 'title', 'place0', 'place1'].map((n) => [n, this.texture()]));
    this.masks = [this.target(256, 256, true), this.target(256, 256, true)];
    this.fresh = true; this.keys = {};
  }
  program(frag) {
    const { g } = this, p = g.createProgram();
    for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, frag]]) {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(`Drawing failed to start: ${g.getShaderInfoLog(s)}`);
      g.attachShader(p, s);
    }
    g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p);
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
    let unit = 0;
    for (const [k, v] of Object.entries(values)) {
      if (!at[k]) continue;
      const [loc, type] = at[k];
      if (type === g.SAMPLER_2D) { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, v); g.uniform1i(loc, unit++); }
      else if (type === g.BOOL) g.uniform1i(loc, v ? 1 : 0);
      else if (Array.isArray(v)) g[`uniform${v.length}f`](loc, ...v);
      else g.uniform1f(loc, v);
    }
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.drawArrays(g.TRIANGLES, 0, 3); g.activeTexture(g.TEXTURE0);
  }
  picture(source) { this.load(this.t.frame, source, true); }
  // `follow` is false for the first picture of a shot, which has nothing to do with the one before.
  people(mask, follow = true) {
    this.load(this.t.rawMask, mask); this.masks.reverse();
    this.run(this.pMask, this.masks[0], { now: this.t.rawMask, before: this.masks[1].tex, keep: follow ? 0.22 : 0 });
    this.g.bindTexture(this.g.TEXTURE_2D, this.masks[0].tex); this.g.generateMipmap(this.g.TEXTURE_2D);
  }
  // Pictures that stay the same are only sent once.
  place(key, draw) { if (this.keys.place !== key) { this.keys.place = key; for (const b of [0, 1]) this.load(this.t[`place${b}`], draw(b), true); } }
  title(key, canvas) { if (this.keys.title !== key) { this.keys.title = key; this.load(this.t.title, canvas); } }

  // box: where the filmed picture goes, in pixels from the top left. cut: 1 to show only the people, over the place.
  draw({ frameSize, box, cut = 0, beat = 0, pulse = 0, lit = 1, look = null, title = 0, white = 0, time = 0 }, to = null) {
    const W = this.canvas.width, H = this.canvas.height;
    this.run(this.pPlace, this.scene, { frame: this.t.frame, mask: this.masks[0].tex, place: this.t[`place${beat}`], box: [box.x / W, box.y / H, box.w / W, box.h / H], size: [W, H], frameSize, cut, pulse, lit, cover: true });
    this.run(this.pFilm, to, { scene: this.scene.tex, title: this.t.title, size: [W, H], time: time % 60, on: look ? 1 : 0, white, titleOn: title, ...LOOKS[look || 'clean'] });
  }
  // How long a drawing takes, in milliseconds: reading one dot back waits for it to finish.
  timed(fn) { const t = performance.now(); fn(); this.g.readPixels(0, 0, 1, 1, this.g.RGBA, this.g.UNSIGNED_BYTE, this.dot ||= new Uint8Array(4)); return performance.now() - t; }
  free() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
