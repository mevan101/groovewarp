import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Doorway, Follow, Hold, areaOf, isHand, isHeart, onlyPeople, palmOf, palmSize, shapeOf, steadyFrame, windowOf } from '../site/lib/hands.js';
import { Powers, bolt } from '../site/powers.js';
import { Effects } from '../site/effects.js';

// Points that MediaPipe found on its own public test photos of hands.
const photos = JSON.parse(readFileSync(new URL('./hands.json', import.meta.url)));
const hand = (name) => photos[name][0].map(([x, y]) => ({ x, y }));

test('hand signs are read from real photos', () => {
  for (const [photo, sign] of [['victory', 'peace'], ['thumb_up', 'thumb'], ['fist', 'fist'], ['pointing_up', 'point'], ['left_hands', 'open'], ['right_hands', 'open']]) assert.equal(shapeOf(hand(photo)), sign, photo);
});

test('two hands make a window without crossed sides', () => {
  const a = hand('left_hands'), b = a.map((p) => ({ x: p.x + 400, y: p.y })), w = windowOf(b, a);
  assert.ok(w[0].x < w[1].x && w[3].x < w[2].x && w[0].y <= w[3].y && w[1].y <= w[2].y);
  assert.equal(areaOf([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }]), 50);
});

test('a sign has to be held, and counts once', () => {
  const h = new Hold(0.5), seen = [0, 0.3, 0.6, 0.9, 1.2].map((t) => h.see(true, t));
  assert.deepEqual(seen, [false, false, true, false, false]);
  h.see(false, 1.3); assert.equal(h.see(true, 1.4), false, 'a short gap is not letting go');
  h.see(false, 2); h.see(false, 2.4); h.see(true, 2.5); assert.equal(h.see(true, 3.1), true);
});

const move = (h, dx, dy = 0) => h.map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z || 0 }));
test('odd ones are left out, and a crease on a neck is not a hand until it moves', () => {
  const a = move(hand('left_hands'), 0);
  const f = new Follow(), face = Array.from({ length: 478 }, () => ({ x: 640, y: 300, z: 0 })), neck = upright(640, 480, 60); face[10] = { x: 640, y: 200, z: 0 }; face[152] = { x: 640, y: 400, z: 0 }; f.face(face, 0);
  for (let i = 1; i < 9; i++) assert.equal(f.hands([neck], i * 0.05).length, 0); assert.equal(f.hands([move(neck, 45)], 0.5).length, 1);
  assert.ok(isHand(a, 1280, 960)); assert.ok(!isHand(move(a, -5000), 1280, 960));
});
test('hands stay themselves from look to look, blinks are bridged, and quick moves are not late', () => {
  const f = new Follow(), a = move(hand('left_hands'), 0), b = move(a, 700); let t = 0;
  f.hands([a, b], t); const [left] = f.hands([b, a], (t += 0.03)); // the finder may swap them
  assert.ok(Math.abs(palmOf(left).x - palmOf(a).x) < 5);
  assert.equal(f.hands([], (t += 0.1)).length, 2); assert.equal(f.hands([], (t += 0.6)).length, 0);
  const g = new Follow(); let p; for (let i = 0; i < 12; i++) [p] = g.hands([move(a, i * 60)], i * 0.033);
  assert.ok(palmOf(move(a, 660)).x - palmOf(p).x < 25, `${palmOf(move(a, 660)).x - palmOf(p).x} behind`);
  const s = new Follow(); let most = 0, was = null; for (let i = 0; i < 40; i++) { const [q] = s.hands([move(a, i % 2 ? 2 : -2)], i * 0.033); if (was && i > 20) most = Math.max(most, Math.abs(q[8].x - was[8].x)); was = q; }
  assert.ok(most < 2, `shakes by ${most}`);
});
test('the part that is looked at closer stays put while someone fits in it', () => {
  const a = steadyFrame(null, [400, 200, 300, 400], 1280, 720); assert.ok(a[0] < 400 && a[1] < 200 && a[0] + a[2] > 700 && a[1] + a[3] > 600);
  assert.equal(steadyFrame(a, [410, 190, 310, 405], 1280, 720), a); assert.notEqual(steadyFrame(a, [700, 200, 300, 400], 1280, 720), a);
  assert.equal(steadyFrame(a, null, 1280, 720), null); assert.equal(steadyFrame(null, [100, 20, 1100, 690], 1280, 720), null);
});
test('the outline loses things that are not people, and gets no holes in the middle', () => {
  const w = 60, h = 60, data = new Uint8ClampedArray(w * h), kind = new Uint8Array(w * h), box = (x, y, a, b, v, k) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) { data[j * w + i] = v; kind[j * w + i] = k; } };
  box(10, 10, 25, 45, 255, 4); box(16, 12, 10, 10, 255, 3); box(45, 5, 10, 30, 255, 5); box(18, 35, 5, 5, 40, 4); box(27, 35, 5, 5, 0, 0);
  const o = onlyPeople({ w, h, data, kind }), at = (x, y) => o[y * w + x];
  assert.deepEqual([at(20, 15), at(50, 10), at(20, 37), at(29, 37)], [255, 0, 255, 0]); // someone, a lamp, a doubtful hole, a real gap
});

