// Following the camera, and finding where a room's walls end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Anchor, LINES, Motion, between, edges, go, join, undo } from '../site/lib/room.js';
import { PLACES } from '../site/backdrops.js';

const W = 128, H = 72;
// A made-up room with shapes at every size, seen through a camera that has moved by m.
const wall = (x, y) => 128 + 40 * Math.sin(x * 9 + 2 * Math.sin(y * 5)) + 34 * Math.sin(y * 13 + x * 4) + 26 * Math.sin(x * 23 - y * 17) + (Math.sin(x * 5.1) * Math.sin(y * 4.3) > 0.2 ? 30 : 0);
const shoot = (m, who = null) => Float32Array.from({ length: W * H }, (_, i) => { const x = i % W, y = (i - x) / W, u = (x + 0.5) / H - W / H / 2, v = (y + 0.5) / H - 0.5; if (who && Math.hypot(u - who, v) < 0.3) return 128 + 90 * Math.sin((u - who) * 40) * Math.sin(v * 37); return wall(...go(m, [u, v])); });
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) < d, `${what}: ${a} instead of ${b}`);

test('a move and its undoing cancel out', () => { const m = [1.1, 0.2, 0.3, -0.4], n = join(m, undo(m)); [1, 0, 0, 0].forEach((v, i) => near(n[i], v, 1e-9, 'number')); });

test('the camera is followed when it pans, tilts, turns and comes closer', () => {
  for (const [name, step] of [['pan', [1, 0, 0.03, 0]], ['tilt', [1, 0, 0, -0.025]], ['turn', [Math.cos(0.02), Math.sin(0.02), 0, 0]], ['closer', [0.985, 0, 0, 0]], ['fast', [1, 0, 0.16, 0.05]]]) {
    const f = new Motion(); let m = [1, 0, 0, 0]; f.see(shoot(m), W, H);
    for (let i = 0; i < 8; i++) { m = join(m, step); f.see(shoot(m), W, H); assert.ok(f.sure, `${name} is followed`); }
    for (const p of [[0, 0], [0.6, 0.3], [-0.6, -0.3]]) { const a = go(f.at, p), b = go(m, p); near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 0.03, name); }
  }
});

test('somebody walking past does not move the room', () => {
  const f = new Motion(); for (let i = 0; i < 12; i++) { const at = -0.6 + i * 0.1; f.see(shoot([1, 0, 0, 0], at), W, H, (x, y) => Math.hypot((x - 0.5) * W / H - at, y - 0.5) < 0.36); }
  near(Math.hypot(f.at[2], f.at[3]), 0, 0.004, 'shift');
});

test('a camera on a desk stays put, and a very slow turn is still followed', () => {
  let seed = 1; const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 9, shaky = (m) => shoot(m).map((v) => v + noise());
  const f = new Motion(); for (let i = 0; i < 60; i++) f.see(shaky([1, 0, 0, 0]), W, H); assert.deepEqual(f.at.map((v) => +v.toFixed(4)), [1, 0, 0, 0]);
  for (let i = 1; i <= 60; i++) f.see(shaky([1, 0, i * 0.0015, 0]), W, H); near(f.at[2], 0.09, 0.006, 'slow turn');
});

const paint = (f) => { const w = 60, h = 40, kinds = new Uint8Array(w * h * 8); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) kinds[(y * w + x) * 8 + f((x + 0.5) / w, (y + 0.5) / h)] = 255; return { w, h, kinds }; };
test('the floor and ceiling lines are found, also slanted and behind furniture', () => {
  const e = edges(paint((x, y) => (y > 0.7 + 0.2 * (x - 0.5) ? 1 : y < 0.2 ? 2 : x > 0.2 && x < 0.55 && y > 0.5 ? 4 : 0)));
  near(e.floor[0], 0.2, 0.03, 'floor'); near(e.floor[1], 0.2, 0.06, 'slope'); near(e.ceiling[0], -0.3, 0.03, 'ceiling');
  const none = edges(paint(() => 0)); assert.equal(none.floor, null); assert.equal(none.ceiling, null);
});

test('a place meets the room at the floor, and stays put when the camera moves', () => {
  const a = new Anchor(), wide = 16 / 9, still = [1, 0, 0, 0]; for (let i = 0; i < 4; i++) a.see({ floor: [0.2, 0], ceiling: [-0.35, 0] }, still, wide);
  const m = a.lay([0.2, 0.8], still, wide); near(m[3] * 0.5 + m[4] * 0.7 + m[5], 0.8, 0.01, 'floor'); near(m[3] * 0.5 + m[4] * 0.15 + m[5], 0.2, 0.01, 'ceiling');
  const moved = [1, 0, 0.2, 0.1], n = a.lay([0.2, 0.8], moved, wide), at = (k, u, v) => [k[0] * u + k[1] * v + k[2], k[3] * u + k[4] * v + k[5]];
  const p = at(m, 0.5, 0.5), q = at(n, 0.5 - 0.2 / wide, 0.4); near(p[0], q[0], 1e-6, 'across'); near(p[1], q[1], 1e-6, 'down');
  const b = between(moved, still, wide); near(b[2], 0.2 / wide, 1e-9, 'old spot');
});

test('every place knows where its floor begins', () => { assert.deepEqual(Object.keys(LINES).sort(), Object.keys(PLACES).sort()); for (const [n, [c, f]] of Object.entries(LINES)) assert.ok(c < f && f < 0.9, n); });

test('a plain wall that looks like the sky counts as wall, and a window in a wall stays a window', async () => {
  const { plainWall } = await import('../site/lib/room.js'), w = 20, h = 10;
  const room = (open) => { const kinds = new Uint8Array(w * h * 8); for (let i = 0; i < w * h; i++) kinds[i * 8 + (i < w * h * open ? 3 : 0)] = 240; return { w, h, kinds }; };
  const plain = room(0.9); assert.equal(plainWall(plain), 1); assert.deepEqual([plain.kinds[0], plain.kinds[3]], [240, 0]);
  const window = room(0.25); assert.equal(plainWall(window), 0); assert.equal(window.kinds[3], 240);
});
