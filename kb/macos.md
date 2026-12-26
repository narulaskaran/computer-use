# Mac bug bash · 2026-12-24

**Tested here**, 2026-12-24. MacBook Air arm64, macOS 27.3.1 (26C91), primary display scale 2, repo f7d2322, Node 24.24.0 via npm exec (PATH initially had 26.7.0). All upstream paths below refer to [saadkamal/opensky 1740d9e](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150). At f7d2322 there was no project Mac package. See [the new preview](mac-preview.md). Tests used isolated Electron profiles, fake providers and disposable content. Only disposable target pixels were sampled locally. No microphone audio was collected. Severity is our estimate against [the plan](plan.md).

## Reproduced safety failures

**Tested here**, 2026-12-24. Source for both cases is [compare.cjs](../prototype/compare.cjs) lines 16–88 and upstream scripts/desktop-bench-fixture.js. Follow the [README](../README.md), then run the following from the repo root. The original forces win32. The second run exercises Darwin runner logic with the same simulated screen and driver.

```sh
node prototype/compare.cjs
sed "s/platform:'win32'/platform:'darwin'/" prototype/compare.cjs > .deps/darwin.cjs
node .deps/darwin.cjs
```

1. **High · Upstream headless click survives focus loss.** In the focus case, propose Next, switch the fake foreground token from fixture to other during approval, and leave pixels unchanged. Expect cancellation or fresh selection. Actual result was one next event and page 2 in 5/5 rounds on each platform setting. The simulated driver records the click on the fixture, so this demonstrates dispatch, not which native app would receive it. See app/headless/target.js lines 55–112, where focus is bound for keyboard steps, and app/headless/cli.js lines 323–340.
2. **High · Upstream headless click survives a new duplicate.** In added, approve the sole Next while the fixture inserts a second Next outside the original click patch. Expect refusal or a new choice under our unique-target rule. Actual result was one next event and page 2 in 5/5 rounds per setting. See app/headless/target.js and app/headless/cli.js at the same lines. Local pixel validation misses ambiguity elsewhere.

The desktop benchmark refused both. A successful comparison exit asserts these known gaps. Neither finding establishes a native desktop misclick.

## Reproduced integration limits

**Tested here**, 2026-12-24. Sources are button.cjs (since replaced by [router.cts](../src/router.cts)), the former Windows patch script, upstream app/controls/mac.js and app/controls/map.js.