test('repairing a partly missed chest does not keep the room beside it', () => {
  const w = 100, h = 100, data = new Uint8ClampedArray(w * h), kind = new Uint8Array(w * h);
  const put = (x, y, a, b, value = 255, label = 2) => {
    for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) { data[j * w + i] = value; kind[j * w + i] = label; }
  };
  put(40, 8, 20, 22, 255, 3); // face
  put(34, 30, 32, 65); // body, narrower than the repair box
  put(48, 45, 4, 35, 20, 0); // a doubtful vertical hole in the shirt
  const out = onlyPeople({ w, h, data, kind }, [40, 8, 60, 30]);
  assert.ok(out[55 * w + 50] > 90, 'the missed shirt is joined');
  assert.equal(out[55 * w + 31], 0, 'the room beside the shoulder stays out');
  assert.equal(out[80 * w + 69], 0, 'the repair is not a solid rectangle');
});

// The open hand from the photo, upright, with some fingers folded, put anywhere at any size.
function upright(x, y, size, folded = [], flip = 1) {
  const h = hand('left_hands'), a = Math.atan2(h[9].y - h[0].y, h[9].x - h[0].x) + Math.PI / 2, k = size / palmSize(h), c = Math.cos(-a), s = Math.sin(-a);
  const p = h.map((q) => { const u = q.x - h[0].x, v = q.y - h[0].y; return { x: x + flip * (u * c - v * s) * k, y: y + (u * s + v * c) * k, z: 0 }; });
  for (const f of folded) { const m = p[f]; p[f + 1] = { x: m.x, y: m.y + size * 0.05, z: 0 }; p[f + 2] = { x: m.x, y: m.y + size * 0.3, z: 0 }; p[f + 3] = { x: m.x, y: m.y + size * 0.42, z: 0 }; }
  return p;
}
test('more signs are read: first and little finger, a fist, and a heart made with two hands', () => {
  assert.equal(shapeOf(upright(300, 400, 90)), 'open'); assert.equal(shapeOf(upright(300, 400, 90, [9, 13])), 'horns'); assert.equal(shapeOf(upright(300, 400, 90, [5, 9, 13, 17])), 'fist');
  const a = upright(250, 420, 90), b = upright(430, 420, 90, [], -1); assert.ok(!isHeart(a, b));
  a[4] = { x: 338, y: 420 }; b[4] = { x: 344, y: 420 }; a[8] = { x: 336, y: 330 }; b[8] = { x: 346, y: 330 }; assert.ok(isHeart(a, b));
});

