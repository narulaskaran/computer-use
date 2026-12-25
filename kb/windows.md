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
These are startup defaults. Built-in local shortcuts can bypass review. No speech server or local
model is bundled. Use typed local commands for this trial. No hosted account was configured.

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
other apps, model payloads, voice, additional DPI settings and macOS remain unverified.
