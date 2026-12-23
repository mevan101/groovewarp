import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hold, areaOf, shapeOf, windowOf } from '../site/lib/hands.js';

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
