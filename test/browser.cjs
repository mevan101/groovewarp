// Makes real videos in Chromium. Needs Playwright and ffmpeg installed; run with: npm run build && npm run test:browser
const { chromium } = require('playwright');
const { execFileSync, spawn } = require('node:child_process');
const { mkdtempSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const dir = process.env.SHOTS || mkdtempSync(join(require('node:os').tmpdir(), 'groovewarp-'));
const at = (f) => join(dir, f);
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
const PORT = '4199', URL_ = `http://localhost:${PORT}/`;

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
  const browser = await chromium.launch();
  const open = async (opts) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, ...opts });
    const seen = { errors: [], hosts: new Set() };
    page.on('pageerror', (e) => seen.errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
    page.on('request', (r) => { if (/^http/.test(r.url())) seen.hosts.add(new URL(r.url()).host); });
    await page.route(/musicbrainz\.org|itunes\.apple\.com/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().url().includes('/artist?') ? { artists: [{ id: 'x', score: 100, name: 'Chic', country: 'US', tags: [{ name: 'disco', count: 5 }] }] }
      : r.request().url().includes('/recording?') ? { recordings: [{ title: 'Le Freak', 'first-release-date': '1978-07-01', tags: [{ name: 'disco', count: 3 }] }] } : { results: [] } }));
    await page.goto(URL_);
    await page.waitForSelector('#details dd', { state: 'attached' });
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
    return [page, seen];
  };
  const done = async (page, name) => {
    await page.click('#make');
    await page.waitForFunction(() => !document.querySelector('#result').hidden || document.querySelector('#status.bad'), null, { timeout: 100_000 });
    assert.ok(!await page.$('#status.bad'), await page.textContent('#status'));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
    await dl.saveAs(at(name));
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', at(name)]));
    const v = j.streams.find((s) => s.codec_type === 'video');
    return { size: [v.width, v.height], audio: j.streams.some((s) => s.codec_type === 'audio'), seconds: Number(j.format.duration) };
  };
  const tests = {
    async 'two clips and a song, found by name'() {
      const [page, seen] = await open();
      await page.fill('#title', 'Le Freak'); await page.fill('#artist', 'Chic'); await page.click('#lookup button');
      await page.waitForFunction(() => /1978/.test(document.querySelector('#found').textContent), null, { timeout: 20_000 });
      assert.equal(await page.inputValue('[name=scene]:checked'), 'disco-70s');
      await page.setInputFiles('#video', [at('a.mp4'), at('b.mp4')]); await page.setInputFiles('#song', at('song.mp3'));
      await page.waitForFunction(() => document.querySelectorAll('.ready').length === 2, null, { timeout: 40_000 });
      assert.ok(await page.isHidden('#noSong'));
      await page.waitForSelector('#previewWrap:not([hidden])');
      const shown = () => page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); c.drawImage(document.querySelector('#preview'), 0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].join(); });
      const src = () => page.getAttribute('#preview', 'src');
      const changed = async (act) => { const was = await src(); await act(); await page.waitForFunction((w) => { const i = document.querySelector('#preview'); return i.src !== w && i.complete && i.naturalWidth; }, was); return shown(); };
      const then = await shown(), today = await changed(() => page.click('#today'));
      assert.notEqual(then, today, 'the look changes the preview');
      assert.equal(await changed(() => page.click('#today')), then);
      await page.locator('#previewWrap').screenshot({ path: at('preview.png') });
      await page.selectOption('#shape', 'tall'); await page.fill('#seconds', '8');
      const r = await done(page, 'song.mp4');
      assert.deepEqual([r.size, r.audio], [[720, 1280], true]);
      assert.ok(Math.abs(r.seconds - 8) < 0.2, String(r.seconds));
      await page.screenshot({ path: at('desktop.png'), fullPage: true });
      assert.deepEqual([...seen.hosts].sort(), ['itunes.apple.com', `localhost:${PORT}`, 'musicbrainz.org']);
      assert.deepEqual(seen.errors, []);
    },
    async 'phone screen, HDR phone clip, no song file'() {
      const [page, seen] = await open({ viewport: { width: 375, height: 800 } });
      await page.setInputFiles('#video', at('hdr.mov'));
      await page.waitForSelector('#videoDrop.ready', { timeout: 40_000 });
      assert.ok(await page.isDisabled('#make'));
      for (let i = 0; i < 6; i++) { await page.click('#tap'); await page.waitForTimeout(430); }
      const bpm = Number(await page.inputValue('#bpm'));
      assert.ok(bpm > 90 && bpm < 145, String(bpm));
      await page.fill('#bpm', '120'); await page.fill('#seconds', '3'); await page.selectOption('#cut', '2');
      const r = await done(page, 'silent.mp4');
      assert.deepEqual([r.size, r.audio], [[720, 1280], false]);
      assert.match(await page.textContent('#facts'), /strong beat/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
      await page.screenshot({ path: at('phone.png'), fullPage: true });
      assert.deepEqual(seen.errors, []);
    },
    async 'a person is put in the scene'() {
      const [page, seen] = await open();
      await page.setInputFiles('#video', at('person.mp4'));
      await page.waitForSelector('#previewWrap:not([hidden])', { timeout: 60_000 });
      assert.equal(await page.textContent('#previewNote'), '');
      // In a tall picture the person is big: the orange shoulders are above the lower third.
      const before = await page.getAttribute('#preview', 'src');
      await page.selectOption('#shape', 'tall');
      await page.waitForFunction((w) => { const i = document.querySelector('#preview'); return i.src !== w && i.complete && i.naturalHeight > i.naturalWidth; }, before);
      const [r, , b] = await page.evaluate(() => { const i = document.querySelector('#preview'), c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); c.drawImage(i, i.naturalWidth * 0.15, i.naturalHeight * 0.53, i.naturalWidth * 0.15, i.naturalHeight * 0.06, 0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; });
      assert.ok(r > b + 60, `suit colour ${r} ${b}`);
      await page.locator('#preview').screenshot({ path: at('placed.png') });
      await page.selectOption('#shape', 'original');
      await page.fill('#bpm', '120'); await page.fill('#seconds', '3'); await page.uncheck('#reveal');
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
      await page.waitForSelector('#videoDrop.ready');
      await page.fill('#bpm', '100'); await page.fill('#seconds', '6');
      await page.click('#make');
      await page.waitForFunction(() => document.querySelector('#bar').value > 0.1, null, { timeout: 40_000 });
      await page.click('#stop');
      await page.waitForFunction(() => !document.querySelector('#make').disabled);
      assert.ok(await page.isHidden('#result') && await page.isHidden('#stop'));
    },
  };
  let failed = 0;
  await Promise.all(Object.entries(tests).map(async ([name, t]) => {
    const began = Date.now();
    try { await t(); console.log(`ok  ${name} (${Math.round((Date.now() - began) / 1000)} s)`); }
    catch (e) { failed++; console.log(`not ok  ${name}\n${e.message}`); }
  }));
  await browser.close(); srv.kill();
  process.exit(failed ? 1 : 0);
})();
