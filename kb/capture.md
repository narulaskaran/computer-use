# Capture and model boundary

## OpenRouter estimate · 2026-12-26

**Developer claim.** [Muse Ember 1.1 on OpenRouter](https://openrouter.ai/meta/muse-ember-1.1) supports images and tools and lists $0.07 per million input tokens and $0.35 per million output tokens. [Meta’s image guide](https://dev.meta.ai/docs/media-understanding) estimates 1,300–1,500 tokens for a roughly 1280px image. [Meta’s OSWorld 2.1 table](https://dev.meta.ai/models/muse-ember) reports Muse Ember 1.1 at 75.7 partial / 39.1 binary versus GPT-6 Luna at 50.5 / 17.0, all at max reasoning, in Meta’s internal harness. [OpenSky’s OpenRouter client](../src/openrouter.ts) asks Muse Ember 1.1 for high effort (see [the comparison](realtime.md#which-model-and-how-much-effort)).

**Our estimate.** [OpenSky’s chat client](../src/chat-completions.ts) removes prior screenshots between calls. Four calls totaling 20,000 uncached input tokens and 1,000 output tokens would cost $0.00175. No live Muse request or accuracy measurement. A provider switch would route desktop images through OpenRouter.

**Developer claim**, 2026-12-26, from the [OpenRouter catalog](https://openrouter.ai/api/v1/models). [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna) is listed at $0.10 / $0.50 per million tokens and accepts images and tools. [Claude Haiku 5.5](https://openrouter.ai/anthropic/claude-haiku-5.5) is the same price and is already in OpenSky’s OpenRouter picker. [Qwen3.7 Flash](https://openrouter.ai/qwen/qwen3.7-flash) is $0.03 / $0.13. ChatGPT plan quota does not apply to these API routes. No OpenRouter Luna click test here.

## Local Luna replacement · 2026-12-26

**Our estimate.** A general Luna replacement is unlikely to come from fine-tuning on this project’s own traces. Luna still handles screen questions, multi-step work and unnamed controls. The bundled [Qwen3-VL 2B](../src/on-device.ts) already points at simple controls, and [local vision](../src/local-vision.ts) still takes one step at a time because small models plan badly. Public GUI corpora are already large: [AgentNet](https://huggingface.co/datasets/xlangai/AgentNet) has 22.6K desktop trajectories, and [T2T](https://arxiv.org/abs/2611.18715) fine-tuned Qwen3-VL-8B on about 350K samples. [OpenCUA-7B](https://huggingface.co/xlangai/OpenCUA-32B) reports 26.6% on OSWorld-Verified at 100 steps. No local GUI model has been measured here as a Luna stand-in. The MacBook Air used for earlier local vision tests has 8 GB of memory.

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
