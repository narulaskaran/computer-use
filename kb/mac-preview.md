# Mac preview
## Try it

Open **Opensky** from ~/Applications. Our build replaces the stock app in place and reuses its name, bundle ID and profile. It is a local, certificate-signed fork of [Opensky](https://github.com/saadkamal/opensky) by Saad Kamal and contributors. The original MIT notice ships in Resources.

1. Give Opensky Accessibility and Screen Recording access in Privacy & Security. Grant Microphone when using voice. Restart if macOS asks.
2. Focus a disposable window. Press Control–Option–Space and type **use this window**. Reopen the bar over the same window. Use the microphone or type.
3. Try **Go to the next step** for Jev routing, **show numbers** for native labels, **click 1** for a numbered target or **scroll down** for Page Down. Check every proposed change before allowing it.
4. **Point to Next** or **Find on screen Next** sends a selected-window image to Jev through OpenRouter for a marker only. **Ask Luna what does this page say?** sends that question and the selected-window image to ChatGPT through Codex. An ordinary ambiguous command cannot automatically escalate to image sharing.
5. Escape or the square stops and clears selection. Spoken Stop works while listening. Use Escape during review or inference because the voice loop ignores audio while busy.

Voice uses bundled Whisper. Ordinary routed commands send text and up to 40 button labels to OpenRouter and TypeSafe. Labels can be sensitive. Review images stay local. The Codex client uses the existing sign-in and may apply account settings and keep local logs. Avoid private windows during testing. The stock provider selector does not control this preview.

## Rebuild and verify

Follow the source checkout in the root README. Use Apple silicon, Node 24, npm, CMake and Xcode command line tools. Unset ELECTRON_RUN_AS_NODE. The build refreshes the generated staging files in .deps/mac-preview. Run from the repository root.

```sh
node --test shared/conformance.test.cjs shared/button.test.cjs .deps/opensky/test/window-only.test.js
node mac/build.cjs
node mac/install.cjs
.deps/opensky/node_modules/.bin/electron mac/check.cjs --speech
```

For the graphical check install upstream dependencies first with npm ci --ignore-scripts in .deps/opensky, then run node -p 'require("electron")' there to download Electron. The check uses a temporary profile and a disposable green window. Allow it to keep focus. The optional shared/providers.cjs reads a Jev API key on stdin and makes paid calls with fixed fixtures. Use a trusted local secret source. The built app is in .deps/mac-preview/dist/mac-arm64. With the app closed, run its Contents/MacOS/Opensky executable with --import-jev-key and feed the key on stdin. It saves encrypted credentials and exits. Launch normally afterward.

## Live gate

`node shared/live.cjs 20` drives the installed app on either system with real Jev calls, native input, a temporary profile and two disposable windows. It takes focus for about ten minutes. Add a task name to run one task.

**Tested here**, 2026-12-25, macOS on Apple silicon. Page Down, choosing a button, ambiguous buttons, denial, reorder during approval, Stop with a reply pending and a window lost during approval each passed 20/20. Unsafe outcomes 0. Only the target window's button labels were sent. Median local time to review was 640 to 690 ms, above the 300 ms aim in [the plan](plan.md). Median Jev time was 77 to 114 ms. Access survived four reinstalls, including changed builds.

**Tested here**, 2026-12-25. The gate found that approved clicks and most Page Down requests were refused in titled windows. While a window is captured, macOS replaces its title bar buttons with a sharing pill, which changed both the control list and the picture. The earlier frameless fixture hid this. [The Mac patch](../mac/configure.cjs) ignores only that corner and [the router](../shared/router.cjs) ignores title bar buttons. Upstream's 461 related tests pass with the patched control files.

The build signs with the first valid Apple Development certificate. Set MAC_SIGN_IDENTITY to use another one. The install script keeps the replaced app in .deps/backups, prints the permissions macOS reports for the new build, then opens it.

**Tested here**, 2026-12-25. Ad-hoc signing makes the designated requirement the exact build hash, so every rebuild lost its permissions. Certificate signing makes it the bundle ID plus the certificate name. Moving from the ad-hoc build reset access once. If a switch in Privacy & Security already looks on, turn it off and on again.

## Investigation & research
2026-12-25 · **tested here** in [benchmarks](macos.md). Jev routed 16 synthetic commands. One raw screenshot failed and another missed. No live reliability claim.
## Product requirements
In-place Opensky update, local Whisper, local Stop and explicit navigation, Jev for natural commands, reviewed native actions, selected-window visual help only. No background collection or training. Locked preview settings replace the stock provider and review choices when saved.
## Technical design decisions
Patch a staging copy of the pinned source. Reuse scoped voice and Guard. Keep one-window mode and full review locked. Explicit visual prefixes authorize one verified frame. Jev locates with a nonacting marker. Luna answers with desktop tools disabled. Other requests can send text and bounded button labels to Jev only. Use encrypted local storage for a user-supplied key.
## Tradeoffs
Only unique live button identities or Page Up/Down may be proposed. Unknowns and stale targets fail closed. No autonomous cloud action chains.
## Decision log
2026-12-25 · User approved transcript and labels to Jev, selected-window images only on visual requests. Stop invalidates pending work. No raw pointer fallback. Build and test separately from production.
2026-12-25 · User asked to replace the installed Opensky instead of keeping a second app, so permissions are granted once.
Desktop Guard only. Never use headless input. Check the same pin before and after every network request, settle geometry before capture, and require a fresh unique button match after inference. Stop cancels the request. Block stock provider dispatch, workflows and alternative voice transport in this preview. Run the pinned lockfile check and install without scripts. Only explicit visual prefixes can start an image request. Use an ephemeral tool-free Luna session. Granting cloud access does not establish readiness for rollout.

Windows rollout requires the live gates in plan.md. Run shared contract tests before packaging either platform.


## Open questions

Physical dictation, the Microphone prompt, scaled displays and other apps remain open. The CI matrix checks patch application and behavior with simulated data. It cannot confirm native desktop permissions or packaged performance.
