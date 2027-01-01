import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Doorway, Follow, Hold, Signs, WorldView, areaOf, isHand, isHeart, onlyPeople, palmOf, palmSize, shapeOf, steadyFrame, windowOf } from '../site/lib/hands.js';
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

test('a hand means the same when it leans towards the camera', async () => {
  const { shapeOf, pointing } = await import('../site/lib/hands.js');
  // A flat V sign in space, in metres, and how it looks from the front after leaning.
  const flat = [[0, 0], [-.03, -.02], [-.035, -.04], [-.02, -.05], [-.005, -.05], [-.025, -.08], [-.03, -.115], [-.033, -.135], [-.036, -.155], [0, -.085], [.005, -.125], [.008, -.15], [.01, -.17], [.02, -.08], [.02, -.1], [.018, -.075], [.016, -.06], [.038, -.07], [.038, -.085], [.034, -.065], [.03, -.055]];
  for (const lean of [0, 0.8, 1.2, 1.4]) { const h = flat.map(([x, y]) => { const w = [x, y * Math.cos(lean), y * Math.sin(lean)]; return { x: 300 + w[0] * 2000, y: 300 + w[1] * 2000, z: w[2] * 2000, w }; }); assert.equal(shapeOf(h), 'peace', `leaning ${lean}`); if (lean > 1) assert.ok(pointing(h).z < -0.8); }
});
test('one odd look in between does not change a sign', async () => {
  const { Signs } = await import('../site/lib/hands.js'), s = new Signs(), fist = Array.from({ length: 21 }, (_, i) => ({ x: i % 4, y: [5, 9, 13, 17].includes(i) ? -40 : i ? -30 : 0 })), open = fist.map((p, i) => ({ x: p.x, y: i ? -40 - ((i - 1) % 4) * 25 : 0 }));
  const a = s.see([fist], 0)[0], odd = s.see([open], 0.03)[0]; assert.equal(odd, a); assert.equal(s.see([fist], 0.06)[0], a);
  s.see([open], 0.09); assert.notEqual(s.see([open], 0.12)[0], a);
});
test('the finders are as big as the page expects, or it would never keep them', async () => {
  const { readFileSync, statSync } = await import('node:fs'), list = readFileSync(new URL('../site/look.js', import.meta.url), 'utf8').match(/SIZES = (\{.*?\});/)[1];
  for (const [, name, size] of list.matchAll(/'([^']+)': (\d+)/g)) assert.equal(statSync(new URL(`../site/${name}`, import.meta.url)).size, +size, name);
});
test('a steady tone has no beat', async () => {
  const { findBeats, RATE } = await import('../site/lib/beats.js'), n = (RATE || 11025) * 8;
  assert.equal(findBeats(Float32Array.from({ length: n }, (_, i) => Math.sin(i * 0.2) * 0.5)).bpm, null);
});
test('a web aimed at the camera lands close by and big', async () => {
  const { Powers } = await import('../site/powers.js');
  const flat = [[0, 0], [-.03, -.02], [-.035, -.04], [-.02, -.05], [-.005, -.05], [-.025, -.08], [-.03, -.115], [-.033, -.135], [-.036, -.155], [0, -.085], [.005, -.11], [.004, -.085], [.004, -.065], [.02, -.08], [.02, -.1], [.018, -.075], [.016, -.06], [.038, -.07], [.04, -.1], [.042, -.12], [.044, -.14]];
  const shot = (lean) => { const p = new Powers(), h = flat.map(([x, y]) => { const w = [x, y * Math.cos(lean), y * Math.sin(lean)]; return { x: 640 + w[0] * 1000, y: 600 + w[1] * 1000, z: 0, w }; }), o = { u: 1.3, W: 1280, H: 720, colours: ['#ff0000'], stick: (q) => q }; p.see('web', [h], ['open'], { ...o, now: 1 }); p.see('web', [h], ['horns'], { ...o, now: 2 }); const w = p.webs[0]; return { size: w.size, far: Math.hypot(w.to.x - h[0].x, w.to.y - h[0].y) }; };
  const up = shot(0), at = shot(1.4); assert.ok(at.size > up.size * 1.5, `${at.size} ${up.size}`); assert.ok(at.far < up.far * 0.7, `${at.far} ${up.far}`);
});

test('Transform settings include the original Comic suit option', async () => {
  const { GROUPS } = await import('../site/lib/settings.js');
  const heroPick = GROUPS.hero.find((c) => c.id === 'hero');
  assert.ok(heroPick, 'hero control should exist');
  assert.ok(heroPick.options.some(([k, v]) => k === 'suit' && v === 'Comic suit'));
});