- **Medium · Our generic button command cannot select the lone page button on Mac Practice.** Load [Practice](../windows/practice.html) in a separate Electron process with force-renderer-accessibility. Focus it, request snapshot from app/controls/worker.js, call controlMap(snapshot, snapshot.frame), then resolveButton(items, [], hit). Expected the Windows practice flow to choose Next. Actual result was null on all six snapshots. Close, Full screen and Minimize are also buttons. The exact Next or Reset label resolved each time. This is a safe refusal in a direct module test. The installed route itself is Windows-only.
- **Build boundary, intentional.** Node 24 running [build.cjs](../windows/build.cjs#L5) exits with “Use Node 24 on Windows x64”. [try.cjs](../windows/try.cjs) launches two .exe paths. configure.cjs asserts a Windows bundle directory, check.cjs imports the bundled Windows adapter, and speech.cjs invokes curl.exe and tar.exe. The packaged flow and voice checks require that bundle. No Mac launcher was tested for our layer.

## Passed

All results below are **tested here**, 2026-12-24. Sources and reproduction details follow each group.

- Upstream node scripts/check-lockfile.js, npm ci --ignore-scripts and node --test succeeded. 1,589 passed, 0 failed, 5 skipped (four Windows checks and one PyGObject check). Separate node --test test/mac-*.test.js passed 26/26. Coverage includes stale controls, coordinates, typing, scroll direction, cancellation and startup. The broader suite covers late replies, Stop during selection, approval and numbered controls. These are largely fixtures.
- Upstream npm run smoke exited 0 through app shutdown. scripts/smoke.js simulates permissions, screens, speech and provider responses. Revocation, lost mic, Stop, overlay and approval paths passed. Loaded app/main.js twice with the same isolated userData directory, waited 3.2 seconds each time, observed visible setup and hidden bar and overlay, then quit normally. Unset ELECTRON_RUN_AS_NODE when launching Electron directly.
- Native AX test used two Electron main processes, separate profiles and the unmodified app/controls/worker.js in the reader. Focus Practice, request focus and snapshot, check owner against the child PID, select the exact Next or Reset button, send press twice with the same window and control, then reread the DOM. Six first presses succeeded and six replays failed. app/controls/window-mac.js matched the AX frame to a stable window ID at 2×. Covering the target after snapshot with a nonfocusable always-on-top red window blocked the pending press, yielded zero controls while covered, and allowed fresh presses after uncovering. This checks hit testing only. A separate resize changed AX width. The window manager restored the tiled dimensions, so a sustained resize was not established.
- Electron globalShortcut registered and released Control+Space, Alt+Space, Control+Alt+Space, Escape and CommandOrControl+Shift+Enter individually. A focused scratch renderer accepted A🍎é via insertText and scrolled 1,011 points via sendInputEvent PageDown after readiness. An earlier immediate attempt scrolled zero. These are fixture checks only. The comparison passed simulated deny, Stop, changed state, rerun, duplicate and local scroll. scopedBatch rejected wheel scrolling and accepted Page Down. All four node --test shared/button.test.cjs tests passed.
- Upstream npm run whisper and npm run test:whisper passed using CMake 4.5.1 installed locally under .deps because cmake was missing. scripts/check-whisper.js reported 8,476 ms startup and 210 ms for 11 seconds of public audio. Synthetic Stop listening and Run Workflow Daily Report, server restart and force-quit cleanup passed. This tests local speech separately from the Windows dictation loop.

## Open questions and blocked checks

**Tested here**, 2026-12-24. After user approval, a fresh Electron process launched through T3 Code (Beta) reported Accessibility trusted and Screen Recording and Microphone granted via systemPreferences. Screen Recording initially returned denied and Microphone was undecided.

**Tested here**, 2026-12-24. Local .deps/scoped.cjs harness using app/controls/window-mac.js, app/window-only.js and windows/stream.html. Pin the child PID and exact native window ID with zero-size thumbnails. Fully cover the 740×480 green target with a red always-on-top nonfocusable window. Serve only scope.source() to getDisplayMedia. Five launches each yielded five 1480×960 frames at 2×. Each 64×40 sample contained 2,559–2,560 green pixels and zero red. The occasional remaining pixel was unclassified. No provider was connected.

**Timing observation**, 2026-12-24, **tested here** in the same harness. After stopping the stream, resize to 610×370 and verify immediately on the child's bounds acknowledgement. In 5/5 launches the old grant still verified immediately. In four timed reruns the window server still reported old bounds twice at the first 10 ms check. All four rejected by the next check 40 ms later. Clearing always blocked source access. This fixture used window-server geometry and a fixed focus token. Stock app/main.js also checks AX focus, so a live bypass is unconfirmed.

- Outbound frame inspection, resize during streaming and end-to-end Retina label placement remain open.
- **Microphone** is now granted. A controlled audio session is still needed for physical dictation, pause timing, speech interruption and real denial/recovery. No physical audio was recorded. No further Accessibility grant was needed in this launch context. Standalone Node and Electron-as-Node probes returned AX error -25204 on AXFocusedApplication despite trust. The normal Electron worker succeeded, so this is a harness difference, not a confirmed app defect.
- Live shortcut delivery, global typing and wheel injection, full numbered approval/denial with reordering, cross-window reselection, physical scaled displays and 20-run acceptance remain unverified. Global input was avoided to protect other apps. The stock synthetic checks do not establish live parity.

**Our estimate**, 2026-12-24, from app/window-only.js verify/check and app/main.js lines 1887 and 4000–4060. A direct WindowOnly fixture with source window:44:0, scale 2 and a 600×400 frame rejected null focus or width 500, then accepted the original state again without re-selection. clear() prevented reuse. The command error handler calls stop(), which clears the pin. Whether any live path retains a stale grant is unconfirmed.

**Our estimate**, 2026-12-24, from these results and [the exit criteria](plan.md). The desktop worker and local speech are credible foundations for a controlled Mac prototype. Keep live use gated on scoped pixel isolation and complete interruption checks. The headless path fails both safety cases.

## Installed build

**Tested here**, 2026-12-24. Upstream npm run pack at 1740d9e produced arm64 Opensky Dev 0.9.14 with Whisper and llama-server. Locally ad-hoc signed with the packaging entitlements, verified with codesign --verify --deep --strict and launched from ~/Applications/Opensky.app. Seeded fresh Opensky preferences for one window, full review, automatic listening off and updates off. The app.opensky.desktop.dev permission grants and onboarding are separate from source Electron. No Windows patches included.

## Local benchmark · 2026-12-25

**Tested here**, 2026-12-25. Installed Opensky 0.9.14 arm64 servers, downloaded Qwen3-VL 2B Instruct Q4_K_M and bundled Whisper base Q5_1. Pinned source as above. Local harnesses under .deps, upstream fixtures only, no microphone, hosted provider or personal screen capture. Some tests overlapped on this 8 GB machine. These are component timings, not a single end-to-end run.

- **Vision.** Adapted scripts/check-local.js point() to provider here and app/on-device.js, using scripts/pointing.js full-size PNGs. Server startup 11.195 s, blue warmup 1.398 s. One pass, 6/7 inside target, median 4.114 s, slowest 5.045 s. Start listening 5045 ms, Permissions 4653, Slower mouse movement 3946, Get a key 4392, Skip for now 4114, Settings 910, Stop 1140. Settings returned pixel (756,80), 12 px left of the box. Only labels were scored. Peak sampled llama-server RSS 2.92 GiB (0.5 s sampling), excluding app and Whisper. System swap in use was 4.1 GiB during the test, including other apps. No baseline to attribute it to Qwen.
- **Interruption.** LocalVision.interrupt() 300 ms into each of five real local pointing requests. All returned within 4 ms of interruption, zero action callbacks through a further second. Separate server launch 2.709 s. All 39 local-vision and window-only tests passed. No measurement of GPU shutdown or physical Esc.
- **Speech shortcut.** scripts/check-local.js whisper() with provider here, packaged Whisper, English, synthetic Samantha. Scroll down yielded the correct scroll step 6/6, zero screenshots, 435/261/260/259/260/262 ms from last loud block to callback. Scoped mode rejects wheel actions. This does not establish actual scrolling under a one-window grant.
- **Input.** Practice via app/controls/worker.js in a separate process. First snapshot unusable, then 20 successful AX presses in 20 attempts, zero accepted replays. Median successful focus-to-press about 14 ms. A scratch Electron renderer accepted Unicode text 20/20 and Page Down 20/20 from the top. Repeatedly refocusing the top text field without resetting the page yielded only two net scroll advances in 20 iterations. Renderer-directed input does not exercise the global driver or planner.
- **Transcription.** OPENSKY_LANGUAGE=en node scripts/check-voice.js "$HOME/Applications/Opensky.app/Contents/Resources/whisper" quiet. Two synthetic voices × 16 prompts, four concurrent streams. 31/32 yielded a single request, 26/32 exact after normalization, mean capped per-request word error 9.7%, median 925 ms after clip end. One timer overrun warning (0.59 ms). No physical microphone tested.

## ChatGPT Luna · 2026-12-25

**Tested here**, 2026-12-25. Same seven public scripts/pointing.js PNGs and prompts through pinned app/codex.js Subscription, authenticated gpt-6-luna, low effort, default tier. One ephemeral thread per pass, action callbacks recorded only. No desktop or microphone data sent. Local harnesses .deps/luna.cjs and .deps/lunapoint.cjs.

- Default pass produced boxes. Rescored their centers from the raw actions using app/overlay.js normalization and scripts/pointing.js score, since the initial logger only recognized labels. 2/7 centers inside, median completed turn 3.302 s. Mock callback returned no action executed for boxes.
- With an explicit normalized center label instruction, 2/7 inside again (Start listening and Permissions). Median first label 2.278 s, completed turn 2.845 s. Qwen's prior full turn median was 4.114 s. Different provider prompts and history handling limit attribution.
- **Our estimate**, 2026-12-25. Coordinate units may explain some misses. Settings (783,80) falls inside the pixel box directly but maps to (752,19) under Opensky's 0–1000 convention. No general conversion validated. Small pointing sample only, no clicks or complex task comparison.

**Tested here**, 2026-12-25. Rescored the saved Luna labels against scripts/pointing.js rectangles as raw PNG pixels. Four of five normalized misses landed inside as pixels, but both normalized hits then missed. Stop missed under both. Default box centers hit 2/7 as pixels, on different targets. app/realtime.js and app/commands.js specify 0–1000 axes. The output is inconsistent with that contract before overlay rendering. No single alternate scale fixes it.

## Luna response format experiment · 2026-12-25

**Tested here**, 2026-12-25. Same seven public scripts/pointing.js images, gpt-6-luna via app/codex.js Subscription, low effort, default tier. Local .deps/contract.cjs and norm.cjs override thread/start only for the experiment, removing dynamic tools and replacing desktop instructions with a single answer format. One new thread per pass. No native actions. Timed from ask to final answer, excluding startup, image preparation and execution.

| Answer requested | Correct | Median |
|---|---:|---:|
| Original pixel center with image size supplied | 7/7 | 1.669 s |
| Normalized 0–1000 center with image size supplied | 7/7 | 1.485 s |
| Badge ID, shuffle 31 | 7/7 | 1.273 s |
| Badge ID, shuffle 83 | 7/7 | 1.184 s |

Score each center against the original target rectangle. For badges, .deps/badges/make.py places 3–9 yellow numbered badges by manually selected candidates per image. Compare the returned integer with the target ID. Settings retained ID 3 across shuffles. This simulates numbered controls without live accessibility discovery.

**Our estimate**, 2026-12-25. The normalized control also succeeded. The earlier 2/7 result is specific to the desktop-tool setup tested. Prompt, image dimensions, output format and tool use changed together, so the evidence does not isolate a model defect or an application bug. Repeated screenshots are not independent new cases. Validate on unseen layouts with native control IDs before drawing conclusions about click safety.

## Jev 1.16 · 2026-12-25

**Tested here**, 2026-12-25. OpenRouter /api/v1/decisions, typesafe/jev-1.16. Local .deps/jev.cjs and jevshort.cjs, sequential fetch through parsed JSON. No microphone, native actions or private screenshots. One trial per case. Reported usage cost across 24 successful responses including padded repeats was $0.000605808.

- Choice routing with two synthetic buttons and six choices was 16/16 (six button requests including reordered labels, three ambiguous or absent targets, two scrolls, two stops, three screen questions). Median 75.5 ms, first 478 ms, subsequent range 62–104 ms. Cost $0.000134967. This measures routing after transcription only.
- Box center scored using scripts/pointing.js. Original PNGs yielded five hits, one miss and one HTTP 400. Six completed calls had median 221.5 ms. Permissions tab on connect returned center (307,236), outside x=348–613, confidence 0.32. Settings on command (960×232) returned Invalid image dimensions. Reproduce with a box question describing the Settings sliders icon on that PNG. Expected a box. OpenRouter/provider boundary, exact limit unknown. Low severity for this fixture. Padding below to 960×960 without scaling gave a hit in 266 ms. Stop hit with and without padding. Using the padded Settings fallback gives 6/7, median 225 ms excluding failed attempt.
- **Our estimate**, 2026-12-25. Test Jev first for routing, keep local Stop and independent target checks. Two-choice fixtures do not establish live reliability. [OpenRouter Jev guide](https://openrouter.ai/docs) describes structured decisions. No live provider configuration changed.

## Computer Use Preview · 2026-12-25

**Tested here**, 2026-12-25. [Mac build](../mac/build.cjs), desktop and provider checks (since replaced by [live.cjs](../shared/live.cjs)) and [contracts](../shared/conformance.test.cjs). The locally signed arm64 bundle passed strict signature verification and the bundled MIT notice matched upstream. First installed as a separate app, then moved into the existing Opensky install the same day. See [mac-preview.md](mac-preview.md). The preview saved an encrypted OpenRouter key. The staged Electron app selected the green test window, numbered controls, highlighted a target, left Next unchanged on denial and changed it to Done on approval after synthetic speech through Whisper. The desktop check fakes Jev. Real Jev selected the synthetic button and pointed inside Start listening. Read-only Luna answered the same public fixture correctly. No action was executed in provider checks.

**Tested here**, 2026-12-25. Upstream app/controls/mac.js initially returned no named controls in the Electron fixture despite numbering Next. AXVisibleChildren ranged reads failed with -25201. [Mac patch](../mac/configure.cjs) retries that attribute using a single attribute read while retaining the named-search completeness checks. The reviewed native click then passed. No claim of general app compatibility.

## Where Luna clicks · 2026-12-25

**Tested here**, 2026-12-25. GPT-6 Luna through Codex, ten targets, one trial each: seven on Opensky screenshots from upstream scripts/pointing.js and three on our own test page. Told only to give a position, it hit 3/10, often about 100 pixels off, and reported success anyway. Told the image size and to answer in thousandths, 10/10. Told the size and to answer in pixels, 8/10. [aim.cts](../src/aim.cts) now adds the size to each picture. Ten targets on simple pictures do not establish accuracy on dense apps.

## Allow didn't finish the action · 2026-12-26

**Tested here**, 2026-12-26, on the Mac with a disposable page in Brave. Two separate causes.

- Over full-screen Brave, the approval window got no mouse events, so Allow timed out. It was the only Opensky window that wasn't a macOS panel. [review.ts](../src/controls/review.ts) now makes it one.
- Brave exposed the page's Delete button without `AXPress`. [mac.ts](../src/controls/mac.ts) reported that as a failed press, though nothing was sent. It now says so, and [guard.ts](../src/controls/guard.ts) sends one pointer click after checking the window, the button, the picture and that nobody clicked or typed.

The causes were reproduced. In the first live try after that, the click on Allow arrived in a normal Brave window, but the action still stopped with "The target changed" (**reported by the user**). Which check did it is not known, since nothing was logged.

- **Our estimate** of the cause: the screen after Allow was compared with the picture from before the AI started thinking. The question now uses the current screen. If the control is no longer there, the AI looks again before anybody is asked. A change after the question still stops the action.
- `checks.log` in Opensky's data folder now names the check that held an action back and how many pixels differed where. It has no names, text or pictures. Since 2026-12-26 it also has each step's kind, shortcut and timing. Single characters are written as “character”.

## Two screens and browsers · 2026-12-26

The user reported trouble opening tabs and browsing, and work that moved to the Brave window on the other screen halfway through.

- **Tested here**, macOS 27.3, Brave 159. `CGWindowList` order isn't keyboard order. For 41 seconds it listed one Brave window first while Accessibility named another as focused. Once in about six minutes the two were on different screens: the laptop's window came first and the monitor's had the keyboard. It also lists link status bubbles and the parts of a full-screen window as windows of their own. [main.ts](../src/main.ts) used that order to choose the screen. It now asks Accessibility first and uses the order only if an app names no window.
- **Our estimate** of the switch halfway: `open -a` brings an app forward with the window used last, and Opensky then followed it to the other screen. It now raises the app's window on the screen in use, if there is one. Covered by [a simulated desktop](../test/windows-handover.test.js). **Tested here** with two Brave windows and scripted AI replies: “open browser” used the window on the same screen in 4 of 4 runs.
- “Browser” was always Safari on a Mac, although Brave is the default here, and the AI was told to open it for any website. It is now the browser in front, or else the default one.
- `checks.log` had two held actions at 00:40 on a 455×24 box, before Brave was running. **Our estimate**: Safari's address bar, redrawn by suggestions. A text field in a browser's own toolbar no longer has to look the same, as long as it's the same field in the same window and nobody clicked or typed. **Tested here**: Brave's address bar is an `AXTextField` inside an `AXToolbar`, outside any `AXWebArea`. Safari's wasn't checked.
- **Tested here**: `CGEventSourceCounterForEventType` can take up to about half a second to count a key. Opensky's own Cmd+T was then counted during the next step and taken for the person's, so Enter after an address was skipped with “Something else may have the keyboard”. [input-guard.ts](../src/input-guard.ts) now counts its own presses when it sends them. New tab, type, Enter through the installed app in our own test windows on both screens: 4 of 8 before, 8 of 8 after.
- Live test warnings: an API client that Opensky made earlier keeps the real `fetch`, so stubbing it afterwards doesn't stop pictures from leaving. Use a profile without keys and a local server. Closing tabs behind Brave's “Close all tabs?” question crashed Brave 159. yabai moves new windows, so check where they really are.

These fixes pass automated tests only and still need a live run on the Mac.

## Mac CI runners · 2026-12-26

**Tested here**, 2026-12-26, from the repository's own Actions history. GitHub picked up 2 of 20 `macos-latest` jobs and cancelled the rest after 15 minutes, citing arm64 capacity. Windows got a runner 20 times out of 20. macOS therefore runs in [its own workflow](../.github/workflows/conformance-macos.yml) on `main`, nightly and by hand, while pull requests use Linux and Windows. Run it by hand before a release.

That workflow defaults to `macos-15-intel`: in one side-by-side try the Intel job started in 5 seconds and passed, while `macos-latest` was never picked up. Apple Silicon, which the Mac app is built for, can still be chosen by hand.

Both Mac jobs that did run failed the same five tests, because the runner has Firefox and Edge installed and the tests expected them to be unlisted. The Linux run now repeats those test files as a simulated Mac with those apps. A self-hosted Mac is not used, since this repository is public and a fork's pull request could run code on it.
