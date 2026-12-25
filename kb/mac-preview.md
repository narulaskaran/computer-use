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
node --test shared/conformance.test.cjs windows/button.test.cjs .deps/opensky/test/window-only.test.js
node mac/build.cjs
node mac/install.cjs
.deps/opensky/node_modules/.bin/electron mac/check.cjs --speech
```

For the graphical check install upstream dependencies first with npm ci --ignore-scripts in .deps/opensky, then run node -p 'require("electron")' there to download Electron. The check uses a temporary profile and a disposable green window. Allow it to keep focus. The optional mac/providers.cjs reads a Jev API key on stdin and makes paid calls with fixed fixtures. Use a trusted local secret source. The built app is in .deps/mac-preview/dist/mac-arm64. With the app closed, run its Contents/MacOS/Opensky executable with --import-jev-key and feed the key on stdin. It saves encrypted credentials and exits. Launch normally afterward.

The build signs with the first valid Apple Development certificate. Set MAC_SIGN_IDENTITY to use another one. The install script keeps the replaced app in .deps/backups, prints the permissions macOS reports for the new build, then opens it.

**Tested here**, 2026-12-25. Ad-hoc signing makes the designated requirement the exact build hash, so every rebuild lost its permissions. Certificate signing makes it the bundle ID plus the certificate name. Moving from the ad-hoc build reset access once. If a switch in Privacy & Security already looks on, turn it off and on again. That access survives a later rebuild is expected from the requirement, and is still to be confirmed on a granted install.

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

The full 20-run live gate, physical dictation and fresh permission prompts for the installed identity remain open. The CI matrix checks patch application and behavior with simulated data. It cannot confirm native desktop permissions or packaged performance.