// Two hands pulled apart from one distance to another, both in palm sizes, over a number of seconds.
function pull(door, [W, H], size, from, to, seconds, start = 0, y = 0.6) {
  let hit = null; for (let i = 0; i <= seconds * 12; i++) { const k = i / (seconds * 12), d = ((from + (to - from) * k) * size) / 2, hands = [upright(W / 2 - d, H * y, size), upright(W / 2 + d, H * y, size, [], -1)]; if (door.see(hands, W, H, start + i / 12)) hit ??= start + i / 12; } return hit;
}
test('pulling the hands apart steps through, near and far, on wide and upright pictures', () => {
  for (const [name, view, size] of [['laptop', [1280, 720], 90], ['across the room', [1280, 720], 30], ['upright phone', [720, 1280], 80], ['very close', [1280, 720], 170]]) { const d = new Doorway(); assert.ok(pull(d, view, size, 2, 6, 1) != null, name); assert.ok(d.open, name); }
  const still = new Doorway(); assert.equal(pull(still, [1280, 720], 80, 2.4, 2.8, 3), null, 'a small window stays a window');
  const slow = new Doorway(); assert.ok(pull(slow, [1280, 720], 80, 5.4, 5.6, 2) != null, 'hands that are wide apart from the start count after a moment');
});
test('hands that leave the picture on the way still step through, and bringing them together goes back', () => {
  const d = new Doorway(), W = 720, H = 1280, size = 150; for (let i = 0; i < 6; i++) d.see([upright(W / 2 - 80 - i * 40, 800, size), upright(W / 2 + 60 + i * 30, 800, size, [], -1)], W, H, i / 12);
  assert.ok(d.open || d.see([], W, H, 0.6), 'left at the edge'); assert.ok(d.open);
  assert.equal(pull(d, [W, H], 80, 3, 3.4, 1, 1), null, 'nothing happens while they are apart'); pull(d, [W, H], 80, 3, 1, 1.2, 2.2); assert.ok(!d.open || pull(d, [W, H], 80, 1, 0.8, 0.6, 3.5) != null, 'together'); assert.ok(!d.open);
  const one = new Doorway(); for (let i = 0; i < 30; i++) assert.ok(!one.see([upright(300, 500, 90)], W, H, i / 12));
});

test('a web shoots once for each sign, and stays on its spot of the room', () => {
  const p = new Powers(); let cam = 0; const stick = (q) => ({ x: q.x + cam, y: q.y }), o = (now) => ({ u: 1, now, W: 1280, H: 720, colours: ['#ffffff'], stick });
  const sign = upright(640, 600, 80, [9, 13]), open = upright(640, 600, 80);
  p.see('web', [open], ['open'], o(0)); for (let i = 1; i < 8; i++) p.see('web', [sign], ['horns'], o(i / 12)); assert.equal(p.webs.length, 1); assert.ok(p.webs[0].held); assert.ok(p.webs[0].to.y < 500, 'it flies the way the hand points');
  const at = { ...p.webs[0].to }; cam = 200; p.see('web', [open], ['open'], o(1)); assert.ok(!p.webs[0].held, 'let go'); assert.deepEqual(p.webs[0].to, at);
  p.see('web', [sign], ['horns'], o(1.5)); assert.equal(p.webs.length, 2);
});
test('a fist gathers, and opening it lets go: fire, lightning and a wave', () => {
  for (const [mode, list] of [['fire', 'balls'], ['bolt', 'strikes'], ['magic', 'rings']]) {
    const p = new Powers(), o = (now) => ({ u: 1, now, W: 1280, H: 720, colours: ['#ffffff'], stick: (q) => q }), fist = upright(640, 500, 80, [5, 9, 13, 17]), open = upright(640, 500, 80);
    for (let i = 0; i < 10; i++) p.see(mode, [fist], ['fist'], o(i / 12)); assert.equal(p[list].length, 0); p.see(mode, [open], ['open'], o(1)); assert.equal(p[list].length, 1, mode); p.see(mode, [open], ['open'], o(1.1)); assert.equal(p[list].length, 1, mode);
  }
  const l = bolt({ x: 0, y: 0 }, { x: 100, y: 0 }, 3); assert.equal(l.length, 33); assert.deepEqual([l[0].x, l.at(-1).x], [0, 100]);
});