test('WorldView pans, zooms, tilts with two hands, survives swaps, and resets cleanly', async () => {
  const { WorldView } = await import('../site/lib/hands.js');
  const handAt = (x, y) => Array.from({ length: 21 }, (_, i) => ({ x: x + (i === 5 ? -20 : i === 17 ? 20 : 0), y: y + (i === 0 ? 30 : 0), z: 0 }));
  const w = new WorldView();
  assert.deepEqual(w.value(), [0, 0, 1, 0]);
  // Initial grab sets baseline without jumping.
  w.see([handAt(400, 360), handAt(880, 360)], 1280, 720, 1.0);
  assert.deepEqual(w.value(), [0, 0, 1, 0]);
  // Spread hands apart, shift right, and tilt (even if hand array order swaps).
  const [x, y, zoom, turn] = w.see([handAt(1060, 460), handAt(420, 260)], 1280, 720, 1.2);
  assert.ok(zoom > 1.2, `expected zoom > 1.2, got ${zoom}`);
  assert.ok(x < 0, `expected pan x < 0 when hands move right, got ${x}`);
  assert.ok(turn > 0.1, `expected positive tilt, got ${turn}`);
  // Brief single-hand dropout keeps view stable without snapping back.
  const held = w.see([handAt(420, 260)], 1280, 720, 1.3);
  assert.deepEqual(held, [x, y, zoom, turn]);
  // Pointer nudge zooms and pans within clamped bounds.
  const nudged = w.nudge(0.2, -0.1, 1.5, 0.1);
  assert.ok(nudged[2] <= 3.5 && nudged[2] > zoom);
  // Rotating palms past vertical should stay on the positive tilt limit rather than reversing.
  const cross = new WorldView();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * 1.9; // 0 to ~109 degrees (crosses vertical at ~90 degrees)
    const r = 200;
    cross.see([handAt(640 - Math.cos(a) * r, 360 - Math.sin(a) * r), handAt(640 + Math.cos(a) * r, 360 + Math.sin(a) * r)], 1280, 720, 2 + i * 0.05);
  }
  assert.ok(cross.value()[3] > 0.5, 'crossing vertical should not flip tilt sign');
  // Reset restores neutral view.
  w.reset();
  assert.deepEqual(w.value(), [0, 0, 1, 0]);
});

test('Follow keeps two similar-sized fists held still under the chin', async () => {
  const { Follow } = await import('../site/lib/hands.js');
  const f = new Follow();
  const face = Array.from({ length: 468 }, () => ({ x: 640, y: 260, z: 0 }));
  face[10] = { x: 640, y: 180, z: 0 };
  face[152] = { x: 640, y: 340, z: 0 };
  f.face(face, 0);
  const fistAt = (x, y) => Array.from({ length: 21 }, (_, i) => ({ x: x + (i === 5 ? -22 : i === 17 ? 22 : 0), y: y + (i === 0 ? 35 : -5), z: 0 }));
  const seen = f.hands([fistAt(610, 390), fistAt(670, 390)], 0.1);
  assert.equal(seen.length, 2, 'two fists near the neck should not be rejected as neck creases');
});

test('getting the tracker may take long on a slow line, as long as something keeps coming', async () => {
  const { readFileSync } = await import('node:fs'), s = readFileSync(new URL('../site/tracker.js', import.meta.url), 'utf8');
  assert.match(s, /'loaded' in data\) \{ pending(?:\.get\(initId\))?\?\.again\(\)/); // what arrives winds the clock back
});

test('web shooter clamps targets inside the viewport bounds', () => {
  const powers = new Powers(), W = 1000, H = 600;
  const base = hand('pointing_up'), p = palmOf(base);
  const nearEdge = move(base, 920 - p.x, 100 - p.y);
  powers.see('web', [nearEdge], ['horns'], { u: 1, now: 1, W, H, colours: ['#fff'], stick: (pt) => pt });
  assert.equal(powers.webs.length, 1);
  const { x, y } = powers.webs[0].to;
  assert.ok(x >= W * 0.05 && x <= W * 0.95, `expected x in viewport, got ${x}`);
  assert.ok(y >= H * 0.06 && y <= H * 0.94, `expected y in viewport, got ${y}`);
});

