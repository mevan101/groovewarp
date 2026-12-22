# Research, December 2026

## Where Groovewarp can win

| Product | What it is good at | What it leaves open |
| --- | --- | --- |
| Spotify, YouTube Music, Amazon Music | Licensed catalogues of songs to listen to | They play music; they don't put you in the song's world |
| CapCut | Full timeline editing, templates, phone apps | You build the look yourself. [Pro was reported at $179.99 a year](https://www.prismposter.com/blog/capcut-alternatives) in July 2026, and some 1080p/60 exports moved behind payment |
| Higgsfield | Many paid AI video models on one balance | [Monthly credits don't roll over](https://vdobloom.com/blog/higgsfield-vs-runway/); general-purpose, not built around a song |
| Throwbeat | Photo slideshows cut to the beat | Photos, not period transformation of video |

Groovewarp should not try to match a full editor or a music catalogue. Its one job is:
**pick a song, and your video belongs to its time.** The test to beat is simple: someone with
no editing skill gets a video worth sharing in under a minute of their own effort.

Next, in order:

1. Judge the clothing change on 20 real clips, and fix the scenes that look wrong.
2. Have people from each scene's country and generation check its clothes and hair.
3. A "free for visitors" clothing change: once the repository is public, each visitor can open
   the notebook in their own Colab account.
4. Phone app, where ML Kit and MediaPipe can run on the device.

## AI models for changing clothes

Only free models are considered. Paid services such as Runway and Higgsfield are ruled out.

| Model | License | Verdict |
| --- | --- | --- |
| [Wan 2.1 VACE 1.3B](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B-diffusers) | Apache 2.0 | Used in the notebook. Small, and repaints only a masked area |
| [Lucy Edit Dev 5B](https://huggingface.co/decart-ai/Lucy-Edit-Dev) | Non-commercial | Good at clothes, but can't be used in a public product |

Wan 2.1 VACE 14B is the step up in quality and needs a much larger GPU.

## Google Colab

- Google AI Pro was [reported to include 200 compute units a month](https://fastero.com/blog/colab-compute-units).
  At the reported L4 rate of 1.5 to 1.9 units an hour, that is roughly 100 hours or more.
- [Colab's terms](https://research.google.com/colaboratory/faq.html) forbid media serving and
  other web services, so it can process your own clips but can't run the public site.

## Google's media tools

- **MediaPipe** [separates clothes, hair, face and background](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter).
  The notebook uses it to protect faces.
- **ML Kit** is for Android and iOS apps, so it has no place in a website. It becomes useful
  with a phone app.
