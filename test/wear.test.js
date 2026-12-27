import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES } from '../site/lib/eras.js';
import { CLOTHS, ITEMS, SLOTS, PLAIN, outfit, suits, tidyWear } from '../site/lib/wardrobe.js';
import { Cast, Faces, distance, matrixOf, poseOf, project, readFace } from '../site/lib/pose.js';

const bytes = (n) => { const b = readFileSync(new URL(`../site/wardrobe/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const face = readFace(bytes('face'));

test('every scene has clothes of its time', () => {
  for (const s of SCENES) {
    const by = suits(s, s.decade), worn = [0, 1, 2, 3].flatMap((who) => outfit(s, s.decade + 5, who));
    assert.ok(by.head.length + by.eyes.length + by.neck.length > 0 && worn.length > 1, s.id);
    for (const { id } of worn) assert.ok(ITEMS[id].from <= s.decade + 15 && ITEMS[id].to >= s.decade, `${id} in ${s.id}`);
    assert.ok(!worn.some((w) => ITEMS[w.id].slot === 'lip'), 'nobody gets a moustache without asking');
    for (const who of [0, 1, 2, 3]) for (const legs of ['', 'bare', 'covered']) assert.ok(outfit(s, s.decade + 5, who, PLAIN, 0, legs).some((w) => ITEMS[w.id].slot === 'body'), `clothes in ${s.id}`);
  }
});

test('people can pick for themselves, and saved choices are checked', () => {
  const s = SCENES.find((x) => x.id === 'disco-70s'), got = outfit(s, 1979, 0, { ...PLAIN, body: 'none', head: 'tophat', eyes: 'none', neck: 'none', ear: 'none', colour: '#112233' });
  assert.deepEqual(got, [{ id: 'tophat', colour: '#112233' }]);
  assert.deepEqual(tidyWear('x'), [PLAIN]);
  assert.deepEqual(tidyWear([{ head: 'nonsense', eyes: 'aviator', neck: 'aviator', colour: 'red' }, null]), [{ ...PLAIN, eyes: 'aviator' }, null]);
  const two = [0, 1].map((w) => outfit(s, 1979, w).map((x) => x.id).join()); assert.notEqual(two[0], two[1], 'two people never look the same');
});

test('nobody gets a tie on a summer dress or a dress over their jeans', () => {
  for (const s of SCENES) for (let mix = 0; mix < 12; mix++) for (const legs of ['bare', 'covered']) {
    const all = outfit(s, s.decade + 5, 0, PLAIN, mix, legs).map((w) => w.id), body = all.find((id) => ITEMS[id].slot === 'body'), l = CLOTHS[body].legs;
    assert.ok(l == null || l === (legs === 'covered'), `${body} on ${legs} legs in ${s.id}`); if (l) assert.ok(!all.some((id) => ['pearls', 'choker', 'cloche', 'featherband', 'flowers'].includes(id)), all.join());
  }
});

test('every cloth can be drawn', () => {
  assert.deepEqual(Object.keys(CLOTHS).sort(), Object.keys(ITEMS).filter((id) => ITEMS[id].slot === 'body').sort());
  const kinds = readFileSync(new URL('../site/tailor.js', import.meta.url), 'utf8');
  for (const [id, c] of Object.entries(CLOTHS)) assert.ok((c.kind <= 3 || c.kind === 24 || new RegExp(`k == ${c.kind}\\b`).test(kinds)) && c.colours[0] && c.colours[1] && c.colours.every((x) => !x || x.every((v) => v >= 0 && v <= 1)), id);
});

test('every item is a whole model that its picture is made from', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    if (item.slot === 'body') continue; // cloth is drawn, see tailor.js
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
test('after a cut, a face gets its own number back, and not that of a raised arm that looked like a head', () => {
  const cast = new Cast(), pale = [200, 180, 170, 220, 210, 200], close = [204, 183, 172, 223, 212, 203], she = cast.who(1, pale, []), arm = cast.who('b0', close, [she], true); assert.notEqual(she, arm);
  cast.cut(); assert.equal(cast.who(2, close, []), she, 'the known face comes first');
  // Someone who was only seen from behind and turns round keeps their number too.
  const dark = [20, 20, 25, 30, 30, 40], back = cast.who('b1', dark, [she], true); cast.cut(); assert.equal(cast.who(3, dark, [she]), back);
});
