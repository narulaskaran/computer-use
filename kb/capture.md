# Capture and model boundary

## OpenRouter estimate · 2026-12-26

**Developer claim.** [Muse Ember 1.1 on OpenRouter](https://openrouter.ai/meta/muse-ember-1.1) supports images and tools and lists $0.07 per million input tokens and $0.35 per million output tokens. [Meta’s image guide](https://dev.meta.ai/docs/media-understanding) estimates 1,300–1,500 tokens for a roughly 1280px image.

**Our estimate.** [OpenSky’s chat client](../src/chat-completions.ts) removes prior screenshots between calls. Four calls totaling 20,000 uncached input tokens and 1,000 output tokens would cost $0.00175. No live Muse request or accuracy measurement. A provider switch would route desktop images through OpenRouter.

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
