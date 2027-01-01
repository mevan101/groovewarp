// Fire, smoke and glowing mist that really flow: a small fluid simulation on the graphics chip. Hands push it, heat makes it rise,
// and it curls the way real flames do. It has its own see-through canvas, which is laid over the picture.
const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a, b; uniform vec2 dot1; uniform float dt, k, t; `;
// Things that burn or push: soft round spots, all drawn at once.
const SPOT_VERT = `#version 300 es
in vec4 spot; in vec4 what; uniform vec2 size; out vec4 v; void main() { v = what; gl_Position = vec4(spot.xy * 2. - 1., 0., 1.); gl_PointSize = max(1.5, spot.z * size.y * 2.); }`;
const SPOT = `#version 300 es
precision highp float; in vec4 v; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float w = exp(-dot(q, q) * 3.2) - .04; if (w <= 0.) discard; o = v * w; }`;
const PARTS = {
  // Everything is carried along by the flow, and fades.
  carry: 'uniform float fade, cool; void main() { vec2 q = uv - dt * texture(a, uv).xy * vec2(dot1.x / dot1.y, 1.); vec4 c = texture(b, q); o = c / (1. + fade * dt); o.w = max(0., o.w - cool * dt * step(.0001, c.w)); }',
  // Heat rises, and the small whirls that a coarse grid loses are put back.
  force: `void main() { vec2 v = texture(a, uv).xy; float h = texture(b, uv).w;
    #define C(d) (texture(a, uv + (d) + vec2(dot1.x, 0.)).y - texture(a, uv + (d) - vec2(dot1.x, 0.)).y - texture(a, uv + (d) + vec2(0., dot1.y)).x + texture(a, uv + (d) - vec2(0., dot1.y)).x)
    float c = C(vec2(0.)); vec2 g = vec2(abs(C(vec2(0., dot1.y))) - abs(C(vec2(0., -dot1.y))), abs(C(vec2(-dot1.x, 0.))) - abs(C(vec2(dot1.x, 0.))));
    v += normalize(g + 1e-5) * c * k * dt * 22.; v.y += min(h, 1.) * k * dt * 7.; v.x += (sin(uv.y * 19. + t * 7.) + sin(uv.y * 41. - t * 11. + uv.x * 30.)) * min(h, 1.) * k * dt * 1.6; o = vec4(clamp(v, -3., 3.), 0., 1.); }`,
  spread: 'void main() { o = vec4(.5 * (texture(a, uv + vec2(dot1.x, 0.)).x - texture(a, uv - vec2(dot1.x, 0.)).x + texture(a, uv + vec2(0., dot1.y)).y - texture(a, uv - vec2(0., dot1.y)).y)); }',
  press: 'void main() { o = vec4((texture(a, uv + vec2(dot1.x, 0.)).x + texture(a, uv - vec2(dot1.x, 0.)).x + texture(a, uv + vec2(0., dot1.y)).x + texture(a, uv - vec2(0., dot1.y)).x - texture(b, uv).x) * .25); }',
  even: 'void main() { o = vec4(texture(a, uv).xy - .5 * vec2(texture(b, uv + vec2(dot1.x, 0.)).x - texture(b, uv - vec2(dot1.x, 0.)).x, texture(b, uv + vec2(0., dot1.y)).x - texture(b, uv - vec2(0., dot1.y)).x), 0., 1.); }',
  // The colour of it. `k` is 1 for fire, which goes by heat: white, yellow, orange, red, then smoke. Otherwise it is mist in its own colours.
  paint: `float r2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(r2(i), r2(i + vec2(1., 0.)), f.x), mix(r2(i + vec2(0., 1.)), r2(i + 1.), f.x), f.y); }
    void main() { vec4 d = texture(a, uv); vec2 q = uv * vec2(dot1.y / dot1.x, 1.);
      float n = n2(q * vec2(13., 7.) - vec2(0., t * 3.4)) * .6 + n2(q * vec2(29., 15.) - vec2(3., t * 5.6)) * .4;
      if (k > .5) {
        float h = max(0., d.w * (.35 + 1.3 * n) - .1 - .22 * (1. - n)), e = smoothstep(.0, .34, h); h = min(h, 1.5);
        vec3 c = mix(vec3(.72, .07, .01), vec3(1., .36, .03), smoothstep(.08, .4, h)); c = mix(c, vec3(1., .7, .18), smoothstep(.36, .85, h)); c = mix(c, vec3(1., .95, .72), smoothstep(.9, 1.5, h));
        float smoke = clamp(d.x * .34 * (.5 + n), 0., .3) * (1. - e); o = vec4(c * e * .94 + vec3(.09, .08, .08) * smoke, e * .94 + smoke);
      } else { vec3 c = d.rgb * (.7 + .6 * n); float m = max(c.r, max(c.g, c.b)); c = c / (1. + m * .45) + vec3(1.) * smoothstep(1.1, 2.6, m) * .5; c = min(c, 1.); o = vec4(c, max(c.r, max(c.g, c.b))); }
    }`,
};

export class Flow {
  // Null where the graphics can't do it. The page then draws its simpler flames.
  static start(make) { try { return new Flow(make()); } catch (e) { console.warn(e); return null; } }
  // Compiles shaders across macrotasks so selecting Fire/Magic never stalls the main thread or tracker.
  static async startAsync(make) {
    try {
      const f = new Flow(make(), true);
      const yieldTick = () => new Promise((r) => setTimeout(r, 0));
      for (const [n, src] of Object.entries(PARTS)) {
        if (f.g.isContextLost()) return null;
        f.parts[n] = f._build(VERT, FRAG + src);
        await yieldTick();
      }
      if (f.g.isContextLost()) return null;
      f.spot = f._build(SPOT_VERT, SPOT);
      f.ready = true;
      return f;
    } catch (e) { console.warn(e); return null; }
  }
  constructor(canvas, deferred = false) {
    const g = this.g = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
    const dbg = g?.getExtension('WEBGL_debug_renderer_info');
    const renderer = g ? g.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '' : '';
    if (!g || /swiftshader|llvmpipe|software|basic render/i.test(renderer) || !(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))) {
      g?.getExtension('WEBGL_lose_context')?.loseContext();
      throw new Error('No flowing effects here');
    }
    this.canvas = canvas; this.fine = 1; this.spots = []; this.busy = 0; this.parts = {}; this.ready = false;
    this._build = (v, f) => {
      const p = g.createProgram(), sh = []; for (const [kind, code] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(kind); g.shaderSource(s, code); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); sh.push(s); }
      g.bindAttribLocation(p, 0, 'p'); g.bindAttribLocation(p, 1, 'spot'); g.bindAttribLocation(p, 2, 'what'); g.linkProgram(p); sh.forEach((s) => g.deleteShader(s)); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      return { p, u: Object.fromEntries(['a', 'b', 'dot1', 'dt', 'k', 't', 'fade', 'cool', 'size'].map((n) => [n, g.getUniformLocation(p, n)])) };
    };
    if (!deferred) {
      this.parts = Object.fromEntries(Object.entries(PARTS).map(([n, f]) => [n, this._build(VERT, FRAG + f)]));
      this.spot = this._build(SPOT_VERT, SPOT);
      this.ready = true;
    }
    this.quad = g.createVertexArray(); g.bindVertexArray(this.quad); g.bindBuffer(g.ARRAY_BUFFER, this.quadBuf = g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.many = g.createVertexArray(); g.bindVertexArray(this.many); g.bindBuffer(g.ARRAY_BUFFER, this.list = g.createBuffer()); this.buf = new Float32Array(400 * 8); g.bufferData(g.ARRAY_BUFFER, this.buf.byteLength, g.DYNAMIC_DRAW); for (const [i, at] of [[1, 0], [2, 16]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, at); }
  }
  layer(w, h, channels = 4) {
    const g = this.g, fmts = channels === 1 ? [[g.R16F, g.RED], [g.RGBA16F, g.RGBA]] : channels === 2 ? [[g.RG16F, g.RG], [g.RGBA16F, g.RGBA]] : [[g.RGBA16F, g.RGBA]];
    const one = () => {
      for (const [internal, fmt] of fmts) {
        const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, internal, w, h, 0, fmt, g.HALF_FLOAT, null);
        for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
        const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
        if (g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); return { t, f }; }
        g.deleteTexture(t); g.deleteFramebuffer(f);
      }
      throw new Error('No flowing effects here');
    };
    return { w, h, now: one(), then: one() };
  }
  size(W, H) {
    const key = `${W}x${H}x${this.fine}`; if (this.key === key) return; this.key = key; const g = this.g, k = W / H, side = (n) => (k > 1 ? [Math.round(n * k), Math.round(n)] : [Math.round(n), Math.round(n / k)]);
    for (const l of [this.v, this.d, this.p, this.q]) if (l) for (const x of [l.now, l.then]) { g.deleteTexture(x.t); g.deleteFramebuffer(x.f); }
    this.v = this.layer(...side(128 * this.fine), 2); this.d = this.layer(...side(360 * this.fine), 4); this.p = this.layer(this.v.w, this.v.h, 1); this.q = this.layer(this.v.w, this.v.h, 1); [this.canvas.width, this.canvas.height] = [this.d.w, this.d.h];
  }
  // One step over a whole layer. Without `to` it draws on the canvas.
  pass(name, to, a, b, o = {}) {
    const g = this.g, { p, u } = this.parts[name]; g.useProgram(p); g.bindVertexArray(this.quad); g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, to ? to.then.f : null); const w = to || this.d; g.viewport(0, 0, w.w, w.h);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, a); g.uniform1i(u.a, 0); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, b || a); g.uniform1i(u.b, 1); g.uniform2f(u.dot1, 1 / w.w, 1 / w.h);
    for (const [n, v] of Object.entries(o)) g.uniform1f(u[n], v); g.drawArrays(g.TRIANGLES, 0, 3); if (to) [to.now, to.then] = [to.then, to.now];
  }
  // Something that burns or pushes, in pixels of the picture: where, how wide, how it moves (pixels a second), and its colour and heat.
  add(x, y, r, vx, vy, colour, heat = 0) { if (this.spots.length < 400) this.spots.push([x, y, r, vx, vy, colour, heat]); }
  put(layer, count) {
    const g = this.g; g.useProgram(this.spot.p); g.bindVertexArray(this.many); g.bindBuffer(g.ARRAY_BUFFER, this.list); g.bufferSubData(g.ARRAY_BUFFER, 0, this.buf.subarray(0, count * 8)); g.bindFramebuffer(g.FRAMEBUFFER, layer.now.f); g.viewport(0, 0, layer.w, layer.h); g.uniform2f(this.spot.u.size, layer.w, layer.h);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.drawArrays(g.POINTS, 0, count); g.disable(g.BLEND);
  }
  // Moves everything on and paints it. `fire` says what it looks like; `rise` how strongly it goes up and curls. False when there is nothing to see.
  step(W, H, { dt, time, fire = true, rise = 1, fade = fire ? 2.6 : 1.7 }) {
    if (this.spots.length) this.busy = time; else if (time - this.busy > 2.5) return false;
    const began = performance.now(); this.size(W, H); const all = this.spots; this.spots = [];
    // Cap substeps at 2 so slow devices never enter a substep death spiral.
    dt = Math.min(0.1, Math.max(0.004, dt)); const n = Math.min(2, Math.ceil(dt / 0.034)), o = { dt: dt / n, t: time % 100, k: rise };
    for (let k = 0; k < n; k++) {
      o.t = (time - dt + (dt * (k + 1)) / n) % 100;
      if (all.length) {
        for (let i = 0; i < all.length; i++) {
          const [x, y, r, vx, vy] = all[i], o8 = i * 8;
          this.buf[o8] = x / W; this.buf[o8 + 1] = 1 - y / H; this.buf[o8 + 2] = r / H; this.buf[o8 + 3] = 0;
          this.buf[o8 + 4] = (vx / H) * 0.3 / n; this.buf[o8 + 5] = (-vy / H) * 0.3 / n; this.buf[o8 + 6] = 0; this.buf[o8 + 7] = 0;
        }
        this.put(this.v, all.length);
        for (let i = 0; i < all.length; i++) {
          const [x, y, r, , , c, h] = all[i], o8 = i * 8;
          this.buf[o8] = x / W; this.buf[o8 + 1] = 1 - y / H; this.buf[o8 + 2] = r / H; this.buf[o8 + 3] = 0;
          this.buf[o8 + 4] = c[0] / n; this.buf[o8 + 5] = c[1] / n; this.buf[o8 + 6] = c[2] / n; this.buf[o8 + 7] = h / n;
        }
        this.put(this.d, all.length);
      }
      this.pass('force', this.v, this.v.now.t, this.d.now.t, o); this.pass('spread', this.p, this.v.now.t); const spread = this.p.now; // how much piles up where; the pressure is worked out from it
      for (let i = 0; i < 12; i++) this.pass('press', this.q, this.q.now.t, spread.t);
      this.pass('even', this.v, this.v.now.t, this.q.now.t); this.pass('carry', this.v, this.v.now.t, this.v.now.t, { ...o, fade: 1.6, cool: 0 }); this.pass('carry', this.d, this.v.now.t, this.d.now.t, { ...o, fade, cool: fire ? 0.55 : 0 });
    }
    this.pass('paint', null, this.d.now.t, null, { ...o, k: fire ? 1 : 0 });
    // Slow graphics get a coarser flow. Waiting for them to finish is the only way to know, so that is done now and then.
    const t = this.turns = (this.turns ?? -1) + 1; if (t < 3 || t % 10 === 0) { this.g.readPixels(0, 0, 1, 1, this.g.RGBA, this.g.UNSIGNED_BYTE, this.dot ||= new Uint8Array(4)); const took = (performance.now() - began) / n; this.took = t < 2 ? 0 : (this.took + took) / 2; if (this.took > 14 && this.fine > 0.45) { this.fine *= 0.72; this.took = 8; } }
    return true;
  }
  clear() { this.key = null; this.spots = []; this.busy = -9; }
  free() {
    const g = this.g;
    for (const l of [this.v, this.d, this.p, this.q]) if (l) for (const x of [l.now, l.then]) { g.deleteTexture(x.t); g.deleteFramebuffer(x.f); }
    for (const { p } of [...Object.values(this.parts), this.spot]) g.deleteProgram(p);
    g.deleteBuffer(this.quadBuf); g.deleteBuffer(this.list); g.deleteVertexArray(this.quad); g.deleteVertexArray(this.many);
    g.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
