import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Follow, Hold, areaOf, isHand, joinHands, missingHands, onlyPeople, palmOf, shapeOf, windowOf } from '../site/lib/hands.js';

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
test('the same hand found twice counts once, and odd ones are left out', () => {
  const a = move(hand('left_hands'), 0), b = move(a, 700);
  assert.equal(joinHands([a], [move(a, 4), b]).length, 2);
  assert.equal(joinHands([a], [move(a, 4)]).length, 1);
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
test('the closer look goes to skin without a hand, and to where a hand just was', () => {
  const w = 100, h = 100, kind = new Uint8Array(w * h); for (let y = 60; y < 75; y++) kind.fill(2, y * w + 20, y * w + 32);
  const [[x, y, side]] = missingHands({ w, h, kind }, [], [], [1000, 1000]);
  assert.ok(x < 200 && y < 600 && x + side > 320 && y + side > 750);
  const a = hand('left_hands').map((p) => ({ x: 210 + (p.x % 100), y: 610 + (p.y % 130) }));
  assert.equal(missingHands({ w, h, kind }, [a], [], [1000, 1000]).length, 0);
  assert.equal(missingHands({ w, h, kind: new Uint8Array(w * h) }, [], [{ hand: a, side: 300 }], [1000, 1000])[0][2], 300);
});
test('the outline loses things that are not people, and gets no holes in the middle', () => {
  const w = 60, h = 60, data = new Uint8ClampedArray(w * h), kind = new Uint8Array(w * h), box = (x, y, a, b, v, k) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) { data[j * w + i] = v; kind[j * w + i] = k; } };
  box(10, 10, 25, 45, 255, 4); box(16, 12, 10, 10, 255, 3); box(45, 5, 10, 30, 255, 5); box(18, 35, 5, 5, 40, 4); box(27, 35, 5, 5, 0, 0);
  const o = onlyPeople({ w, h, data, kind }), at = (x, y) => o[y * w + x];
  assert.deepEqual([at(20, 15), at(50, 10), at(20, 37), at(29, 37)], [255, 0, 255, 0]); // someone, a lamp, a doubtful hole, a real gap
});
