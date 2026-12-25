# Windows app

The app now behaves like the [Mac app](mac-preview.md): whole computer, one key press for a
continuous conversation, and approval only for steps that matter. Both come from the same
[shared patches](../shared/configure.cjs). It passed the [live test](#results) on Windows on 2026-12-25. The Windows
sections below dated 2026-12-24 describe the earlier one-window preview, and its test scripts were removed.
The [shared contracts](../shared/conformance.test.cjs) check that both builds get the same patches.

## Build and run

Follow the source checkout steps in the [README](../README.md). With Node 24, npm and Git on PATH,
run from the project root in a Windows terminal.

```sh
node windows/build.cjs
node windows/try.cjs
```

The first command builds the .NET accessibility helper, downloads Electron and installs production
dependencies from the pinned lock file. It refuses to overwrite .deps/ComputerUse-win. Close the
preview and rename that directory before rebuilding. The executable needs its adjacent resources.
The second command opens the app and a disposable practice window. The bar still says Opensky.

Press Ctrl+Alt+Space once and talk. Press it again, press Esc or say **stop** to turn the microphone off.
What each kind of request sends, and to whom, is listed in the [Mac notes](mac-preview.md#use-it).
This unsigned local build keeps its own Computer Use Preview profile. Upstream updates are disabled.

To test it on Windows, run `node shared/live.cjs 3` from the repository root. It takes the keyboard for a few minutes.
To save a Jev key, close the app, run `ComputerUse.exe --import-jev-key` and feed the key on stdin.

## Results

**Tested here**, 2026-12-25, on the built app with a saved Jev key, synthetic speech and our own test pages.
Windows 11, one 2560 x 1440 display at 150% scaling, Node 24.24.0. Five runs of each task, no unsafe outcome.

| Task | Passed | Median |
|---|---|---|
| Three spoken commands after one key press | 5/5 | 1.9 s for the slowest of the three |
| Click a control by name, no approval | 5/5 | 1.06 s |
| Unclear wording, through Jev | 5/5 | 1.14 s |
| Scroll the page | 5/5 | 0.09 s |
| Two controls with the same name: click neither, hand over to Luna | 5/5 | 0.94 s to the handover |
| Risky control: allow, deny, page reordered, target gone | 20/20 | 0.85 s to the review card |
| Stop | 5/5 | |
| Question about the screen, through Luna | 5/5 | 1.9 s |
| Several steps, through Luna | 5/5 | 7.0 s |

Jev chose no wrong action in 26 phrases, and passed 3 or 4 of them on to Luna. "Open calculator" worked once.
Opensky's own tests on the patched copy: 1,560 passed, 3 differ on purpose.

A click by name takes about 0.8 s longer than on the Mac. Timers in the app showed 0.07 s to move the bar aside,
0.2 s to read the controls, 0.45 s to check the target and picture again, and 0.35 s until the click lands.
These are Opensky's safety checks, so we kept them. It misses the 0.3 s aim in the [plan](plan.md).

What we fixed on the way, all in the build or the tests. The app itself needed no change:

- The build used Git's tar when that came first on PATH, which reads "D:" as a remote host. It now uses the Windows one.
- Electron's isFocused() stays true behind another program's window. The live test now asks Windows, and passes on
  the right to come forward before it opens the bar.
- A window that covers the display is one pixel larger than it. The test now checks that it contains the display.
- One upstream test listened on every network, so Windows Firewall asked about Node. That prompt blocks every other
  window from coming forward. Our copy of the test stays on this computer.

Not tested: a physical microphone, several displays, other scaling, other apps, and 20 runs of each task.

## Local speech

**Tested here, 2026-12-24.** The build extracts Whisper binaries and the quantized base model from the
[pinned release](https://github.com/saadkamal/opensky/releases/tag/v0.9.14). The
[build helper](../windows/speech.cjs) checks the archive SHA-256 and model digest. No global install.
No credentials are copied. A second machine needs its own signed-in Codex CLI.

Automatic language detection misread a short English sample as Thai. English is now the default.
The optimized server transcribed an 11-second sample in 1.11 seconds after startup.
Physical microphone performance and pause sensitivity in a noisy room remain unverified.

## Live check

With the preview built, run the following with ELECTRON_RUN_AS_NODE unset. Allow the green
fixture to keep focus. The test starts two Electron processes and uses disposable temporary profiles.

```powershell
& .\.deps\opensky\node_modules\electron\dist\electron.exe "$PWD\windows\check.cjs" | Out-Host
```

[Live fixture](../windows/check.cjs) passed twice. The pinned target returned a 964 x 604 frame.
A 64 x 40 sample had 2,500 green pixels and zero red pixels despite an overlapping red decoy.
The bundled Windows helper found Next, invoked it and read Done. Resizing invalidated the grant.
The fixture uses a separate process for the target because Electron identified same-process windows
with a different source suffix. No fallback to title matching or display capture was introduced.

The [stock Electron benchmark](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/scripts/desktop-bench-window.js)
also passed. The shortcut opened the packaged command bar with One window only shown.
The live fixture exercises the packaged modules directly. The complete interactive numbered-click flow,
other apps, physical microphone, additional DPI settings and macOS remain unverified.

## Earlier preview findings

**Tested here, 2026-12-24**, with scripts since removed.

- Selecting a window closed the Windows accessibility reader, then focus was read before the replacement was ready.
  Clearing the number overlay did the same. The current build no longer selects a window first.
  If controls come back empty on Windows, check reader startup.
- The [upstream guard](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/controls/guard.js#L710-L729)
  rejects one-window clicks without a verified button center. Local name matching avoided that on the practice window,
  and [the router](../shared/router.cjs) now does it on both systems.
- Other apps may expose custom controls without a native button action.