test('drawing in the air keeps up with a quick finger, also when a slow phone looks only a few times a second', () => {
  for (const looks of [30, 12, 5]) {
    const e = new Effects(), o = (time) => ({ u: 1, colours: ['#ff0000', '#00ff00'], time }), tip = (t) => [640 + 330 * Math.cos(t * 2.2), 400 + 160 * Math.sin(t * 2.2)];
    for (let k = 0; k <= looks * 2; k++) { const t = k / looks, h = upright(640, 500, 80, [9, 13, 17]), [x, y] = tip(t), dx = x - h[8].x, dy = y - h[8].y; e.draw([h.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))], ['point'], o(t)); }
    assert.equal(e.ink.length, 1, `one line at ${looks} looks a second`); const l = e.ink[0].points, end = tip(2); assert.ok(l.length > looks, `${l.length} points`);
    assert.ok(Math.hypot(l.at(-1).x - end[0], l.at(-1).y - end[1]) < 60, 'the line reaches the finger');
    e.draw([upright(640, 500, 80, [5, 9, 13, 17])], ['fist'], o(2.1)); assert.equal(e.ink.length, 0);
  }
  // Two fingers draw two lines.
  const e = new Effects(); for (let k = 0; k < 20; k++) e.draw([upright(300 + k * 9, 500, 80, [9, 13, 17]), upright(900 - k * 9, 500, 80, [9, 13, 17])], ['point', 'point'], { u: 1, colours: ['#fff'], time: k / 15 });
  assert.equal(e.ink.length, 2);
});

test('heart detection ignores ordinary nearby hands, pinch with folded fingers still reads as pinch, and Follow keeps z finite', () => {
  // Two upright hands held close together (not curving inward into a heart) must not trigger hearts.
  const nearA = upright(300, 420, 90), nearB = upright(385, 420, 90, [], -1);
  nearA[4] = { x: 338, y: 400 }; nearB[4] = { x: 350, y: 400 };
  nearA[8] = { x: 332, y: 335 }; nearB[8] = { x: 358, y: 335 };
  nearA[5] = { x: 325, y: 370 }; nearB[5] = { x: 365, y: 370 };
  assert.ok(!isHeart(nearA, nearB), 'narrow parallel hands are not a heart');

  // Pinch with middle/ring/pinky folded still counts as pinch, while a fist stays a fist.
  const pinch = upright(400, 420, 90, [9, 13, 17]);
  pinch[8] = { x: pinch[6].x + 2, y: pinch[6].y - 12 };
  pinch[4] = { x: pinch[8].x + 6, y: pinch[8].y + 4 };
  assert.equal(shapeOf(pinch), 'pinch');
  assert.equal(shapeOf(hand('fist')), 'fist');

  // Follow.hands() does not turn missing z coordinates into NaN, and Hold.reset() clears state.
  const f = new Follow();
  const h1 = upright(300, 400, 80), h2 = upright(310, 400, 80);
  f.hands([h1], 0);
  const out = f.hands([h2], 0.05);
  assert.ok(out[0].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)));
  const hold = new Hold(0.5);
  assert.equal(hold.see(true, 0), false);
  hold.reset();
  assert.equal(hold.see(true, 0.4), false);
  assert.equal(hold.see(true, 0.95), true);
});

test('effects clean up stale hand state, faded ink lines, and particle cap text safely', () => {
  const e = new Effects();
  // Sparks must not fire from a stale fist after the hand leaves and re-enters open.
  const fist = upright(400, 400, 80, [5, 9, 13, 17]), open = upright(400, 400, 80);
  e.sparks([fist], ['fist'], { u: 1, colours: ['#ff0000', '#00ff00'], pulse: 0, dt: 0.03, amount: 1 });
  e.sparks([], [], { u: 1, colours: ['#ff0000', '#00ff00'], pulse: 0, dt: 0.03, amount: 1 });
  const before = e.bits.length;
  e.sparks([open], ['open'], { u: 1, colours: ['#ff0000', '#00ff00'], pulse: 0, dt: 0.03, amount: 1 });
  assert.ok(e.bits.length - before < 10, 'no burst from stale fist');

  // Fading ink lines out in move() must not crash subsequent draw().
  const pt = upright(400, 400, 80, [9, 13, 17]);
  e.draw([pt], ['point'], { u: 1, colours: ['#ff0000'], time: 0 });
  const line = e.ink[0];
  line.points.length = 0;
  assert.doesNotThrow(() => e.draw([pt], ['point'], { u: 1, colours: ['#ff0000'], time: 0.1 }));

  // Reaching the 1100 particle cap must not overwrite the last particle's text.
  e.clear();
  for (let i = 0; i < 1200; i++) e.spark(0, 0, 0, 0, '#ff0000', 1, 1, 'dot', i === 1099 ? 'keep' : null);
  assert.equal(e.bits.length, 1100);
  assert.equal(e.bits.at(-1).text, 'keep');
});
