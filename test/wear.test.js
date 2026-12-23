import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES } from '../site/lib/eras.js';
import { ITEMS, SLOTS, PLAIN, outfit, suits, tidyWear } from '../site/lib/wardrobe.js';
import { Cast, Faces, distance, matrixOf, poseOf, project, readFace } from '../site/lib/pose.js';

const bytes = (n) => { const b = readFileSync(new URL(`../site/wardrobe/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const face = readFace(bytes('face'));

test('every scene has clothes of its time', () => {
  for (const s of SCENES) {
    const by = suits(s, s.decade), worn = [0, 1, 2, 3].flatMap((who) => outfit(s, s.decade + 5, who));
    assert.ok(by.head.length + by.eyes.length + by.neck.length > 0 && worn.length > 1, s.id);
    for (const { id } of worn) assert.ok(ITEMS[id].from <= s.decade + 15 && ITEMS[id].to >= s.decade, `${id} in ${s.id}`);
    assert.ok(!worn.some((w) => ITEMS[w.id].slot === 'lip'), 'nobody gets a moustache without asking');
  }
});

test('people can pick for themselves, and saved choices are checked', () => {
  const s = SCENES.find((x) => x.id === 'disco-70s'), got = outfit(s, 1979, 0, { ...PLAIN, head: 'tophat', eyes: 'none', neck: 'none', ear: 'none', colour: '#112233' });
  assert.deepEqual(got, [{ id: 'tophat', colour: '#112233' }]);
  assert.deepEqual(tidyWear('x'), [PLAIN]);
  assert.deepEqual(tidyWear([{ head: 'nonsense', eyes: 'aviator', neck: 'aviator', colour: 'red' }, null]), [{ ...PLAIN, eyes: 'aviator' }, null]);
  const two = [0, 1].map((w) => outfit(s, 1979, w).map((x) => x.id).join()); assert.notEqual(two[0], two[1], 'two people never look the same');
});

test('every item is a whole model that its picture is made from', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    const b = bytes(id), d = new DataView(b), n = d.getUint32(0, true), m = d.getUint32(4, true), index = new Uint16Array(b.slice(32 + n * 16, 32 + n * 16 + m * 2));
    assert.ok(item.slot in SLOTS && n > 0 && m % 3 === 0 && index.length === m && Math.max(...index.subarray(0, 60000)) < n, id);
  }
});

test('a head that is turned in 3D is found again from its points', () => {
  const a = 0.5, q = [Math.cos(a / 2), 0, Math.sin(a / 2), 0], turn = matrixOf(q), made = { x: 640, y: 360, scale: 12, turn, q }, far = distance(made, 1280, 720);
  const points = face.points.map((p) => { const v = turn.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]); return { x: 640 + v[0] * 12, y: 360 - v[1] * 12, z: -v[2] * 12 }; }), pose = poseOf(face, points);
  assert.ok(far > 0 && Math.abs(pose.scale - 12) < 0.3 && Math.hypot(pose.x - 640, pose.y - 360) < 6, JSON.stringify([pose.x, pose.y, pose.scale]));
  assert.ok(Math.abs(Math.abs(pose.q[0]) - q[0]) < 0.02 && Math.abs(Math.abs(pose.q[2]) - q[2]) < 0.02);
  assert.ok(typeof project === 'function');
});

test('faces keep their number, and someone is known again after a cut', () => {
  const at = (x) => face.points.map((p) => ({ x: x + p[0] * 8, y: 300 - p[1] * 8, z: -p[2] * 8 })), faces = new Faces();
  const ids = (list, t) => faces.see(list, t).map((f) => f.id), first = ids([at(200), at(700)], 0), next = ids([at(705), at(206)], 0.1);
  assert.deepEqual([...next].sort(), [...first].sort());
  const cast = new Cast(), red = [200, 20, 20, 30, 20, 10], blue = [20, 30, 200, 220, 200, 150], a = cast.who(1, red, []), b = cast.who(2, blue, [a]); cast.cut();
  assert.notEqual(a, b); assert.equal(cast.who(7, blue, []), b); assert.equal(cast.who(8, red, [b]), a);
});
