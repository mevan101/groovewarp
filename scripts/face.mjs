// Packs MediaPipe's reference face (Apache 2.0) small: its 468 points in centimetres and the triangles between them.
// Run: node scripts/face.mjs canonical_face_model.obj
import { readFileSync, writeFileSync } from 'node:fs';
const lines = readFileSync(process.argv[2], 'utf8').split('\n'), v = [], f = [];
for (const l of lines) { const p = l.trim().split(/\s+/); if (p[0] === 'v') v.push(...p.slice(1, 4).map((x) => Math.round(Number(x) * 1000))); if (p[0] === 'f') f.push(...p.slice(1, 4).map((x) => parseInt(x) - 1)); }
writeFileSync(new URL('../site/wardrobe/face.bin', import.meta.url), Buffer.concat([Buffer.from(new Uint16Array([v.length / 3, f.length]).buffer), Buffer.from(new Int16Array(v).buffer), Buffer.from(new Uint16Array(f).buffer)]));
console.log(v.length / 3, 'points', f.length / 3, 'triangles');
