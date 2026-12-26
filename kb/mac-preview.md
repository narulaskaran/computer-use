# Mac app

## Use it

Open **Opensky** from ~/Applications. Our build replaces the stock app in place and keeps its name, bundle ID and profile. It is a local, certificate-signed fork of [Opensky](https://github.com/saadkamal/opensky) by Saad Kamal and contributors. The original MIT notice ships in Resources.

1. Press **Control–Option–Space**. The microphone turns on and stays on.
2. Talk. Each request runs after a pause of about a second. Talk again to add another one, or to interrupt.
3. Press the same keys, press Escape or say **stop** to turn it off. You can also type in the bar.

It works in whichever window is in front. It asks first only when a step would pay, send, delete, move, allow or run something, or when nobody can tell what a control does. Settings can make it ask every time, limit it to one window, or stop it listening when the bar opens.

| Say | What happens | What leaves the Mac |
|---|---|---|
| Open Obsidian, scroll down, new tab, press Escape, type hello | Runs at once | Nothing |
| Click Save, open the Pricing link | Clicks the one control with that name | Nothing |
| Go on to the next step, skip this song | Jev picks a control or a built-in move | The words and up to 40 control names, to OpenRouter and TypeSafe |
| Anything else: questions, several steps, unclear names | The chosen vision model looks and acts | The words and pictures of the display in use. ChatGPT sends them to OpenAI. OpenRouter sends them to OpenRouter and the chosen model host. |

**Tested here**, 2026-12-26. The installed Mac preferences already used OpenRouter `meta/muse-ember-1.1`, with the saved OpenRouter key present. Jev reads that same key. Speech stays local (`localVoice` true). No live Muse click test in this check.

Speech becomes text on this Mac. Names that look like secrets, email addresses or codes are left out of the list for Jev.

## Rebuild and verify

Follow the source checkout in the root README. Use Apple silicon, Node 24, npm, CMake and Xcode command line tools. Unset ELECTRON_RUN_AS_NODE. Run from the repository root.

```sh
npm ci --ignore-scripts
npm run check
node node_modules/electron/install.js
node mac/build.cjs
node mac/install.cjs
node shared/live.cjs 3
```

The test suite includes both the fork’s conformance checks and Opensky’s tests. The live test also needs the Electron executable.

[live.cjs](../shared/live.cjs) drives the installed app with real speech recognition, Jev, Luna and native input. It takes the keyboard for a few minutes. Give it a task name, or several with commas, to run less. Pictures reach Luna only while a test page covers the whole display. It uses clips instead of the microphone.

To save a Jev key, close the app, run its Contents/MacOS/Opensky with --import-jev-key and feed the key on stdin. It is stored encrypted.

The build signs with the first valid Apple Development certificate. Set MAC_SIGN_IDENTITY to use another one. The install script keeps the replaced app in .deps/backups, prints the permissions macOS reports, then opens it.

## Results

**Tested here**, 2026-12-25, on the installed app with synthetic speech and our own test pages. Five runs of each task.
Afterwards only the end-of-speech pause changed (back to 1.2 seconds) and voice, direct, jev, allow, deny and stop passed 3/3 again.

| Task | Passed | Median |
|---|---|---|
| Three spoken commands after one key press | 5/5 | 3.1 s for the slowest of the three (final build) |
| Click a control by name, no approval | 5/5 | 0.24 s |
| Unclear wording, through Jev | 5/5 | 0.57 s |
| Scroll the page | 5/5 | 0.08 s |
| Two controls with the same name: click neither, hand over to Luna | 5/5 | 0.59 s to the handover |
| Risky control: allow, deny, page reordered, target gone | 20/20 | 0.6 s to the review card |
| Stop | 5/5 | |
| Question about the screen, through Luna | 5/5 | 2.4 s |
| Several steps, through Luna | 5/5 | 6.9 s |

No run clicked something it should not have. Jev routing chose no wrong action in 26 phrases. It passed 3 or 4 of
them on to Luna, which is slower but safe. The patched app passed 1,562 upstream tests, and 3 differ on purpose.
The plan asks for 20 runs of each task. Only five have been done.

## Decision log

**Tested here**, 2026-12-26. The installed Mac 0.9.14 bundle and [capture tests](../test/capture-binding.test.js) confirm that each successive row click needs a new screenshot. The Mac logs had no timings for the reported Gmail selection. [Luna’s instructions](../src/realtime.ts) now encourage filtering before bulk selection. In two consecutive live runs from the Brave Gmail inbox, the installed app took 12.93 and 13.11 seconds with the same typed request. Source: native click traces from a temporary adaptation of [the live harness](../shared/live.cjs) and visual checks of the Gmail checkboxes. The list filter returned 11 conversations on one page, including one with a longer repository name even after negative subject filters in earlier trials. Both final runs used three clicks (search field, toolbar checkbox, exception checkbox), leaving the 10 exact matches checked. The harness blocked clicks outside the search and checkbox areas during testing. Multiple pages remain untested.

- 2026-12-25 · User asked for control of the whole computer, no approval for every action, and one key press for a continuous conversation. This replaced the one-window and approve-everything locks of the first preview.
- 2026-12-25 · User allowed pictures of the whole display to go to Luna when a request needs them. Simple commands still never send one.
- 2026-12-25 · User asked to replace the installed Opensky instead of keeping a second app, so permissions are granted once.
- 2026-12-25 · Upstream's voice, planner and review stay in charge. We patch only where they ask for a local answer, so its tests keep guarding our build.
- 2026-12-25 · Kept the 1.2 second pause before a request runs. At 0.9 seconds, 12 upstream tests failed because a thinking pause cut sentences in half.
- 2026-12-26 · User asked to reuse the OpenRouter key already saved for Jev. The installed Mac app was already on OpenRouter Muse Ember 1.1 with that key.

## Open questions

Noisy rooms and long sessions with a physical microphone, several displays, and speed. Muse Ember’s aim on dense pages in real apps is untested, so watch it on long tasks.
