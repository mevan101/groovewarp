// Makes real videos in Chromium. Needs Playwright and ffmpeg installed; run with: npm run build && npm run test:browser
const { chromium } = require('playwright');
const { execFileSync, spawn } = require('node:child_process');
const { mkdtempSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const dir = process.env.SHOTS || mkdtempSync(join(require('node:os').tmpdir(), 'groovewarp-'));
const at = (f) => join(dir, f);
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
const PORT = process.env.PORT || '4199', URL_ = `http://localhost:${PORT}/`;

ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=6', '-f', 'lavfi', '-i', 'sine=300:d=6', '-pix_fmt', 'yuv420p', '-shortest', at('a.mp4'));
ff('-f', 'lavfi', '-i', 'mandelbrot=s=360x640:r=30', '-t', '4', '-pix_fmt', 'yuv420p', at('b.mp4'));
ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-c:v', 'libx265', '-x265-params', 'log-level=error', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p10le', '-colorspace', 'bt2020nc', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-tag:v', 'hvc1', at('hdr.mov'));
ff('-f', 'lavfi', '-i', "aevalsrc='0.8*exp(-40*mod(t,0.5))*sin(2*PI*90*t)':s=44100:d=12", '-b:a', '128k', at('song.mp3'));
// An official NASA portrait (public domain), moved around to stand in for a dancing person.
ff('-loop', '1', '-i', join(__dirname, 'person.jpg'), '-t', '4', '-vf', "scale=720:720,pad=1480:720:380:0:0x9a9a92,crop=1280:720:100+90*sin(t*3):0", '-r', '30', '-pix_fmt', 'yuv420p', at('person.mp4'));
writeFileSync(at('bad.mp4'), 'not a video');

(async () => {
  const srv = spawn('node', ['scripts/serve.js'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => srv.stdout.once('data', r));
  // Playwright's Chromium often cannot decode H.264. Prefer installed Chrome, which can.
  const launch = async () => {
    const args = ['--enable-unsafe-swiftshader'];
    try { return await chromium.launch({ channel: 'chrome', args }); }
    catch { return await chromium.launch({ args }); }
  };
  const browser = await launch();
  // The site's CSP blocks waitForFunction, which Playwright implements with eval.
  const waitUntil = async (page, check, timeout = 30_000) => {
    const began = Date.now();
    while (Date.now() - began < timeout) {
      if (await page.evaluate(check)) return;
      await page.waitForTimeout(100);
    }
    throw new Error(`Timed out waiting for the page: ${check}`);
  };
  const open = async (opts) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, ...opts });
    const seen = { errors: [], hosts: new Set() };
    page.on('pageerror', (e) => seen.errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/^(INFO: |[IW]\d{4} )/.test(m.text()) && seen.errors.push(m.text()));
    page.on('console', (m) => /Too many active WebGL/.test(m.text()) && seen.errors.push(m.text()));
    page.on('request', (r) => { if (/^http/.test(r.url())) seen.hosts.add(new URL(r.url()).host); });
    await page.route(/musicbrainz\.org|itunes\.apple\.com/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().url().includes('/artist?') ? { artists: [{ id: 'x', score: 100, name: 'Chic', country: 'US', tags: [{ name: 'disco', count: 5 }] }] }
      : r.request().url().includes('/recording?') ? { recordings: [{ title: 'Le Freak', 'first-release-date': '1978-07-01', tags: [{ name: 'disco', count: 3 }] }] } : { results: [] } }));
    await page.goto(URL_);
    await page.waitForSelector('#details dd', { state: 'attached' });
    await waitUntil(page, () => !document.querySelector('.wait')); // the dancer is up
    return [page, seen];
  };
  const tab = (page, name) => page.click(`#tab-${name}`), slide = (page, id, v) => page.$eval(id, (e, v) => { e.value = v; e.oninput(); }, v), shape = (page, v) => page.check(`[name=shape][value=${v}]`, { force: true });
  const source = async (page, v) => { await tab(page, 'music'); await page.check(`[name=source][value=${v}]`, { force: true }); };
  const monitor = (page) => waitUntil(page, () => document.querySelector('#videoDrop.ready') && !document.querySelector('.wait'), 40_000);
  // The average colour of a patch of the preview, by its middle and width.
  const shown = (page, x, y, s) => page.evaluate(([x, y, s]) => { const i = document.querySelector('#preview'), c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(i, i.width * (x - s / 2), i.height * (y - s / 2), i.width * s, i.height * s, 0, 0, 8, 8); const d = c.getImageData(0, 0, 8, 8).data; return [0, 1, 2].map((k) => d.filter((_, n) => n % 4 === k).reduce((a, v) => a + v) / 64); }, [x, y, s]);
  // The preview as 16 by 16 patches, once it has held still for over a second (and has changed from `before`).
  const settled = async (page, before) => {
    const get = () => page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(document.querySelector('#preview'), 0, 0, 16, 16); return [...c.getImageData(0, 0, 16, 16).data].filter((_, k) => k % 4 < 3); });
    for (let last = null, same = 0, n = 0; n < 60; n++) { const p = await get(); same = last && String(p) === String(last) && String(p) !== String(before) ? same + 1 : 0; if (same === 4) return p; last = p; await page.waitForTimeout(300); }
    throw new Error('The preview never settled on a new picture.');
  };
  const done = async (page, name) => {
    await page.click('#make');
    await waitUntil(page, () => document.querySelector('#result').open || document.querySelector('#status.bad'), 100_000);
    assert.ok(!await page.$('#status.bad'), await page.textContent('#status'));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
    await dl.saveAs(at(name));
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', at(name)]));
    const v = j.streams.find((s) => s.codec_type === 'video');
    return { size: [v.width, v.height], audio: j.streams.some((s) => s.codec_type === 'audio'), seconds: Number(j.format.duration) };
  };
  const tests = {
    async 'two clips and a song, found by name'() {
      const [page, seen] = await open({ reducedMotion: 'reduce' }); // a preview that holds still, so only the look can change it
      await source(page, 'file');
      await page.fill('#title', 'Le Freak'); await page.fill('#artist', 'Chic'); await page.click('#lookup button');
      await waitUntil(page, () => /1978/.test(document.querySelector('#found').textContent), 20_000);
      assert.equal(await page.inputValue('[name=scene]:checked'), 'disco-70s');
      await page.setInputFiles('#video', [at('a.mp4'), at('b.mp4')]); await page.setInputFiles('#song', at('song.mp3'));
      await waitUntil(page, () => document.querySelectorAll('.ready').length === 2, 40_000);
      await monitor(page);
      const then = await settled(page); await page.click('#today'); const now = await settled(page, then); await page.click('#today'); const again = await settled(page, now);
      const far = (a, b) => a.reduce((n, v, k) => n + Math.abs(v - b[k]), 0) / a.length;
      assert.ok(far(then, now) > 8 && far(then, again) < 2, `the look changes the preview by ${far(then, now)}, and comes back within ${far(then, again)}`);
      assert.match(await page.textContent('#previewNote'), /keeps its own background/); // a colour pattern with nobody in it
      await page.locator('#previewWrap').screenshot({ path: at('preview.png') });
      await shape(page, 'tall'); await slide(page, '#seconds', 4);
      const r = await done(page, 'song.mp4');
      assert.deepEqual([r.size, r.audio], [[720, 1280], true]);
      assert.ok(Math.abs(r.seconds - 4) < 0.2, String(r.seconds));
      assert.deepEqual([...seen.hosts].sort(), ['itunes.apple.com', `localhost:${PORT}`, 'musicbrainz.org']);
      assert.deepEqual(seen.errors, []);
    },
    async 'phone screen, HDR phone clip, no song file'() {
      const [page, seen] = await open({ viewport: { width: 375, height: 800 } });
      await page.setInputFiles('#video', at('hdr.mov'));
      await page.waitForSelector('#videoDrop.ready', { timeout: 60_000 }); // this browser can't read HEVC, so this also tests converting
      await monitor(page);
      await source(page, 'tap'); assert.ok(await page.isDisabled('#make')); assert.ok(await page.isDisabled('#play'));
      for (let i = 0; i < 6; i++) { await page.click('#tap'); await page.waitForTimeout(430); }
      const bpm = Number(await page.inputValue('#bpm'));
      assert.ok(bpm > 90 && bpm < 145, String(bpm));
      await page.fill('#bpm', '120'); await tab(page, 'video'); await slide(page, '#seconds', 3); await page.selectOption('#cut', '2');
      const r = await done(page, 'silent.mp4');
      assert.deepEqual([r.size, r.audio], [[540, 960], false]);
      assert.match(await page.textContent('#facts'), /strong beat/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
      await page.screenshot({ path: at('phone.png'), fullPage: true });
      assert.deepEqual(seen.errors, []);
    },
    async 'a person is put in the scene'() {
      const [page, seen] = await open();
      await page.setInputFiles('#video', at('person.mp4'));
      await monitor(page);
      assert.equal(await page.textContent('#previewNote'), '');
      // In a tall picture the person is big: the orange shoulders are above the lower third.
      await tab(page, 'title'); await page.selectOption('#fx-titleKind', 'none'); await shape(page, 'tall'); await page.waitForTimeout(700);
      await page.locator('#preview').screenshot({ path: at('placed.png') });
      const [r, , b] = await shown(page, 0.2, 0.76, 0.1);
      assert.ok(r > b + 60, `suit colour ${r} ${b}`);
      await shape(page, 'original');
      await source(page, 'tap'); await page.fill('#bpm', '120'); await tab(page, 'video'); await slide(page, '#seconds', 2); await page.uncheck('#reveal');
      await done(page, 'placed.mp4');
      assert.doesNotMatch(await page.textContent('#facts'), /find anyone/);
      // The grey studio wall is gone from the top corner; the disco is dark there.
      const [red] = execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', '1.5', '-i', at('placed.mp4'), '-frames:v', '1', '-vf', 'crop=60:60:0:200,scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      assert.ok(red < 110, String(red));
      assert.deepEqual(seen.errors, []);
    },
    async 'bad file is explained, and Stop works'() {
      const [page] = await open();
      await page.setInputFiles('#video', at('bad.mp4'));
      await page.waitForSelector('#videoDrop .bad', { timeout: 40_000 });
      assert.match(await page.textContent('#videoDrop .bad'), /Couldn't read/);
      await page.setInputFiles('#video', at('a.mp4'));
      await page.waitForSelector('#videoDrop.ready', { timeout: 40_000 });
      await source(page, 'tap'); await page.fill('#bpm', '100'); await tab(page, 'video'); await slide(page, '#seconds', 6);
      await page.click('#make');
      await waitUntil(page, () => document.querySelector('#bar').value > 0.1, 40_000);
      await page.click('#stop');
      await waitUntil(page, () => !document.querySelector('#make').disabled);
      assert.ok(await page.isHidden('#result') && await page.isHidden('#stop'));
    },
  };
  Object.assign(tests, {
    async 'a style picked by name opens its scene'() {
      const [page] = await open(); await tab(page, 'scene');
      for (const [typed, year, scene] of [['Tango', '1928', 'Tango'], ['bhang', '2003', '2000s Bollywood and bhangra'], ['axe', '1995', 'Pagode, axé and mangue']]) {
        await page.fill('#style', typed); await page.press('#style', 'Tab');
        assert.equal(await page.inputValue('#year'), year);
        const on = page.locator('#scenes label:has(:checked)');
        assert.equal(await on.textContent(), scene); assert.ok(await on.isVisible());
      }
      await page.fill('#style', 'zzz'); await page.press('#style', 'Tab');
      assert.match(await page.textContent('#styleNote'), /isn't in the list/);
    },
    async 'a free track plays, fills in the scene and goes in the video'() {
      const [page, seen] = await open();
      await page.fill('#trackFind', 'bluegrass'); assert.equal(await page.locator('#tracks button').count(), 1);
      await page.click('#tracks button');
      await waitUntil(page, () => /Still Pickin/.test(document.querySelector('#nowPlaying').textContent), 20_000);
      assert.equal(await page.textContent('#play'), 'Stop'); assert.equal(await page.inputValue('#year'), '1974');
      await page.click('#play'); assert.equal(await page.textContent('#play'), 'Play');
      await page.setInputFiles('#video', at('b.mp4')); await monitor(page);
      await tab(page, 'video'); await slide(page, '#seconds', 2); await page.uncheck('#reveal');
      const r = await done(page, 'track.mp4'); assert.ok(r.audio);
      assert.match(await page.textContent('#credit'), /Still Pickin by Kevin MacLeod, public domain/);
      assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'a tap before the page is ready is not lost'() {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      await page.route('**/app.js', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
      await page.goto(URL_, { waitUntil: 'commit' }); await page.waitForSelector('#play');
      assert.ok(await page.isDisabled('#play') && await page.isDisabled('#video'));
      await page.click('#play'); // waits until it can be pressed
      await waitUntil(page, () => document.querySelector('#play').textContent === 'Stop' && !/Loading/.test(document.querySelector('#nowPlaying').textContent), 20_000);
      assert.ok(await page.isEnabled('#video'));
    },
    async 'every control and every place draws something'() {
      const [page, seen] = await open(); await page.click('[value=wide][name=shape]', { force: true });
      const look = () => page.evaluate(() => { const i = document.querySelector('#preview'), g = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d'); g.drawImage(i, 0, 0, 64, 36); return [...g.getImageData(0, 0, 64, 36).data]; });
      const far = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
      const changed = async (from, by, what) => { for (let n = 0; n < 50; n++) { await page.waitForTimeout(130); const now = await look(); if (!from || far(from, now) > by) return now; } assert.fail(`${what} draws nothing new`); };
      await tab(page, 'effects'); const base = await look();
      for (const [id, values] of [['extra', ['confetti', 'bokeh', 'smoke', 'leaks', 'rain', 'snow']], ['frame', ['film', 'tv', 'camera', 'cinema', 'polaroid']], ['look', ['silent', 'vhs', 'technicolor']]]) {
        for (const v of values) { await page.selectOption(`#fx-${id}`, v); await changed(base, 1, `${id} ${v}`); }
        await page.selectOption(`#fx-${id}`, id === 'look' ? 'scene' : 'none');
      }
      for (const p of await page.locator('#presets button').all()) { await p.click(); assert.equal(await p.getAttribute('aria-pressed'), 'true'); }
      await tab(page, 'scene'); let last = null;
      for (const p of await page.locator('[name=where]:not([value=scene]):not([value=own])').all()) { await p.check({ force: true }); last = await changed(last, 2, await p.getAttribute('value')); }
      assert.deepEqual(seen.errors, []);
    },
    async 'the background never hides a face, and nothing leaves the device'() {
      const [page, seen] = await open();
      // As if the person finder saw nobody at all: only the face tracker is left to keep the face in view.
      await page.route('**/look.js', async (r) => { const x = await r.fetch(), s = await x.text(), t = s.replace('data: onlyPeople(mask, frame)', 'data: onlyPeople(mask, frame).fill(0)'); assert.notEqual(s, t); await r.fulfill({ response: x, body: t }); });
      await page.route('**/live.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('pen.setTransform(1, 0, 0, 1, 0, 0);', '$& window.drawn = [found.face?.[1]];') }); });
      await page.goto(`${URL_}live.html`); await page.setInputFiles('#file', at('person.mp4'));
      await waitUntil(page, () => document.querySelector('#gate').hidden, 60_000);
      await page.check('[value=ball]', { force: true }); await tab(page, 'place'); const place = (v) => page.check(`[name=where][value=${v}]`, { force: true });
      // The average colour around the tip of the nose, and at the top left of the picture, a few times over.
      const look = async () => {
        const all = []; for (let i = 0; i < 8; i++) { await page.waitForTimeout(350); all.push(await page.evaluate(() => { const [nose] = window.drawn, c = document.querySelector('#show'), g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; const mean = (x, y) => { g.drawImage(c, x - 25, y - 25, 50, 50, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); }; return nose && [mean(nose.x, nose.y), mean(60, 60)]; })); }
        assert.ok(all.every(Boolean), 'the face is followed all the time'); return [0, 1].map((k) => all.map((a) => a[k]));
      };
      const middle = (l) => [0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1]), apart = (a, b) => a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0);
      await place('own'); await page.waitForTimeout(1200); const real = await look();
      await place('disco'); await page.waitForTimeout(1800); const old = await look(); if (process.env.SHOW) await page.screenshot({ path: process.env.SHOW });
      const face = middle(real[0]), off = old[0].map((c) => apart(c, face)), room = apart(middle(real[1]), middle(old[1])); if (process.env.SHOW) console.log(face, off, room);
      assert.ok(room > 60, `the room is changed (${room})`); assert.ok(off.filter((d) => d < 110).length >= 7, `the face is still there (${off})`);
      assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'live page follows a face, takes a song and records'() {
      const [page, seen] = await open();
      await page.goto(`${URL_}live.html`);
      await page.setInputFiles('#file', at('person.mp4'));
      await waitUntil(page, () => document.querySelector('#gate').hidden || document.querySelector('#gateNote.bad'), 90_000);
      assert.ok(await page.isHidden('#gate'), await page.textContent('#gateNote'));
      await tab(page, 'face'); for (const f of ['neon', 'mirror', 'glitter', 'glasses', 'mesh']) { await page.selectOption('#fx-face', f); await page.waitForTimeout(300); }
      for (const m of ['strings', 'sparks', 'draw', 'ball', 'touch', 'trail', 'scan', 'window']) { await page.check(`[value=${m}]`, { force: true }); await page.waitForTimeout(500); }
      await tab(page, 'music'); await page.setInputFiles('#song', at('song.mp3'));
      await waitUntil(page, () => /beats per minute/.test(document.querySelector('#songNote').textContent), 30_000);
      await page.click('#record'); await page.waitForTimeout(2500); await page.click('#record');
      await page.waitForSelector('#done[open]');
      const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
      assert.match(d.suggestedFilename(), /^groovewarp-live\.(mp4|webm)$/);
      await d.saveAs(at('live.out'));
      const kinds = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', at('live.out')]).toString();
      assert.ok(/video/.test(kinds) && /audio/.test(kinds), kinds);
      assert.deepEqual(seen.errors, []);
    },
  });
  // ONLY="live|style" runs some of them.
  const only = new RegExp(process.env.ONLY || '.');
  let failed = 0;
  // One at a time: these tests share a graphics chip, and several WebGL pages at once make them flake.
  for (const [name, t] of Object.entries(tests).filter(([n]) => only.test(n))) {
    const began = Date.now();
    try { await t(); console.log(`ok  ${name} (${Math.round((Date.now() - began) / 1000)} s)`); }
    catch (e) { failed++; console.log(`not ok  ${name}\n${e.message}`); }
    finally { for (const c of browser.contexts()) await c.close().catch(() => {}); }
  }
  await browser.close(); srv.kill();
  process.exit(failed ? 1 : 0);
})();
