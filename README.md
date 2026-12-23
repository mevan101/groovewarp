# Groovewarp

**[Open Groovewarp](https://mevan101.github.io/groovewarp/)**

Take your video back to the time of a song. Pick a song, and Groovewarp finds the year it came out and
the scene it belonged to (disco, punk, golden-age hip-hop and so on), puts the people in your videos in a place from that time, cuts on the beat and makes it look like it was filmed back then.

- Live camera: make a window to another decade with your hands, string light between your fingers, throw sparks, draw in the air, and wear face lines or glasses of the time
- 231 music styles to pick from, from tango and qawwali to grime and amapiano
- Moves people to a disco, a diner, a ballroom or one of nine more places, with lights that change on the beat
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

The app changes the place and how the picture looks, not what people wear.
[The Colab notebook](https://colab.research.google.com/github/mevan101/groovewarp/blob/main/colab/groovewarp.ipynb)
changes clothes, hair and background on a free Google GPU, at up to 480p. Add its result to the app
afterwards. Use it only on videos of adults who agreed.

## Where things are

- `site/`: the whole website
  - `lib/eras.js`, `lib/more-scenes.js`: 185 scenes with their clothes, hair, places and crowds, and 231 music styles to pick by name
  - `lib/looks.js`: the film look for each period, as numbers
  - `lib/beats.js`: tempo and beat finding
  - `lib/song.js`: release year and genre from MusicBrainz and iTunes
  - `lib/plan.js`: which moments to use, the cuts and where people stand
  - `stage.js`: draws every picture on the graphics chip
  - `engine.js`: reads the files and saves the finished video with the browser's own video tools
  - `backdrops.js`: the twelve places, drawn in code
  - `people.js`: finds people with Google's MediaPipe
  - `live.html`, `live.js`: the live camera page
  - `tracker.js`: follows hands and faces with Google's MediaPipe; `lib/hands.js` reads hand signs
  - `effects.js`: light strings, sparks, air drawing, face lines and glasses
  - `convert.js`: turns files the browser can't read into ones it can, with ffmpeg
- `colab/groovewarp.ipynb`: the clothing change
- `docs/research.md`: market, hosting, models, licenses and what to do next

`npm test` checks the planning, beats, songs and scenes, and needs ffmpeg. `npm run build && npm run test:browser`
makes real videos in Chromium and needs Playwright.

## Limits

- Finding people works best with one to a few people fairly close to the camera. Groups further away work too but take longer, and very distant people can be cut out wrongly. Things they hold can disappear, and edges can be rough around hair and fast moves.
- The Colab notebook has not been run on real footage yet.
- Speed depends on the graphics chip. Keep the page open while it works.
- It was tested in Chromium and in WebKit, the engine Safari uses, on Linux. It has not been tested in Firefox or on a real phone yet.
- The live camera needs a fairly recent phone or computer to feel smooth, and good light helps it see hands.
- Videos are 60 seconds and 720p at most, and the song should keep a steady tempo.
- The song databases are sometimes busy, and some songs come back with a reissue date. The year can be set by hand.
- The scenes cover many countries but describe each in broad strokes.
- Before a public launch: terms, a contact address, and advice on music rights.
