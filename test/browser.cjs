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
// What the pretend microphone hears: 120 beats a minute in a noisy room.
ff('-f', 'lavfi', '-i', "aevalsrc='0.4*exp(-30*mod(t,0.5))*sin(2*PI*110*t)+0.03*(random(0)-0.5)':s=48000:d=30", '-ac', '1', at('room.wav'));
// An official NASA portrait (public domain), moved around to stand in for a dancing person.
ff('-loop', '1', '-i', join(__dirname, 'person.jpg'), '-t', '4', '-vf', "scale=720:720,pad=1480:720:380:0:0x9a9a92,crop=1280:720:100+90*sin(t*3):0", '-r', '30', '-pix_fmt', 'yuv420p', at('person.mp4'));
writeFileSync(at('bad.mp4'), 'not a video');

(async () => {
  const srv = spawn('node', ['scripts/serve.js'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => srv.stdout.once('data', r));
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${at('room.wav')}`] });
  // The stand-in for a person is a photo of someone real, so that one is never dressed up: those tests start with everything off.
  const BARE = { body: 'none', head: 'none', eyes: 'none', neck: 'none', ear: 'none', lip: 'none', colour: '' };
  const open = async (opts, wear = BARE) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, ...opts });
    await page.addInitScript((w) => { if (sessionStorage.begun) return; sessionStorage.begun = 1; localStorage.setItem('project', JSON.stringify({ wear: [w] })); localStorage.setItem('live-wear', JSON.stringify([w])); }, wear);
    const seen = { errors: [], hosts: new Set() };
    page.on('pageerror', (e) => seen.errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/^(INFO: |[IW]\d{4} )/.test(m.text()) && seen.errors.push(m.text()));
    page.on('console', (m) => /Too many active WebGL/.test(m.text()) && seen.errors.push(m.text()));
    page.on('request', (r) => { if (/^http/.test(r.url())) seen.hosts.add(new URL(r.url()).host); });
    await page.route(/musicbrainz\.org|itunes\.apple\.com/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().url().includes('/artist?') ? { artists: [{ id: 'x', score: 100, name: 'Chic', country: 'US', tags: [{ name: 'disco', count: 5 }] }] }
      : r.request().url().includes('/recording?') ? { recordings: [{ title: 'Le Freak', 'first-release-date': '1978-07-01', tags: [{ name: 'disco', count: 3 }] }] } : { results: [] } }));
    await page.goto(URL_);
    await page.waitForSelector('#details dd', { state: 'attached' });
    await page.waitForFunction(() => !document.querySelector('.wait')); // the dancer is up
    return [page, seen];
  };
  const tab = (page, name) => page.click(`#tab-${name}`), slide = (page, id, v) => page.$eval(id, (e, v) => { e.value = v; e.oninput(); }, v), shape = async (page, v) => { await tab(page, 'video'); await page.check(`[name=shape][value=${v}]`, { force: true }); };
  const source = async (page, v) => { await tab(page, 'music'); await page.check(`[name=source][value=${v}]`, { force: true }); };
  const monitor = (page) => page.waitForFunction(() => document.querySelector('#videoDrop.ready') && !document.querySelector('.wait'), null, { timeout: 40_000 });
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
    await page.waitForFunction(() => document.querySelector('#result').open || document.querySelector('#status.bad'), null, { timeout: 100_000 });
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
      await page.waitForFunction(() => /1978/.test(document.querySelector('#found').textContent), null, { timeout: 20_000 });
      assert.equal(await page.inputValue('[name=scene]:checked'), 'disco-70s');
      await page.setInputFiles('#video', [at('a.mp4'), at('b.mp4')]); await page.setInputFiles('#song', at('song.mp3'));
      await page.waitForFunction(() => document.querySelectorAll('.ready').length === 2, null, { timeout: 40_000 });
      await monitor(page);
      const shot = (name) => process.env.SHOTS && page.locator('#preview').screenshot({ path: at(name) });
      const then = await settled(page); await shot('then.png'); await page.click('#today'); const now = await settled(page, then); await page.click('#today'); const again = await settled(page, now); await shot('again.png');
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
      await page.waitForSelector('#videoDrop.ready', { state: 'attached', timeout: 60_000 }); // this browser can't read HEVC, so this also tests converting
      await monitor(page);
      await source(page, 'tap'); assert.ok(await page.isDisabled('#make')); assert.ok(await page.isDisabled('#play'));
      for (let i = 0; i < 6; i++) { await page.click('#tap'); await page.waitForTimeout(430); }
      const bpm = Number(await page.inputValue('#bpm'));
      assert.ok(bpm > 90 && bpm < 145, String(bpm));
      await page.fill('#bpm', '120'); await tab(page, 'video'); await slide(page, '#seconds', 3); await page.selectOption('#cut', '2');
      const r = await done(page, 'silent.mp4');
      assert.deepEqual([r.size, r.audio], [[720, 1280], false]);
      assert.match(await page.textContent('#facts'), /strong beat/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
      await page.screenshot({ path: at('phone.png'), fullPage: true });
      assert.deepEqual(seen.errors, []);
    },
    async 'their own room can stay, and changes to the time'() {
      const [page, seen] = await open(); await page.setInputFiles('#video', at('person.mp4')); await monitor(page); await tab(page, 'title'); await page.selectOption('#fx-titleKind', 'none');
      // The same corner of the room: as it was filmed, in the new place, and with the room itself changed.
      // Read over a few moments, as one of them can fall in a cut or a flash.
      const usual = async (...at) => { const all = []; for (let k = 0; k < 9; k++) { all.push(await shown(page, ...at)); await page.waitForTimeout(350); } return [0, 1, 2].map((k) => all.map((c) => c[k]).sort((a, b) => a - b)[4]); };
      const corner = () => usual(0.12, 0.2, 0.12), face = () => usual(0.5, 0.4, 0.04); await tab(page, 'scene'); await page.selectOption('#fx-keep', 'mine');
      await page.waitForTimeout(6000); const changed = await corner(), me = await face(); await page.check('[name=where][value=own]', { force: true }); await page.waitForTimeout(1500); const filmed = await corner();
      assert.ok(changed.reduce((n, v, i) => n + Math.abs(v - filmed[i]), 0) > 90, `the wall changes: ${filmed} ${changed}`); assert.ok(me[0] > 60, `the person stays: ${me}`);
      await page.check('[name=where][value=scene]', { force: true }); await source(page, 'tap'); await page.fill('#bpm', '120'); await tab(page, 'video'); await slide(page, '#seconds', 1); await page.uncheck('#reveal');
      const r = await done(page, 'room.mp4'); assert.deepEqual(r.size, [1280, 720]); assert.deepEqual(seen.errors, []);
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
      await page.waitForSelector('#videoDrop.ready', { state: 'attached', timeout: 40_000 });
      await source(page, 'tap'); await page.fill('#bpm', '100'); await tab(page, 'video'); await slide(page, '#seconds', 6);
      await page.click('#make');
      await page.waitForFunction(() => document.querySelector('#bar').value > 0.1, null, { timeout: 40_000 });
      await page.click('#stop');
      await page.waitForFunction(() => !document.querySelector('#make').disabled);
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
      const [page, seen] = await open(); await source(page, 'track');
      await page.fill('#trackFind', 'bluegrass'); assert.equal(await page.locator('#tracks button').count(), 1);
      await page.click('#tracks button');
      await page.waitForFunction(() => /Still Pickin/.test(document.querySelector('#nowPlaying').textContent), null, { timeout: 20_000 });
      assert.equal(await page.textContent('#play'), 'Stop'); assert.equal(await page.inputValue('#year'), '1974');
      await page.click('#play'); assert.equal(await page.textContent('#play'), 'Play');
      await page.setInputFiles('#video', at('b.mp4')); await monitor(page);
      await tab(page, 'video'); await slide(page, '#seconds', 2); await page.uncheck('#reveal');
      const r = await done(page, 'track.mp4'); assert.ok(r.audio);
      assert.match(await page.textContent('#credit'), /Still Pickin by Kevin MacLeod, public domain/);
      assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'a hit from 1922 is the real record, and plays right away on both pages'() {
      const [page, seen] = await open(); const pick = async () => { await page.fill('#from-hit input[type=search]', 'carolina in the morning'); await page.waitForFunction(() => document.querySelectorAll('#from-hit .tracks button').length === 1); await page.click('#from-hit .tracks button'); await page.click('.hit button:has-text("Play the real record here")'); };
      await pick(); await page.waitForFunction(() => /Carolina in the Morning by Van and Schenck/.test(document.querySelector('#nowPlaying').textContent), null, { timeout: 20_000 });
      assert.equal(await page.textContent('#play'), 'Stop'); assert.equal(await page.inputValue('#year'), '1922'); assert.ok(await page.isVisible('#tracks')); await page.click('#play');
      await page.goto(`${URL_}live.html`); await page.setInputFiles('#file', at('person.mp4')); await page.waitForFunction(() => document.querySelector('#gate').hidden, null, { timeout: 60_000 });
      await tab(page, 'music'); await pick(); await page.waitForFunction(() => /Playing Carolina in the Morning by Van and Schenck, \d+ beats/.test(document.querySelector('#songNote').textContent), null, { timeout: 30_000 });
      assert.equal(await page.inputValue('#track'), 'carolina'); assert.match(await page.inputValue('#era'), /20s$/); assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'a tap before the page is ready is not lost'() {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      await page.route('**/app.js', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
      await page.goto(URL_, { waitUntil: 'commit' }); await page.waitForSelector('#play');
      assert.ok(await page.isDisabled('#play') && await page.isDisabled('#video'));
      await page.click('#play'); // waits until it can be pressed
      await page.waitForFunction(() => document.querySelector('#play').textContent === 'Stop' && !/Loading/.test(document.querySelector('#nowPlaying').textContent), null, { timeout: 20_000 });
      assert.ok(await page.isEnabled('#video'));
    },
    async 'every control and every place draws something'() {
      const [page, seen] = await open(); await shape(page, 'wide');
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
      await page.route('**/look.js', async (r) => { const x = await r.fetch(), s = await x.text(), t = s.replace('data = onlyPeople(mask, edges)', 'data = onlyPeople(mask, edges).fill(0)'); assert.notEqual(s, t); await r.fulfill({ response: x, body: t }); });
      await page.route('**/live.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('pen.setTransform(1, 0, 0, 1, 0, 0);', '$& window.drawn = [found.face?.[1]];') }); });
      await page.goto(`${URL_}live.html`); await page.setInputFiles('#file', at('person.mp4'));
      await page.waitForFunction(() => document.querySelector('#gate').hidden, null, { timeout: 60_000 });
      await page.waitForFunction(() => window.drawn?.[0], null, { timeout: 60_000 }); await page.check('[value=ball]', { force: true }); await tab(page, 'place'); const place = (v) => page.check(`[name=where][value=${v}]`, { force: true });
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
    async 'where somebody stood a moment ago, the changed room carries on'() {
      const [page, seen] = await open(); await page.goto(`${URL_}live.html`);
      const off = await page.evaluate(async () => {
        const { Stage } = await import('./stage.js'), { Makeover } = await import('./makeover.js'), R = await import('./lib/room.js'), B = await import('./backdrops.js'), { DEFAULTS } = await import('./lib/settings.js');
        const W = 960, H = 540, n = 'disco', C = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), pl = await B.getPlace(n, 1024, 576), still = R.between(R.STILL, R.STILL, W / H), lines = R.LINES[n], shots = [];
        // A light wall with a grey sofa below, and somebody in black at x.
        const picture = (x) => { const c = C(W, H), g = c.getContext('2d'); g.fillStyle = '#d8d2c8'; g.fillRect(0, 0, W, H); g.fillStyle = '#8a8a90'; g.fillRect(0, 380, W, 160); if (x != null) { g.fillStyle = '#151515'; g.fillRect(x, 130, 200, 410); } return c; };
        const mask = (x) => { const c = C(256, 144), g = c.getContext('2d'); g.fillStyle = '#f00'; g.fillRect((x / W) * 256, (130 / H) * 144, (200 / W) * 256, 144); return c; };
        const map = (x) => { const w = 64, h = 36, kinds = new Uint8Array(w * h * 8); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const px = ((i + 0.5) / w) * W, py = ((j + 0.5) / h) * H; if (x != null && px > x - 8 && px < x + 208 && py > 122) continue; kinds[(j * w + i) * 8 + (py > 380 ? 4 : 0)] = 255; } return { w, h, kinds }; };
        for (const before of [null, 260]) {
          const st = new Stage(C(W, H)); st.size(W, H); st.makeover = new Makeover(st); st.place(n, (b) => pl.draw(1024, 576, b));
          st.makeover.learn(map(null), picture(null), still, 0); if (before != null) for (let i = 0; i < 3; i++) st.makeover.learn(map(before), picture(before), still, 0.45);
          st.picture(picture(390)); st.people(mask(390), false); st.makeover.known = 1;
          st.draw({ frameSize: [W, H], box: { x: 0, y: 0, w: W, h: H }, cut: 1, firm: 0.5, fx: { ...DEFAULTS, frame: 'none', grain: 0 }, look: null, drawn: 0, pulse: 0.5, room: { to: R.between(R.STILL, R.STILL, W / H), map: still, lines, lamp: [1, 0.6, 0.8], deep: [0.1, 0, 0.2], amount: 1 } });
          const c = C(40, 40), g = c.getContext('2d'); g.drawImage(st.canvas, 270, 140, 90, 390, 0, 0, 40, 40); shots.push(g.getImageData(0, 0, 40, 40).data); st.free();
        }
        return shots[0].reduce((s, v, i) => s + Math.abs(v - shots[1][i]), 0) / 4800;
      });
      if (process.env.SHOW) console.log(off);
      assert.ok(off < 6, `the old spot differs by ${off}`); assert.deepEqual(seen.errors, []);
    },
    async 'stepping through, full screen and every hand power, without hands'() {
      const [page, seen] = await open();
      await page.goto(`${URL_}live.html`); await page.setInputFiles('#file', at('person.mp4'));
      await page.waitForFunction(() => document.querySelector('#gate').hidden, null, { timeout: 60_000 });
      const step = page.locator('#step'); assert.equal(await step.textContent(), 'Step through'); await step.click(); assert.equal(await step.textContent(), 'Back to today');
      await page.keyboard.press('f'); await page.waitForFunction(() => document.body.classList.contains('full') || document.fullscreenElement); assert.equal(await page.textContent('#full'), 'Smaller');
      await page.evaluate(() => document.querySelector('#full').click()); await page.waitForFunction(() => !document.body.classList.contains('full') && !document.fullscreenElement);
      await step.click(); assert.equal(await step.textContent(), 'Step through');
      // Time world: dragging moves the place behind people, and the button puts it back.
      await page.check('[value=world]', { force: true }); assert.equal(await step.textContent(), 'Reset view'); const top = () => page.evaluate(() => { const c = document.querySelector('#show'), g = Object.assign(document.createElement('canvas'), { width: 16, height: 6 }).getContext('2d'); g.drawImage(c, 0, 0, c.width, c.height * 0.3, 0, 0, 16, 6); return [...g.getImageData(0, 0, 16, 6).data]; }), far = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
      await page.waitForTimeout(2500); const still = await top(), box = await page.locator('#show').boundingBox(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.7, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(1500); const moved = far(still, await top()); assert.ok(moved > 6, `the world moves (${moved})`);
      await step.click(); await page.waitForTimeout(300);
      for (const m of ['web', 'fire', 'bolt', 'magic', 'comic', 'hero']) { await page.check(`[value=${m}]`, { force: true }); assert.equal(await step.isVisible(), m === 'hero'); await page.waitForTimeout(300); }
      await step.click(); assert.equal(await step.textContent(), 'Change back'); assert.ok(await page.isVisible('[data-group=hero] select'));
      await page.click('#checking summary'); await page.waitForFunction(() => /Hands.*Face.*Light.*Speed.*Your room/.test(document.querySelector('#check').textContent), null, { timeout: 8000 }); assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'a hit: its year and place, its beat heard in the room, and a silent video for the real song'() {
      const [page, seen] = await open({ permissions: ['microphone'] });
      await page.waitForSelector('#from-hit .tracks button'); const few = await page.locator('#from-hit .tracks button').count(); assert.ok(few > 4 && few < 12, String(few)); await page.click('#from-hit button:has-text("Show all")'); assert.ok(await page.locator('#from-hit .tracks button').count() > 20);
      await page.fill('#from-hit input[type=search]', 'waterloo abba'); await page.waitForFunction(() => document.querySelectorAll('#from-hit .tracks button').length === 1); await page.click('#from-hit .tracks button');
      assert.equal(await page.textContent('#yearOut'), '1974'); assert.match(await page.textContent('.hit'), /Waterloo.*ABBA/s); assert.ok(await page.isDisabled('#play'));
      for (const a of await page.$$eval('.hit a', (l) => l.map((x) => [x.target, x.rel]))) assert.deepEqual(a, ['_blank', 'noopener noreferrer']);
      await page.click('.hit button:has-text("Listen for the beat")'); await page.waitForFunction(() => /Got it/.test(document.querySelector('.hit .note').textContent), null, { timeout: 40_000 }); await page.waitForFunction(() => /^Listen/.test(document.querySelector('.hit button').textContent), null, { timeout: 15_000 });
      const bpm = Number(await page.inputValue('#bpm')); assert.ok(Math.abs(bpm - 120) < 2, String(bpm));
      // Undo, redo and coming back later all remember it.
      await page.waitForTimeout(700); while (await page.isVisible('.hit')) await page.click('#undo'); assert.ok(await page.isEnabled('#play')); while (await page.isEnabled('#redo')) await page.click('#redo'); assert.match(await page.textContent('.hit'), /Waterloo/);
      await page.waitForTimeout(700); await page.reload(); await page.waitForSelector('.hit h2'); assert.equal(await page.textContent('#yearOut'), '1974'); assert.ok(Math.abs(Number(await page.inputValue('#bpm')) - 120) < 2); await page.waitForFunction(() => !document.querySelector('.wait'));
      await page.setInputFiles('#video', at('b.mp4')); await monitor(page); await tab(page, 'video'); await slide(page, '#seconds', 2);
      const r = await done(page, 'hit.mp4'); assert.equal(r.audio, false); assert.match(await page.textContent('#facts'), /add “Waterloo” by ABBA in TikTok or Instagram/); await page.click('#again');
      // Going for free music instead brings the sound back.
      await tab(page, 'music'); await page.click('.hit button:has-text("Use free music")'); assert.ok(await page.isVisible('#tracks')); assert.ok(!await page.isDisabled('#play'));
      // Live, the same song moves the room to its year, and the beat is followed.
      await page.goto(`${URL_}live.html`); await page.setInputFiles('#file', at('person.mp4')); await page.waitForFunction(() => document.querySelector('#gate').hidden, null, { timeout: 60_000 });
      await tab(page, 'music'); await page.fill('#from-hit input[type=search]', 'waterloo abba'); await page.waitForFunction(() => document.querySelectorAll('#from-hit .tracks button').length === 1); await page.click('#from-hit .tracks button');
      assert.match(await page.inputValue('#era'), /70s$/); await page.click('.hit button:has-text("Listen for the beat")'); await page.waitForFunction(() => /1[12]\d beats per minute/.test(document.querySelector('.hit .note').textContent), null, { timeout: 60_000 });
      await page.click('.hit button:has-text("Stop listening")'); assert.deepEqual([...seen.hosts], [`localhost:${PORT}`]); assert.deepEqual(seen.errors, []);
    },
    async 'live page follows a face, takes a song and records'() {
      const [page, seen] = await open();
      await page.goto(`${URL_}live.html`);
      await page.setInputFiles('#file', at('person.mp4'));
      await page.waitForFunction(() => document.querySelector('#gate').hidden || document.querySelector('#gateNote.bad'), null, { timeout: 45_000 });
      assert.ok(await page.isHidden('#gate'), await page.textContent('#gateNote'));
      // Whoever picks clothes sees them, also while the time window is closed. The grey studio wall makes way for the disco.
      const wall = () => page.evaluate(() => { const i = document.querySelector('#show'), g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); g.drawImage(i, i.width * 0.02, i.height * 0.3, i.width * 0.06, i.height * 0.2, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).reduce((a, b) => a + b) / 3; });
      let plain, past; for (let n = 0; n < 20 && !((plain = await wall()) > 90); n++) await page.waitForTimeout(400); await tab(page, 'clothes'); for (let n = 0; n < 20 && !(plain - (past = await wall()) > 40); n++) await page.waitForTimeout(400); assert.ok(plain - past > 40, `the past shows while picking: ${plain} ${past}`);
      await tab(page, 'face'); for (const f of ['neon', 'mirror', 'glitter', 'mesh']) { await page.selectOption('#fx-face', f); await page.waitForTimeout(300); }
      for (const m of ['strings', 'sparks', 'draw', 'ball', 'touch', 'trail', 'scan', 'window']) { await page.check(`[value=${m}]`, { force: true }); await page.waitForTimeout(500); }
      await tab(page, 'music'); await page.setInputFiles('#song', at('song.mp3'));
      await page.waitForFunction(() => /beats per minute/.test(document.querySelector('#songNote').textContent), null, { timeout: 30_000 });
      await page.click('#record'); await page.waitForTimeout(4000); await page.click('#record');
      await page.waitForSelector('#done[open]');
      const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
      assert.match(d.suggestedFilename(), /^groovewarp-live\.(mp4|webm)$/);
      await d.saveAs(at('live.out'));
      const kinds = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', at('live.out')]).toString();
      assert.ok(/video/.test(kinds) && /audio/.test(kinds), kinds);
      // The recording can go straight on to the video maker.
      await Promise.all([page.waitForURL(/\/$/), page.click('#edit')]); await page.waitForSelector('#clips button', { timeout: 40_000 }).catch(async (e) => { throw new Error(`${await page.textContent('#dropNote')} ${e.message}`); });
      assert.match(await page.textContent('#clips button'), /^0:0[2-5]$/);
      assert.deepEqual(seen.errors, []);
    },
  });
  Object.assign(tests, {
    async 'clips and photos can be trimmed, moved, doubled and removed'() {
      const [page, seen] = await open(); ff('-f', 'lavfi', '-i', 'color=c=0x3366cc:s=900x600', '-frames:v', '1', at('photo.png'));
      await page.setInputFiles('#video', [at('a.mp4'), at('photo.png')]); await page.waitForFunction(() => document.querySelectorAll('#clips button').length === 2, null, { timeout: 30_000 }); await monitor(page);
      const names = () => page.$$eval('#clips button', (l) => l.map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`));
      assert.deepEqual(await names(), ['0:06*', 'Photo']);
      await tab(page, 'clips'); await slide(page, '#trimFrom', 2); await slide(page, '#trimTo', 5);
      assert.match(await page.textContent('#trimOut'), /2\.0 to 5\.0 of 6\.0/); await page.waitForFunction(() => document.querySelector('#clips button').textContent === '0:03');
      await page.click('#later'); assert.deepEqual(await names(), ['Photo', '0:03*']); assert.ok(await page.isDisabled('#later'));
      await page.click('#twice'); assert.deepEqual(await names(), ['Photo', '0:03', '0:03*']);
      await page.click('#remove'); await page.click('#remove'); assert.deepEqual(await names(), ['Photo*']); assert.ok(await page.isHidden('#trim'));
      await page.setInputFiles('#video', at('b.mp4')); await page.waitForFunction(() => document.querySelectorAll('#clips button').length === 2, null, { timeout: 30_000 }); // added, not swapped
      await tab(page, 'video'); await slide(page, '#seconds', 3); await page.uncheck('#reveal'); await page.selectOption('#cut', '2'); await tab(page, 'title'); await page.fill('#fx-words', 'We were young\nWe were loud');
      const r = await done(page, 'mixed.mp4'); assert.deepEqual([r.size, r.audio], [[1080, 720], true]); assert.match(await page.textContent('#facts'), /shots cut to the beat/);
      assert.deepEqual(seen.errors, []);
    },
    async 'clothes sit on every face, and each person can wear something else'() {
      const [page, seen] = await open({}, { ...BARE });
      // Two made-up faces in place of the tracker: the reference head the clothes were made on, and nobody real.
      await page.route('**/studio.js', async (r) => r.fulfill({ contentType: 'text/javascript', body: `import { readFace } from './lib/pose.js';
        export async function openStudio() {
          const face = readFace(await (await fetch(new URL('./wardrobe/face.bin', import.meta.url))).arrayBuffer()), N = ${Number(/OUT = (\d+)/.exec(require('node:fs').readFileSync(join(__dirname, '../site/studio.js'), 'utf8'))[1])};
          return async (picture) => { const k = picture.width / 640, person = new Uint8ClampedArray(N * N); for (let y = Math.floor(N * .3); y < N; y++) for (const x of [.15, .65]) person.fill(255, y * N + Math.floor(x * N), y * N + Math.floor((x + .2) * N));
            return { mask: { w: N, h: N, person, worn: new Uint8ClampedArray(N * N) }, faces: [160, 480].map((x) => face.points.map((p) => ({ x: (x + p[0] * 5) * k, y: (210 - p[1] * 5) * k, z: -p[2] * 5 * k }))) }; };
        }` }));
      ff('-f', 'lavfi', '-i', 'color=c=0xccbbaa:s=1280x720', '-frames:v', '1', at('plain.png'));
      await page.setInputFiles('#video', at('plain.png')); await monitor(page); await tab(page, 'scene'); await page.check('[name=where][value=own]', { force: true }); await tab(page, 'title'); await page.selectOption('#fx-titleKind', 'none');
      await tab(page, 'effects'); await page.selectOption('#fx-beat', 'none').catch(() => {}); await tab(page, 'wardrobe'); assert.equal(await page.locator('#who label').count(), 3);
      const heads = async () => { await page.waitForTimeout(900); const l = []; for (const x of [0.25, 0.75]) l.push((await shown(page, x, 0.29, 0.07)).slice(0, 3).reduce((a, b) => a + b)); return l; };
      const bare = await heads(), wear = (id) => page.check(`[name=wear-head][value=${id}]`, { force: true });
      await wear('tophat'); const both = await heads(); assert.ok(bare.every((v, i) => v - both[i] > 100), `a dark hat on both: ${bare} ${both}`);
      await page.check('[name=who][value="1"]', { force: true }); await wear('none'); const one = await heads(); assert.equal(one.filter((v, i) => bare[i] - v > 100).length, 1, `on one of them: ${bare} ${one}`);
      await page.click('#undo'); const back = await heads(); if (process.env.SHOTS) await page.screenshot({ path: at('wear.png') }); assert.ok(bare.every((v, i) => v - back[i] > 100), `undone: ${bare} ${both} ${one} ${back}`);
      await page.click('#shuffle'); assert.deepEqual(seen.errors, []);
    },
    async 'undo, redo, a surprise, and carrying on after coming back'() {
      const [page, seen] = await open(), now = () => page.evaluate(() => [document.querySelector('#year').value, document.querySelector('[name=scene]:checked').value, document.querySelector('#fx-extra').value]);
      const pause = () => page.waitForTimeout(700); await pause(); const first = await now();
      await tab(page, 'effects'); await page.selectOption('#fx-extra', 'snow'); await pause(); const snow = await now();
      await page.click('#surprise'); await pause(); const other = await now(); assert.notEqual(other[1], snow[1]);
      await page.click('#undo'); assert.deepEqual(await now(), snow); await page.keyboard.press('Control+z'); assert.deepEqual(await now(), first); assert.ok(await page.isDisabled('#undo'));
      await page.click('#redo'); await page.click('#redo'); assert.deepEqual(await now(), other); await pause();
      await page.reload(); await page.waitForFunction(() => document.querySelector('[name=scene]:checked')); assert.deepEqual(await now(), other);
      assert.deepEqual(seen.errors, []);
    },
    async 'a camera that starts with a dark picture still sees the person in the next one'() {
      const page = await browser.newPage(); await page.goto(`${URL_}live.html`);
      await page.route('**/who.jpg', (r) => r.fulfill({ path: `${__dirname}/person.jpg` }));
      const kept = await page.evaluate(async () => {
        const { openEyes } = await import('./look.js'), eyes = await openEyes({ delegate: 'CPU' }), i = new Image(); i.src = 'who.jpg'; await i.decode();
        const c = new OffscreenCanvas(640, 640), g = c.getContext('2d'); g.fillRect(0, 0, 640, 640); await eyes(c, true);
        g.drawImage(i, 0, 0, 640, 640); const { mask, dark } = await eyes(c, true); return [mask.data.reduce((a, b) => a + b, 0) / mask.data.length / 255, dark];
      });
      assert.ok(kept[0] > 0.2 && kept[1] === 0, `seen right away: ${kept}`); await page.close();
    },
    async 'after the graphics are taken away both pages go on, and the camera can be turned off'() {
      // Phones do this when somebody switches apps.
      const watchGl = () => { window.graphics = []; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { const g = get.call(this, t, ...a); if (g && t === 'webgl2' && !window.graphics.includes(g)) window.graphics.push(g); return g; }; };
      const lose = (page) => page.evaluate(() => { const n = window.graphics.length; window.graphics.forEach((g) => g.getExtension('WEBGL_lose_context')?.loseContext()); return n; }), light = (page, id) => page.evaluate((id) => { const g = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d'); g.drawImage(document.querySelector(id), 0, 0, 16, 16); return g.getImageData(0, 0, 16, 16).data.filter((_, i) => i % 4 < 3).reduce((a, b) => a + b, 0) / 768; }, id);
      const page = await browser.newPage({ viewport: { width: 390, height: 800 } }); await page.addInitScript(watchGl); await page.addInitScript((w) => localStorage.setItem('live-wear', JSON.stringify([w])), BARE);
      await page.goto(URL_); await page.waitForFunction(() => window.graphics.length); await page.waitForTimeout(2500); assert.ok(await light(page, '#preview') > 20); const had = await lose(page); await page.waitForFunction((n) => window.graphics.length > n, had, { timeout: 15_000 }); await page.waitForTimeout(2500); assert.ok(await light(page, '#preview') > 20, 'the preview shows the place again');
      await page.goto(`${URL_}live.html`); await page.click('#camera'); await page.waitForSelector('#step:not([hidden])', { timeout: 60_000 }); await page.waitForTimeout(1500); const n = await lose(page); await page.waitForFunction((n) => window.graphics.length > n, n, { timeout: 15_000 });
      // On a phone the picture stays in sight while something is picked.
      await page.click('#tab-look'); await page.waitForTimeout(600); const box = await page.locator('#screen').boundingBox(); assert.ok(Math.abs(box.y) < 3 && box.height < 400, JSON.stringify(box));
      await page.click('#off'); assert.ok(await page.isVisible('#gate')); assert.ok(await page.isDisabled('#record')); assert.ok(!await page.isVisible('#step'));
      await page.click('#camera'); await page.waitForSelector('#step:not([hidden])', { timeout: 20_000 }); await page.close();
    },
    async 'on a phone, a tab brings its controls into view under the picture'() {
      const [page] = await open({ viewport: { width: 390, height: 760 } });
      for (const id of ['wardrobe', 'effects', 'title', 'clips', 'video', 'music']) {
        await tab(page, id); const where = () => page.evaluate((id) => { const p = document.querySelector(`#page-${id}`).getBoundingClientRect(), s = document.querySelector('#previewWrap').getBoundingClientRect(), t = document.querySelector('#tabs').getBoundingClientRect(), g = document.querySelector('.go').getBoundingClientRect(); return [Math.round(s.top), Math.round(t.top - s.bottom), Math.round(p.top - t.bottom), Math.round(g.top - t.bottom)]; }, id);
        const fits = (v) => Math.abs(v[0]) < 3 && Math.abs(v[1]) < 3 && Math.abs(v[2]) < 30 && v[3] > 250; let see; for (let n = 0; n < 12 && !fits(see = await where()); n++) await page.waitForTimeout(300); // it slides there
        assert.ok(fits(see), `${id}: ${see}`);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    },
  });
  // ONLY="live|style" runs some of them.
  const only = new RegExp(process.env.ONLY || '.');
  let failed = 0;
  await Promise.all(Object.entries(tests).filter(([n]) => only.test(n)).map(async ([name, t]) => {
    const began = Date.now();
    try { await t(); console.log(`ok  ${name} (${Math.round((Date.now() - began) / 1000)} s)`); }
    catch (e) { failed++; console.log(`not ok  ${name}\n${e.message}`); }
  }));
  await browser.close(); srv.kill();
  process.exit(failed ? 1 : 0);
})();
