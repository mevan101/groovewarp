# Groovewarp

Give it your videos and a song. It finds the year the song came out, picks the matching scene
(disco, punk, golden-age hip-hop and so on), cuts them together on the beat and makes it look
like it was filmed back then.

## Run it

You need Node 22.9 or newer and ffmpeg.

    npm start

Then open http://localhost:4100. There is nothing to install with npm.

## Three ways to use it

| Mode | What changes | Cost |
| --- | --- | --- |
| Film look only | Colour, grain, tape or film texture, cuts, song | Free, runs on your computer |
| Your own Colab GPU | Clothes, hair and background, at 480p, in `colab/groovewarp.ipynb`; then use the film look | Colab units |
| Full transformation | All of that, plus clothes, hair and background | Runway, $0.28 per second of video |

For the full transformation, copy `.env.example` to `.env`, add a key from
https://dev.runway.com and restart. The clip is sent to Runway. The price was checked in
December 2026 and is set in `src/runway.js`.

## Put it online

Set `PUBLIC_ORIGIN` to the site's address and public mode turns on:

- visitors can only open their own files, and everything is deleted after an hour
- uploads, renders and song lookups are limited per visitor, and renders wait in a queue
- the full transformation is off, because there are no payments yet and it would spend your
  Runway balance

Build it with the `Dockerfile` and run one copy on a host with at least 2 CPUs, 2 GB of memory
and 10 GB of disk, behind HTTPS:

    docker build -t groovewarp .
    docker run -p 4100:4100 -e PUBLIC_ORIGIN=https://your-site.example -e TRUST_PROXY=1 groovewarp

Set `TRUST_PROXY=1` only when the host's own proxy is in front of the app. Without it, all
visitors behind that proxy share one set of limits.

Song lookup uses two free services with tight limits (about one request a second for
MusicBrainz and about 20 a minute for iTunes, and they are often busy). That suits a small
launch. For more traffic, load MusicBrainz's free data download into your own database.

Still needed before launch: terms, a privacy policy, a contact for copyright complaints, and
advice on music rights.

## Where things are

- `src/eras.js`: 80 scenes with their clothes, hair, places and crowds, and the AI instructions
- `src/looks.js`: the film look for each period
- `src/beats.js`: tempo and beat finding
- `src/song.js`: release year and genre from MusicBrainz and iTunes
- `src/runway.js`: the AI restyle
- `src/public.js`: visitor privacy, limits and cleanup for public mode
- `colab/groovewarp.ipynb`: clothing change on your own Google Colab GPU
- `docs/research.md`: competitors, models, licenses and what to do next
- `src/server.js`, `public/`: the app

`npm test` runs the tests. They use a stand-in for Runway, so they cost nothing.

## Limits

- The Runway step and the Colab notebook have not been run on real footage yet.
- Videos come out at 30 seconds at most, which is Runway's limit for one edit.
- The scenes cover many countries but describe each in broad strokes. For a specific place, fill in "Where the song was
  big" or edit the instructions.
- Without `PUBLIC_ORIGIN` it only answers to your own computer.
- Uploads are deleted at startup once they are a day old. Finished videos stay in `data/jobs`.
