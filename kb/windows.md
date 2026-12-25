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
Codex CLI 0.180.0 was already signed in via ChatGPT. New profiles default to GPT-6.1 Terra. Saved model choices take precedence.
No credentials are copied. A second machine needs its own signed-in Codex CLI.

1. Focus Practice and use Ctrl+Alt+Space to enter **use this window**.
2. Reopen the bar over Practice. Click the mic, ask **What does the button say?** and pause.
   After roughly one second of quiet, local Whisper transcribes the request and the bar submits it.
   Model requests send the text and selected-window images to OpenAI. Use a non-sensitive window.
3. Wait for listening to resume, then say **Click Next**. Review the target before allowing it.
   The microphone stays open but audio is ignored during processing, actions and approval.
4. Press Esc or the square Stop button, or say **Stop listening** while listening.
   Stop clears the selected window. Select it again before the next session.

**Tested here, 2026-12-24.** [Continuous voice test](../windows/check-flow.cjs) with GPT-6 Luna,
one simulated microphone stream and no Enter between commands. Show numbers displayed the overlay,
then What does the button say returned Next. The square stopped capture. The [voice loop](../windows/dictation.js)
drops short noise, stops instead of submitting a 20-second unfinished utterance, and ignores late transcripts.
Physical microphone performance and pause sensitivity in a noisy room remain unverified.

Automatic language detection misread a short English sample as Thai. English is now the default.
The optimized server transcribed an 11-second sample in 1.11 seconds after startup. The fallback
also passed. A simulated microphone passed through the bar worklet and local Whisper and recognized
Stop listening locally. Escape cancelled a second recording. A separate live Codex call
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
other apps, physical microphone, additional DPI settings and macOS remain unverified.

## Command bar regression check

**Tested here, 2026-12-24.** [Integrated check](../windows/check-flow.cjs) and direct Windows UI
test of the packaged preview. The window selection command closed the Windows accessibility reader
and then attempted to read focus before the replacement was ready. The same failure followed
clearing the number overlay. Both failures returned the selection instructions. The
[Windows patch](../windows/configure.cjs) waits for reader startup and rechecks the foreground
window and request lifetime. Selection notes stay visible. Voice mode submits after a pause.

With a disposable green window, synthetic speech produced both expected commands.
Show numbers displayed badge 1. Submitting What does the button say returned Next from Codex.
The packaged preview also passed the same commands via keyboard with the Practice window.
The shortcut brings up a separate floating bar. Replies appear there as text.

For a repeat run, quit the preview. From the repository root in Windows PowerShell, with
ELECTRON_RUN_AS_NODE unset, run the following. Focus the green test window when it opens.
The last command sends the test window and question to Codex. Omit --live for local checks.
Omit --speech and the first step for typed commands only.

```powershell
.\windows\fixtures.ps1
& .\.deps\opensky\node_modules\electron\dist\electron.exe "$PWD\windows\check-flow.cjs" --speech --live --luna | Out-Host
```

## Verified button clicks (2026-12-24)

**Tested here.** The Windows preview displayed the one-window restriction on the practice task.
The exact rejected action was not logged. The [upstream guard](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/controls/guard.js#L710-L729)
rejects scoped clicks without a verified button center. A plain click without coordinates is also unsupported.

[Local button resolution](../windows/button.cjs) uses a unique exact Windows accessibility label
for **Click Next**, or requires exactly one button for **Click the button**. The [integration](../windows/configure.cjs)
checks overlap, selects the native target and uses the existing reviewed action path. If the target is
ambiguous it requests numbered choices. No raw pointer fallback is enabled.

In the packaged Windows UI, typed **Click Next** opened a review for Next. Allow changed the card to
**Click received** and the button to Reset. **Click the button** then requested Reset. Allow restored
**Ready to try** and Next. No physical microphone was used. Four [regression tests](../windows/button.test.cjs)
passed with `node --test windows/button.test.cjs`. Other apps may expose custom controls without a native button action.