test('Follow assigns persistent hand IDs and Signs preserve identity on hand dropout', () => {
  const f = new Follow(0.3), signs = new Signs();
  const f0 = hand('fist'), fp = palmOf(f0), left = move(f0, 250 - fp.x, 300 - fp.y);
  const o0 = hand('left_hands'), op = palmOf(o0), right = move(o0, 750 - op.x, 300 - op.y);
  const first = f.hands([left, right], 1.0);
  assert.equal(first.length, 2);
  assert.ok(first[0].id != null && first[1].id != null && first[0].id !== first[1].id);
  const rightId = first[1].id;
  // Swapped input order still preserves IDs
  const swapped = f.hands([right, left], 1.05);
  assert.equal(swapped[1].id, rightId);
  // Seed Signs with both hands, then drop left hand
  signs.see(first, 1.0);
  const afterDrop = signs.see([first[1]], 1.05);
  assert.equal(afterDrop[0], 'open', 'remaining hand keeps its own sign instead of inheriting dropped hand 0');
});

test('WorldView rotates pan with tilt and pauses hand grab briefly after pointer nudge', () => {
  const wv = new WorldView();
  wv.nudge(0, 0, 1, 0.75, 1.0);
  const [x, y] = wv.nudge(0.1, 0, 1, 0, 1.1);
  assert.ok(Math.abs(x - (-0.1 * Math.cos(-0.75))) < 1e-6 && Math.abs(y - (-0.1 * Math.sin(-0.75))) < 1e-6, `expected rotated pan, got (${x}, ${y})`);
  // Hand see() during the 0.8s clutch window should not override pointer nudge
  const o0 = hand('left_hands'), op = palmOf(o0);
  const a = move(o0, 200 - op.x, 300 - op.y), b = move(o0, 800 - op.x, 300 - op.y);
  const duringClutch = wv.see([a, b], 1000, 600, 1.3);
  assert.deepEqual(duringClutch, wv.value());
});

test('Follow smooths 3D world landmarks alongside 2D points', () => {
  const f = new Follow(0.3), o0 = hand('left_hands');
  const h1 = o0.map((p) => ({ x: p.x, y: p.y, z: 0, w: [0, 0, 0] }));
  const h2 = o0.map((p) => ({ x: p.x, y: p.y, z: 0, w: [1, 1, 1] }));
  f.hands([h1], 1.0);
  const [smoothed] = f.hands([h2], 1.016);
  assert.ok(smoothed[0].w[0] > 0 && smoothed[0].w[0] < 0.9, `expected smoothed world x, got ${smoothed[0].w[0]}`);
});

test('Effects.sparks handles Map and legacy Array state and preserves identity on hand dropout', () => {
  const e = new Effects();
  e.was = ['fist'];
  e.sparks([hand('left_hands')], ['open'], { u: 1, colours: ['#fff'], pulse: 0, dt: 0.016, amount: 1 });
  assert.ok(e.rings.length === 1 && e.bits.length > 0, 'legacy array was should trigger fist-to-open burst');
  assert.ok(e.was instanceof Map);
});

test('Effects.mirror extracts distinct 3rd vertices and batches fills into <=6 draw calls', () => {
  const e = new Effects();
  e.net = {
    TESSELATION: [
      [0, 1], [0, 2], [1, 2], // reversed edge order where T[i+1][1] would still work
      [0, 1], [2, 1], [2, 0], // edge where T[i+1][1] === T[i][1] (would have been degenerate!)
    ],
    LEFT_EYE: [], RIGHT_EYE: [], LEFT_EYEBROW: [], RIGHT_EYEBROW: [], LIPS: [],
  };
  const face = Array.from({ length: 468 }, () => ({ x: 100, y: 100, z: 0 }));
  face[0] = { x: 10, y: 10, z: 0 }; face[1] = { x: 40, y: 10, z: 0 }; face[2] = { x: 25, y: 40, z: 0.05 };
  face[234] = { x: 0, y: 100, z: 0 }; face[454] = { x: 200, y: 100, z: 0 };
  let fills = 0, moves = 0;
  const g = {
    save() {}, restore() {}, beginPath() {}, closePath() {},
    moveTo() { moves++; }, lineTo() {}, fill() { fills++; }, stroke() {},
  };
  e.mirror(g, face, { colours: ['#ff0', '#0ff', '#f0f'], pulse: 0.2, time: 1, facePower: 1 });
  assert.equal(moves, 2, 'both non-degenerate triangles should be drawn');
  assert.ok(fills >= 1 && fills <= 6, `expected batched fills (<=6), got ${fills}`);
});
