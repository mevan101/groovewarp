# Research, December 2026

Figures marked "reported" come from third-party articles, not from the company itself.

## Is there a market?

- Luminate's 2026 midyear report says about 60% of Gen Z listeners mostly play music from the 1990s
  or earlier, [up from 18% in 2021](https://luminatedata.com/blog/luminate-2026-midyear-report-trends-in-music-television-film/).
  People who love an era they never lived in are as much the audience as people who miss it.
- Photo apps have shown how far one good "see yourself as" effect can travel. Epik was estimated at
  [2.8 million downloads in two weeks](https://appfigures.com/resources/insights/20231006/amp?f=5) in 2023,
  and Remini's daily revenue [rose from about $90K to $567K](https://appfigures.com/resources/insights/20230714/2-this-latest-tiktok-success-story-grew-revenue-5x-in-a-week).
  Those waves fade quickly, so the effect has to be easy to share.
- No product turned up that starts from a song and takes a person's own video to its time. That is a
  light search, not proof.

## What people dislike today, and our answer

| Complaint | Groovewarp |
| --- | --- |
| Of 2,881 negative CapCut reviews, [900 name Pro or a paywall](https://unstar.app/blog/capcut-everything-is-pro-now-cant-export-reviews-2026), and 70 an export refused at the last step | No paid tier. If it renders, you can save it |
| Watermark removal behind payment | No watermark |
| Worry about who owns and sees uploads | Nothing is uploaded |
| Few people own song files, and uploaded audio can be muted | Tap the beat, save silent, add the licensed song in TikTok or Instagram |
| Editing takes skill | Pick a song, add clips, press one button |

Spotify, YouTube Music and Amazon Music sell listening. They are where the songs live, not rivals to beat.
CapCut and Higgsfield remain far broader tools. Groovewarp should be better at one thing only.

## Free hosting

| Option | Verdict |
| --- | --- |
| GitHub Pages | **Chosen.** Free, with [a soft limit of 100 GB a month and 1 GB per site](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). [Not allowed for commercial software services](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features), so move if Groovewarp ever charges |
| Hugging Face Spaces | Free app hosting [has been cut back](https://discuss.huggingface.co/t/official-community-complaint-revert-free-cpu-basic-spaces-and-remove-anti-developer-sdk-restrictions/177703), and new accounts report a quota of zero |
| Our own server | Not free, slower for many visitors at once, and we would hold people's videos |

This only works because ffmpeg has a [free browser build](https://github.com/ffmpegwasm/ffmpeg.wasm). Version
0.13.0 was checked here: it has every filter the film looks use and reads iPhone HEVC and HDR video.
It is GPL-licensed, so the site links to its source.

The first visit downloads about 34 MB before compression.

Song lookups also go straight from the visitor to MusicBrainz and iTunes. Each visitor gets their own
request limit. [MusicBrainz is free for non-commercial use](https://musicbrainz.org/doc/MusicBrainz_API).

## Free GPU for clothing changes

| Option | What is known |
| --- | --- |
| Google Colab T4 | What the notebook targets. [Colab's terms](https://research.google.com/colaboratory/faq.html) forbid running a web service on it, so each person runs the notebook on their own account |
| Kaggle | Reported at [about 30 GPU hours a week](https://aiagentskit.com/blog/google-colab-vs-kaggle-notebooks-free-gpu/) after phone verification. The best backup if Colab has no GPU. The notebook's upload step would need a small change |
| Hugging Face ZeroGPU | The [official page](https://huggingface.co/docs/hub/spaces-zerogpu) lets free accounts older than 30 days host 2 apps. Visitors use their own daily minutes, which are few (3.5 to 5 reported). **The most promising way to offer clothing changes to the public for free**, if one clip can fit in that time |

## AI models for clothing changes

Only free models are considered.

| Model | License | Verdict |
| --- | --- | --- |
| [Wan 2.1 VACE 1.3B](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B-diffusers) | Apache 2.0 | Used. Small, and repaints only a masked area |
| Wan 2.1 VACE 14B | Apache 2.0 | Better quality, needs a much larger GPU |
| CausVid speed-up for Wan 1.3B | [Non-commercial](https://huggingface.co/blog/diffusersjs) | About 4 steps instead of 30, but the license rules it out for a product |
| [Lucy Edit Dev 5B](https://huggingface.co/decart-ai/Lucy-Edit-Dev) | Non-commercial | Same problem |

[MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter) finds clothes, hair and faces.
ML Kit is for Android and iOS apps, so it only matters if there is a phone app later.

## Music that is free to use

- Recordings published in 1925 or earlier are [public domain in the US](https://web.law.duke.edu/cspd/publicdomainday/2026/).
  That covers early Louis Armstrong and Bessie Smith: a ready-made library for the 1920s scenes. Other countries differ.
- The [Internet Archive](https://blog.archive.org/public-domain-day-2026/) holds many of them.
- Jamendo's free API is reported as non-commercial only.
- The [CC0-1.0-Music collection](https://github.com/SoundSafari/CC0-1.0-Music) gathers tracks from FreePD and the Free Music Archive. 50 of the site's tracks come from there.
  Some of its files carry a non-commercial tag inside, so each track's own tags were read and those were left out.

## Hits, without breaking the law

A site like this can't play hits. The song and the recording each have an owner, and putting either one to a picture needs
a licence from them. This is what was checked, not legal advice:

- **Covers and instrumentals** don't get around it. A cover in a video [still needs the publisher's permission](https://www.gema.de/en/help/creators/rights/synchronisation-rights/i-want-to-offer-a-cover-version-for-download-streaming-sale-what-do-i-need-to-consider),
  and so does [a karaoke version](https://www.karaoke-version.com/help/self-licensing_335.html). Naming the artist is not permission.
- **Apple's 30-second previews** are there [to promote its store, not for entertainment](https://performance-partners.apple.com/search-api).
- **Spotify** [doesn't allow its music to be matched to pictures](https://developer.spotify.com/policy). A **YouTube** player has to [stay visible](https://developers.google.com/youtube/terms/required-minimum-functionality) and can't go into a video.
- **TikTok and Instagram** pay for music libraries that cover personal posts. [Business posts need music cleared for that](https://ads.tiktok.com/help/article/commercial-music-library).
- **Old records** are the exception. In the United States, recordings from 1925 and earlier and songs from 1930 and earlier
  [are in the public domain](https://web.law.duke.edu/cspd/publicdomainday/2026/). So 31 real hits from 1920 to 1925 play on the site. Most come from the Library of Congress's
  [National Jukebox](https://archive.org/details/loc-jukebox-37810-whispering), where each is marked public domain. Copies that didn't say where they came from were left out, because they could be from a modern restored album. Other countries can have longer terms.
- Titles, names and years are facts, so a list of hits is fine. The list started by hand and was then checked against the year-end charts and "in music" pages on Wikipedia.
  It keeps no rankings, and each year's songs are not in chart order.

So the site knows about later hits but never holds one. A visitor picks a hit, which sets the year and the scene, and plays it
on their own phone or speaker. The page measures its beat through the microphone, cuts the video on it and saves the video
without sound. The visitor adds the real song in the app they post in.

## Next, in order

1. Run the clothing notebook on a real clip. The site now adds hats, glasses, jewellery and moustaches by itself; whole outfits depend on this result.
2. Get 20 people to make a video on the public site. Count how many save or share it.
3. Have people from each scene's country and generation check its clothes and hair.
4. If the notebook looks good, time one clip and try it on ZeroGPU.
5. Try the live camera and a full video on real phones, both iPhone and Android.
