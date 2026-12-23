// Copies the free tools the page needs next to it, so the site is plain files with nothing to load from elsewhere.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const at = (p) => new URL(`../${p}`, import.meta.url);
rmSync(at('site/vendor'), { recursive: true, force: true });
mkdirSync(at('site/vendor/ffmpeg'), { recursive: true });
mkdirSync(at('site/vendor/fonts'), { recursive: true });
for (const f of ['index', 'classes', 'const', 'errors', 'types', 'utils', 'worker']) cpSync(at(`node_modules/@ffmpeg/ffmpeg/dist/esm/${f}.js`), at(`site/vendor/ffmpeg/${f}.js`));
for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) cpSync(at(`node_modules/@ffmpeg/core/dist/esm/${f}`), at(`site/vendor/ffmpeg/${f}`));
mkdirSync(at('site/vendor/mediabunny'));
cpSync(at('node_modules/mediabunny/dist/bundles/mediabunny.min.mjs'), at('site/vendor/mediabunny/mediabunny.js'));
// The page has no bundler, so this file has to say where its neighbour is.
writeFileSync(at('site/vendor/mediabunny/aac.js'), readFileSync(at('node_modules/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.min.mjs'), 'utf8').replaceAll('from"mediabunny"', 'from"./mediabunny.js"'));
mkdirSync(at('site/vendor/people'));
for (const f of ['.js', '.binarypb', '.tflite', '_solution_simd_wasm_bin.js', '_solution_simd_wasm_bin.wasm', '_solution_simd_wasm_bin.data', '_solution_wasm_bin.js', '_solution_wasm_bin.wasm']) cpSync(at(`node_modules/@mediapipe/selfie_segmentation/selfie_segmentation${f}`), at(`site/vendor/people/selfie_segmentation${f}`));
// The live camera's trackers. The browser picks one of the two kinds: on the page, or beside it.
mkdirSync(at('site/vendor/vision'));
cpSync(at('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs'), at('site/vendor/vision/vision.js'));
for (const kind of ['internal', 'module_internal']) for (const f of ['js', 'wasm']) cpSync(at(`node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_${kind}.${f}`), at(`site/vendor/vision/vision_wasm_${kind}.${f}`));
const version = (p) => JSON.parse(readFileSync(at(`node_modules/${p}/package.json`))).version;
let notes = `Groovewarp uses these free tools.

ffmpeg for browsers (@ffmpeg/core ${version('@ffmpeg/core')}), GPL-2.0-or-later. It is unmodified. Source code:
https://github.com/ffmpegwasm/ffmpeg.wasm and https://ffmpeg.org
License: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html

Mediabunny ${version('mediabunny')} and its AAC encoder, MPL-2.0. Only the import address in aac.js is changed. Source code:
https://github.com/Vanilagy/mediabunny
License: https://www.mozilla.org/MPL/2.0/

MediaPipe Selfie Segmentation ${version('@mediapipe/selfie_segmentation')} and Tasks Vision ${version('@mediapipe/tasks-vision')} by Google, Apache-2.0, unmodified. So are the
hand, face and people models in site/models, from https://ai.google.dev/edge/mediapipe/solutions/models:
https://www.apache.org/licenses/LICENSE-2.0

@ffmpeg/ffmpeg ${version('@ffmpeg/ffmpeg')}, MIT:
${readFileSync(at('node_modules/@ffmpeg/ffmpeg/LICENSE'), 'utf8')}
`;
for (const f of ['limelight', 'shrikhand', 'vt323', 'archivo-black']) {
  cpSync(at(`node_modules/@fontsource/${f}/files/${f}-latin-400-normal.woff2`), at(`site/vendor/fonts/${f}.woff2`));
  notes += `\n${f} font:\n${readFileSync(at(`node_modules/@fontsource/${f}/LICENSE`), 'utf8')}\n`;
}
writeFileSync(at('site/vendor/licenses.txt'), notes);
