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
for (const [dir, ...own] of [['hands', 'hand_landmark_full.tflite', 'hand_landmark_lite.tflite'], ['face_mesh']]) {
  mkdirSync(at(`site/vendor/${dir}`));
  for (const f of [`${dir}.js`, `${dir}.binarypb`, ...own, ...['packed_assets.data', 'packed_assets_loader.js', 'simd_wasm_bin.js', 'simd_wasm_bin.wasm', 'simd_wasm_bin.data', 'wasm_bin.js', 'wasm_bin.wasm'].map((x) => `${dir}_solution_${x}`)]) cpSync(at(`node_modules/@mediapipe/${dir}/${f}`), at(`site/vendor/${dir}/${f}`));
}
// The face tracker writes three small helpers as text and has the browser run it, which the page's security rules forbid.
// The hand tracker has Google's newer versions of the first two; the third is the same steps written as a plain function.
const cut = (code, name) => { const from = code.indexOf(`function ${name}(`); let i = code.indexOf('{', code.indexOf(')', from)), deep = 0; if (from < 0) throw new Error(`${name} is missing`); do { deep += { '{': 1, '}': -1 }[code[i++]] || 0; } while (deep); return code.slice(from, i); };
for (const kind of ['simd_wasm_bin', 'wasm_bin']) {
  const file = at(`site/vendor/face_mesh/face_mesh_solution_${kind}.js`), newer = readFileSync(at(`site/vendor/hands/hands_solution_${kind}.js`), 'utf8');
  let code = readFileSync(file, 'utf8');
  // The old helpers hold uneven braces inside text, so each end is found by its last words.
  const swap = (name, end, by) => { const from = code.indexOf(`function ${name}(`), to = code.indexOf(end, from) + end.length; if (from < 0 || to < from) throw new Error(`${name} is missing`); code = code.slice(0, from) + by + code.slice(to); };
  swap('createNamedFunction', '"};\\n")(body)}', cut(newer, 'createNamedFunction'));
  swap('craftInvokerFunction', 'return invokerFunction}', cut(newer, 'craftInvokerFunction'));
  swap('__emval_get_method_caller', 'return __emval_addMethodCaller(invokerFunction)}', 'function __emval_get_method_caller(argCount,argTypes){var types=__emval_lookupTypes(argCount,argTypes);var retType=types[0];return __emval_addMethodCaller(function(handle,name,destructors,args){var offset=0,argN=[];for(var i=1;i<argCount;++i){argN.push(types[i].readValueFromPointer(args+offset));offset+=types[i]["argPackAdvance"]}var rv=handle[name].apply(handle,argN);for(var i=1;i<argCount;++i){if(types[i]["deleteObject"])types[i].deleteObject(argN[i-1])}if(!retType.isVoid)return retType.toWireType(destructors,rv)})}');
  writeFileSync(file, code);
}
const version = (p) => JSON.parse(readFileSync(at(`node_modules/${p}/package.json`))).version;
let notes = `Groovewarp uses these free tools.

ffmpeg for browsers (@ffmpeg/core ${version('@ffmpeg/core')}), GPL-2.0-or-later. It is unmodified. Source code:
https://github.com/ffmpegwasm/ffmpeg.wasm and https://ffmpeg.org
License: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html

Mediabunny ${version('mediabunny')} and its AAC encoder, MPL-2.0. Only the import address in aac.js is changed. Source code:
https://github.com/Vanilagy/mediabunny
License: https://www.mozilla.org/MPL/2.0/

MediaPipe Selfie Segmentation ${version('@mediapipe/selfie_segmentation')}, Hands ${version('@mediapipe/hands')} and Face Mesh ${version('@mediapipe/face_mesh')} by Google, Apache-2.0. Three helper functions in Face Mesh's loader are
rewritten so that it runs under strict page security (see scripts/build.js); the rest is unmodified:
https://www.apache.org/licenses/LICENSE-2.0

@ffmpeg/ffmpeg ${version('@ffmpeg/ffmpeg')}, MIT:
${readFileSync(at('node_modules/@ffmpeg/ffmpeg/LICENSE'), 'utf8')}
`;
for (const f of ['limelight', 'shrikhand', 'vt323', 'archivo-black']) {
  cpSync(at(`node_modules/@fontsource/${f}/files/${f}-latin-400-normal.woff2`), at(`site/vendor/fonts/${f}.woff2`));
  notes += `\n${f} font:\n${readFileSync(at(`node_modules/@fontsource/${f}/LICENSE`), 'utf8')}\n`;
}
writeFileSync(at('site/vendor/licenses.txt'), notes);
