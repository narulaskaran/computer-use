# Windows app

The app now behaves like the [Mac app](mac-preview.md): whole computer, one key press for a
continuous conversation, and approval only for steps that matter. Both come from the same
[shared patches](../shared/configure.cjs). **Not yet tested on Windows** as of 2026-12-25. The Windows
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
