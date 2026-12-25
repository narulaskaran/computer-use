# Windows preview

**Tested here, 2026-12-24** with the [build script](../windows/build.cjs), Node 24 x64 and
[Opensky 1740d9e](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150).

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

Focus Practice, press Ctrl+Alt+Space, enter **use this window**, then reopen the bar and enter
**show numbers**. Use **click 1** with the actual number on Next before labels expire.
Check the target before granting approval. Press Esc during a command to stop.

This unsigned local build has its own Computer Use Preview profile. It starts with one-window
mode and full review selected, automatic listening off and upstream updates disabled.
These are startup defaults. Built-in local shortcuts can bypass review.

## Local speech and Codex

**Tested here, 2026-12-24.** [Windows integration test](../windows/check-voice.cjs) and
[upstream speech checks](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/scripts/check-whisper.js).
The build extracts Whisper binaries and the quantized base model from the
[pinned release](https://github.com/saadkamal/opensky/releases/tag/v0.9.14). The
[build helper](../windows/speech.cjs) checks the archive SHA-256 and model digest. No global install.
Codex CLI 0.180.0 was already signed in via ChatGPT. The default for this profile is GPT-6.1 Terra.
No credentials are copied. A second machine needs its own signed-in Codex CLI.

1. Focus Practice and use Ctrl+Alt+Space to enter **use this window**.
2. Reopen the bar over Practice. Click the mic, ask **What does the button say?** and pause.
   Dictation ends after about 1.1 seconds of quiet or 20 seconds total. Enter or the square
   finishes early. Esc discards the recording. Leaving the bar cancels pending dictation.
3. Edit the draft if needed. Press Enter to submit. Try **Click Next** and check any approval.
   Local dictation runs on this PC. Submitted model requests include text and selected-window
   images sent to OpenAI. Avoid sensitive windows. No always-on listening.

Automatic language detection misread a short English sample as Thai. English is now the default.
The optimized server transcribed an 11-second sample in 1.11 seconds after startup. The fallback
also passed. A simulated microphone passed through the bar worklet and local Whisper to produce
an editable Stop listening draft. Escape cancelled a second recording. A separate live Codex call
correctly identified the blue app icon. No real microphone or private desktop content was used.

To reproduce, quit the preview and run the following with ELECTRON_RUN_AS_NODE unset.
Remove --live to skip the hosted icon question.

```powershell
& .\.deps\opensky\node_modules\electron\dist\electron.exe "$PWD\windows\check-voice.cjs" --live | Out-Host
```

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
other apps, physical microphone, end-to-end spoken control, additional DPI settings and macOS remain unverified.
