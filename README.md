# Groovewarp

**[Open Groovewarp](https://mevan101.github.io/groovewarp/)**

Take your video back to the time of a song. Pick a song, and Groovewarp finds the year it came out and
the scene it belonged to (disco, punk, golden-age hip-hop and so on), cuts your videos on the beat and
makes them look like they were filmed back then.

- Free, with no account and no watermark
- Runs inside your browser, so your videos never leave your device
- Shows a moment of your own video in each period before you make anything
- Starts as today, then goes back in time on the beat, with the year in lettering of the period
- No song file? Tap the beat, save it silent, and add the song in TikTok or Instagram

## Run it on your computer

You need Node 22.9 or newer.

    npm install
    npm start

Then open http://localhost:4100.

## Put it online for free

GitHub Pages publishes it from the `main` branch: **Settings > Pages > Deploy from a branch > main, / (root)**.
Choosing **GitHub Actions** there works too. Every change to `main` is then published by itself.

The front page is `index.html`, which opens the app in `site/`. After updating a package in `package.json`,
run `npm run build` and commit `site/vendor`.

GitHub Pages is free but isn't allowed for commercial software, so move the site if you ever charge for it.

## Change the clothes too

The app changes how the picture looks, not what people wear.
[The Colab notebook](https://colab.research.google.com/github/mevan101/groovewarp/blob/main/colab/groovewarp.ipynb)
changes clothes, hair and background on a free Google GPU, at up to 480p. Add its result to the app
afterwards. Use it only on videos of adults who agreed.

## Where things are

- `site/`: the whole website
  - `lib/eras.js`: 80 scenes with their clothes, hair, places and crowds
  - `lib/looks.js`: the film look for each period
  - `lib/beats.js`: tempo and beat finding
  - `lib/song.js`: release year and genre from MusicBrainz and iTunes
  - `lib/render.js`, `lib/pipeline.js`: cutting, titles and the final video
  - `browser.js`: runs ffmpeg in the page
- `colab/groovewarp.ipynb`: the clothing change
- `docs/research.md`: market, hosting, models, licenses and what to do next

`npm test` checks the rendering with the ffmpeg on your computer. `npm run build && npm run test:browser`
makes real videos in Chromium and needs Playwright.

## Limits

- The Colab notebook has not been run on real footage yet.
- A video takes about twice its own length to make on a laptop with 4 cores, and longer on a phone. Keep the page open.
- It was tested in Chromium only, not yet in Safari, Firefox or on a real phone.
- Videos are 60 seconds and 720p at most, and the song should keep a steady tempo.
- The song databases are sometimes busy, and some songs come back with a reissue date. The year can be set by hand.
- The scenes cover many countries but describe each in broad strokes.
- Before a public launch: terms, a contact address, and advice on music rights.
