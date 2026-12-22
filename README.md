# Groovewarp

Give it your videos and a song. It finds the year the song came out, picks the matching scene
(disco, punk, golden-age hip-hop and so on), cuts them together on the beat and makes it look
like it was filmed back then.

## Run it

You need Node 22.9 or newer and ffmpeg.

    npm start

Then open http://localhost:4100. There is nothing to install with npm.

## What it costs

Nothing. There are no paid services and no keys to add.

| Step | What changes | Runs on |
| --- | --- | --- |
| The app | Colour, grain, tape or film texture, cuts, shape, song | Your computer, with ffmpeg |
| [The Colab notebook](https://colab.research.google.com/github/mevan101/groovewarp/blob/main/colab/groovewarp.ipynb), optional, before the app | Clothes, hair and background, up to 480p | Your own Google Colab GPU (the free T4 is the target) |

## Put it online

Set `PUBLIC_ORIGIN` to the site's address and public mode turns on:

- visitors can only open their own files, and everything is deleted after an hour
- uploads, renders and song lookups are limited per visitor, and renders wait in a queue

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

- `src/eras.js`: 80 scenes with their clothes, hair, places and crowds, and the descriptions for the AI model
- `src/looks.js`: the film look for each period
- `src/beats.js`: tempo and beat finding
- `src/song.js`: release year and genre from MusicBrainz and iTunes
- `src/public.js`: visitor privacy, limits and cleanup for public mode
- `colab/groovewarp.ipynb`: clothing change on your own Google Colab GPU
- `docs/research.md`: competitors, models, licenses and what to do next
- `src/server.js`, `public/`: the app

`npm test` runs the tests.

## Limits

- The Colab notebook has not been run on real footage yet. It needs a GPU.
- Videos come out at 60 seconds at most, and the song should keep a steady tempo.
- The scenes cover many countries but describe each in broad strokes. For a specific place, fill in "Where the song was
  big" or edit the description in the notebook.
- Without `PUBLIC_ORIGIN` it only answers to your own computer.
- Uploads are deleted at startup once they are a day old. Finished videos stay in `data/jobs`.
