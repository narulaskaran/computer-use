# Capture and model boundary

## OpenRouter estimate · 2026-12-26

**Developer claim.** [Muse Ember 1.1 on OpenRouter](https://openrouter.ai/meta/muse-ember-1.1) supports images and tools and lists $0.07 per million input tokens and $0.35 per million output tokens. [Meta’s image guide](https://dev.meta.ai/docs/media-understanding) estimates 1,300–1,500 tokens for a roughly 1280px image. [Meta’s OSWorld 2.1 table](https://dev.meta.ai/models/muse-ember) reports Muse Ember 1.1 at 75.7 partial / 39.1 binary versus GPT-6 Luna at 50.5 / 17.0, all at max reasoning, in Meta’s internal harness. [OpenSky’s OpenRouter client](../src/openrouter.ts) asks Muse Ember 1.1 for high effort (see [the comparison](realtime.md#which-model-and-how-much-effort)).

**Our estimate.** [OpenSky’s chat client](../src/chat-completions.ts) removes prior screenshots between calls. Four calls totaling 20,000 uncached input tokens and 1,000 output tokens would cost $0.00175. No live Muse request or accuracy measurement. A provider switch would route desktop images through OpenRouter.

**Developer claim**, 2026-12-26, from the [OpenRouter catalog](https://openrouter.ai/api/v1/models). [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna) is listed at $0.10 / $0.50 per million tokens and accepts images and tools. [Claude Haiku 5.5](https://openrouter.ai/anthropic/claude-haiku-5.5) is the same price and is already in OpenSky’s OpenRouter picker. [Qwen3.7 Flash](https://openrouter.ai/qwen/qwen3.7-flash) is $0.03 / $0.13. ChatGPT plan quota does not apply to these API routes. No OpenRouter Luna click test here.

## Local Luna replacement · 2026-12-26

**Our estimate.** A general Luna replacement is unlikely to come from fine-tuning on this project’s own traces. Luna still handles screen questions, multi-step work and unnamed controls. The bundled [Qwen3-VL 2B](../src/on-device.ts) already points at simple controls, and [local vision](../src/local-vision.ts) still takes one step at a time because small models plan badly. Public GUI corpora are already large: [AgentNet](https://huggingface.co/datasets/xlangai/AgentNet) has 22.6K desktop trajectories, and [T2T](https://arxiv.org/abs/2611.18715) fine-tuned Qwen3-VL-8B on about 350K samples. [OpenCUA-7B](https://huggingface.co/xlangai/OpenCUA-32B) reports 26.6% on OSWorld-Verified at 100 steps. No local GUI model has been measured here as a Luna stand-in. The MacBook Air used for earlier local vision tests has 8 GB of memory.

## Mobile Dive's local mode · 2026-12-28

Source inspection of [PallavAg/mobile-dive](https://github.com/PallavAg/mobile-dive) at bef38f1 (Apache 2.0), announced in [this post](https://x.com/pallavmac/status/2136847001367265398). Nothing was run here.

- **Developer claim.** Exact names run without a model. Otherwise Sico-GUI 4B picks from up to 60 accessibility names, and reads a picture only when unsure. On an iPhone 17 Pro a pick took 0.4–0.8 s and a picture step 3.4 s. On the same 70 requests, names were right 47 times and pictures 43. [Checks](https://github.com/PallavAg/mobile-dive/blob/bef38f1/Docs/Checks.md)
- **Developer claim.** It taps at 90% confidence, or 40% if the person said the name. Otherwise a second look at the reversed list must agree. That acted on 32 of 57 possible taps, all correct. An earlier single-look rule fell from 45/46 on its tuning pages to 7/11 on new ones. It got lost in several longer tasks.
- **Developer claim.** [Sico-GUI 4B](https://huggingface.co/microsoft/Sico-GUI-4B) is MIT, trained for Android, 54.3% on AndroidWorld. Its card puts desktop and web out of scope.
- **Decision**, 2026-12-28. Don't adopt Sico. Jev stays, because it's cheap, smart and fast. The user wants more work moved from the cloud model to Jev, and less sent to the cloud model.

## Moving work from the cloud model to Jev · 2026-12-28

- **Tested here**, offline. Of the 28 spoken lines in the [25 stand-in tasks](../scripts/understanding-apps.js), the word rules in [the router](../src/router.cts) turn 15 away before Jev is asked. "And", "then", "with" and question words are enough. The other 13 can reach Jev, but it may only act if one click or move finishes the request.
- **Tested here**, offline. A Muse Ember call carries about 1,600 tokens of fixed text (6,759 characters, estimated), about 380 of them Gmail bulk selection. A full list of 48 controls is 2,939 characters. Pictures are at most 1440 px on the long side. Older pictures are already dropped.
- **Developer claim.** Jev 1.16 takes text and images at $0.021 per million input tokens, output free. It answers choice, yes/no, score and box, several per call. It writes no text. Box always returns a place, even if the target is missing. [Jev on OpenRouter](https://openrouter.ai/docs/guides/community/jev.md)
- **Our estimate.** Fewer calls matters more than smaller calls: caching over half the prompt saved about 0.1 s ([test](realtime.md#chunking-test-before-building-it)). Built and measured below.

## Words before pictures · 2026-12-28

Built behind **Settings → More → Try words before pictures**, off by default, Mac and Windows, needs an OpenRouter key. The user's goal was 10x on cost, speed and accuracy. It isn't reached. Code: [text-steps.ts](../src/text-steps.ts), [text-models.ts](../src/text-models.ts).

Jev picks each next step from the words in the window. If that needs several steps or text, Hy4 Flash (Fireworks) writes a plan, and GPT-OSS 120B (Cerebras) rewrites a broken one. Anything unsure goes to the picture AI with a list of what's done. Jev checks separately that the person asked for a click that sends, deletes or pays, and the usual question still follows.

**Tested here**, same moment, same machine, stand-in web pages, typed requests, through the compiled modules. "Before" is Muse Ember 1.1 at high effort.

| Tasks | | Passed | Median | First action | Per 1,000 |
|---|---|---:|---:|---:|---:|
| 25 held out, never tuned on | Before | 98 of 100 | 3.27 s | 1.31 s | $0.560 |
| | Words first | 96 of 100 | 0.85 s | 0.48 s | $0.063 |
| 25 known, tuned on | Before | 46 of 50 | 4.63 s | 1.40 s | $0.760 |
| | Words first | 97 of 100 | 1.24 s | 0.41 s | $0.138 |

- Jev is at half price now. At its list price the new rows cost $0.109 and $0.189.
- All four held-out misses are one question, "When is my budget call": it gives the time without the day. The day is a column heading, and rows of words lose columns.
- **Real Mac, tested here** the same day, in the installed app: right in 143 of 143 runs, about twice as fast as the picture AI. Results, reading times and what had to be fixed first are in [mac-preview.md](mac-preview.md#words-before-pictures--2026-12-28). The guess here that reading a real window takes much longer was wrong for the Mac: usually 15 to 33 ms. That it can miss parts of an app was right: Chrome and Electron leave out their page until they are asked for it.
- **Tested here**, 2026-12-31, Mac: a button is pressed again only if the last press showed something, and never again by itself for paying or sending. The change can be as small as one digit next to the button. What is ignored is the look of the buttons and of a text box with the keyboard, but not of a page that has the keyboard itself. Without that exception every result on a web page was missed. Numbers and what hasn't been run are in [mac-preview.md](mac-preview.md#pressing-a-button-once--2026-12-31).
- **Not tested:** a real Windows PC. The Windows helper has only been compiled, against Microsoft's reference assemblies. The pages in the table above were read in an instant after a 120 ms wait.
- The 1.2 s pause that ends a spoken request isn't in these times and is now the largest part of the wait.
- Tried and dropped: starting the writer next to Jev every time (no faster), Muse at low or minimal effort (no faster or less accurate), Qwen3.8 27B on Cerebras (0.61 s, but $0.81). Loose JSON plans once sent a message that was meant as a draft, so plans use a strict schema.
- Both models are requested with `zdr: true`, and both had such a provider on this date.

## Earlier capture review

2026-12-24 · Opensky 1740d9e · source inspection only. No live capture, model request or timing.

**Our estimate.** Keep the headless session for offline tests. Start live trials from a thin desktop fork with one-window mode required. A separate UI around the headless defaults would require rebuilding the capture and action boundary before sending real screenshots.

## Developer claim (implementation at the pinned revision)

- [Headless capture](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/headless/capture.js#L257-L419) takes the **primary display**. Windows starts PowerShell and calls CopyFromScreen for each frame. macOS starts screencapture and sips and writes temporary PNG and JPEG files with cleanup in finally. Both downsize to a maximum edge of 1440 pixels. A rectangular crop can still include overlapping apps. Process startup is a candidate for measurement.
- [Headless session](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/headless/cli.js#L255-L335) passes screen.frame through to the provider. [Codex](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/codex.js#L416-L450) includes the image in the initial model request. Action approval comes too late to control this disclosure. [Interrupt](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/codex.js#L581-L603) cancels a turn while leaving the client open.
- [Desktop window selection](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/window-only.js#L40-L157) binds a native window source and rechecks foreground identity, geometry and display around [capture](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/main.js#L2142-L2144). Its scoped action list permits navigation keys, typing and clicks subject to further checks. It excludes wheel scrolling and app launches.

## Our estimate · live verification gates

1. With a fake provider, cover a synthetic target with a distinct dummy window. Inspect the outgoing image and any text hints locally. Reject any unrelated content. Move, resize, switch focus, deny permission and close the target during capture. Require no delivery after invalidation and no fallback to display capture.
2. Time capture, encoding and request separately on each machine. Check Retina and Windows scaling. Test Page Down separately from wheel gestures. Count unsupported actions explicitly.
3. Require a fresh grant and model session for each target change. For cross-app tests use an explicit handoff of the selected sample text. Discard pending work on Stop. Permit hosted synthetic trials only after these checks pass.

## Close-ups and aim through OpenRouter · 2026-12-26

**Tested here** (automated tests and source inspection, no live model run). The user saw repeated "Invalid region" errors and wrong clicks with Muse Ember 1.1 on the Mac.

- Any imperfect close-up request ended the whole request: a fraction, a blank extra field, a missing effect, over half the screen, or a fourth close-up. [zoom.ts](../src/zoom.ts) now accepts harmless differences and explains the rest, up to three corrections. Nothing runs when a step is refused.
- The image-size sentence that took Luna from 3/10 to 10/10 ([macos.md](macos.md)) was only sent through ChatGPT. [chat-completions.ts](../src/chat-completions.ts) now sends it to every service that uses it. Its effect on Muse Ember is not measured.
- Opensky keeps no record of these errors, so the exact malformed requests are unknown.
