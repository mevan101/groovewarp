# Groovewarp

**[Open Groovewarp](https://mevan101.github.io/groovewarp/)**

Take your videos and photos back to the time of a song. Pick a song, and Groovewarp finds the year it came out and
the scene it belonged to (disco, punk, golden-age hip-hop and so on), dresses the people for it, puts them in a place from that time, cuts on the beat and makes it look like it was filmed back then.

- 31 outfits from the 1920s to today, from pinstripe suits and beaded dresses to disco shirts, sequins, acid-wash denim and velour. The new cloth is drawn over the clothes people were filmed in and keeps their folds and light
- Hats, glasses, jewellery and moustaches to go with them, as 3D models that follow every face. Each person can wear something else
- People stay in the room they were filmed in if a table cuts them off, and the room itself changes to the time. Or ask for that with any clip
- Over 6,300 hits from 1920 to 2024 to pick by year, song or singer, with 30 or more for every year, 40 or more since 1946 and 50 or more since 1956. A hit sets the year and the scene, the page hears its beat while you play it, and you add the real song in TikTok or Instagram. No recording is copied
- 81 free tracks from the 1920s to today are built in, all public domain, CC0 or free with credit. Among them are 31 real hits from 1920 to 1925, by Bessie Smith, Fanny Brice, Paul Whiteman, George Gershwin and others, which are old enough to be free in the United States. You can also use your own song
- 24 places, from a jazz cellar to a festival, each a 3D set built for this site, with lights that change on the beat. Or use your own picture
- 185 scenes and 231 music styles to pick from, from tango and qawwali to grime and amapiano
- Clips and photos together, in any order, each trimmed, doubled or removed
- Lyrics or captions that appear word by word on the beat
- One-tap styles, each shown on your own picture, and controls for people, film look, beat effects, things in the air, frames, cuts and titles
- Undo, redo, a button that surprises you, and settings that are still there after closing the page
- The year can stand behind the people
- Live camera that changes your own room instead of hiding it: the walls, floor and ceiling become the place, your furniture and lamps stay in its light, and it all stays put when the camera moves
- 14 things for your hands to do live: step through a window to another decade, shoot webs, throw fire, call down lightning, hold up circles of light, turn into a rock giant, ice, gold, light or stars, punch in a comic book, and more
- The live camera can follow the beat of any music playing in the room. The sound is measured on the device and never saved
- A live recording can go straight on to the editor
- Tall, square or wide, in 720p or 1080p
- Free, with no account and no watermark
- Runs inside your browser, so your videos never leave your device
- Plays a moment of your own video in the scene, with the music, before you make anything
- Starts as today, then goes back in time on the beat, with the year in lettering of the period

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

## Whole outfits

The site gives clothes new cloth, but not a new shape: a T-shirt becomes a short-sleeved suit, trousers stay trousers, and hair
stays as it is. No free model that changes those well runs inside a browser yet.
[The Colab notebook](https://colab.research.google.com/github/mevan101/groovewarp/blob/main/colab/groovewarp.ipynb)
redraws clothes, hair and background on a free Google GPU, at up to 480p. Add its result to the app
afterwards. Use it only on videos of adults who agreed.

## Where things are

- `site/`: the whole website
  - `lib/eras.js`, `lib/more-scenes.js`: 185 scenes with their clothes, hair, places and crowds, and 231 music styles to pick by name
  - `lib/looks.js`: the film look for each period, as numbers
  - `lib/beats.js`: tempo and beat finding, in files and in live sound
  - `lib/hits.js`, `lib/hit-list.js`, `hit-picker.js`: the hits of each year (titles, singers and years only) and the panel that shows them
  - `ear.js`, `ear-worklet.js`, `ear-worker.js`: hear the beat of music in the room through the microphone
  - `lib/song.js`: release year and genre from MusicBrainz and iTunes
  - `lib/plan.js`: which moments to use, the cuts and where people stand
  - `lib/settings.js`: every control and ready-made style, in one list
  - `lib/music.js`, `music/`: the free tracks; `music/CREDITS.md` has their makers and licences
  - `stage.js`: draws every picture on the graphics chip
  - `engine.js`: reads the files and saves the finished video with the browser's own video tools
  - `backdrops.js`, `places/`: the 24 places, and which scene each one suits
  - `controls.js`, `player.js`: the sliders and tabs, and the music player
  - `studio.js`: finds people and faces in clips and photos with Google's MediaPipe, and keeps their outlines steady
  - `tailor.js`, `lib/body.js`: where everybody's body is, and the cloth that is drawn on it
  - `dress.js`, `lib/pose.js`, `lib/wardrobe.js`, `wardrobe/`: how a face is turned, what was worn when, and the 3D models that are drawn on it
  - `title.js`: the lettering of each time, captions and frames
  - `take.js`: hands a live recording to the editor
  - `live.html`, `live.js`: the live camera page
  - `tracker.js`, `look.js`, `look-worker.js`, `models/`: follow hands, the face and people with Google's MediaPipe, beside the page; `lib/hands.js` keeps them steady and reads hand signs
  - `effects.js`, `powers.js`: everything drawn on hands and faces
  - `makeover.js`, `room-finder.js`, `lib/room.js`: change the visitor's own room, find its walls and furniture, and follow how the camera moves
  - `convert.js`: turns files the browser can't read into ones it can, with ffmpeg
- `sets/`: the 3D sets, the wardrobe and the dancer as Python code for Blender, and how to render them again
- `colab/groovewarp.ipynb`: the clothing change
- `docs/research.md`: market, hosting, models, licenses and what to do next

`npm test` checks the planning, beats, songs and scenes, and needs ffmpeg. `npm run build && npm run test:browser`
makes real videos in Chromium and needs Playwright.

## Limits

- Finding people works best with one to a few people fairly close to the camera. Groups further away work too but take longer, and very distant people can be cut out wrongly. Things they hold can disappear, and edges can be rough around hair and fast moves.
- New cloth keeps the shape of what people wear, such as short sleeves on a suit. Skin-coloured clothes can be missed, and a big print on a shirt can shine through a little. Hats and glasses need a face that is turned to the camera at least a little. The live camera dresses one person at a time.
- Someone behind a table keeps the room they were filmed in, unless a new place is asked for. Then they can seem to float.
- The 185 scenes share 24 places. They differ in clothes, lettering, colours and film look.
- The Colab notebook has not been run on real footage yet.
- Speed depends on the graphics chip. Keep the page open while it works.
- It was tested in Chromium and in WebKit, the engine Safari uses, on Linux. It has not been tested in Firefox or on a real phone yet.
- The live camera needs a fairly recent phone or computer to feel smooth, and good light helps it see hands.
- Videos are 60 seconds at most, and the song should keep a steady tempo.
- The song databases are sometimes busy, and some songs come back with a reissue date. The year can be set by hand.
- The scenes cover many countries but describe each in broad strokes.
- The list of hits was put together by hand and then checked and filled with the songs named in published year-end charts. It leans towards music in English, and is not an official chart. A few years can be off by one, because a song came out late in one year and was a hit in the next.
- Hearing the beat takes about 6 to 20 seconds. It works best with a clear drum, and can land on half or double speed.
- Before a public launch: terms, a contact address, and advice on music rights.
