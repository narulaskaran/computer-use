# Computer Use

Voice and screen control for Windows and macOS. Both desktop builds use the [same Electron application](app/). Edit the source here and rebuild. No separate Opensky checkout or patch step is needed.

## Where to start

- [Main process](app/main.js) handles voice, shortcuts, settings and actions.
- [Command routing](app/router.cjs) handles exact names locally and asks Jev about ambiguous commands. [Luna](app/codex.js) can receive screen images for more complex tasks.
- [Windows](app/controls/windows.js) and [Mac](app/controls/mac.js) accessibility drivers share the [action guard](app/controls/guard.js).
- [Windows build and practice window](kb/windows.md) and [Mac build and install](kb/mac-preview.md) describe prerequisites, permissions and live tests. The Mac install replaces the existing Opensky app.

The preview can control the whole computer. Read [what leaves the device](kb/mac-preview.md#use-it) before using it.

## Development

From the repository root with Node 24 and npm, run the offline checks after installing dependencies.

```sh
node scripts/check-lockfile.js
npm ci --ignore-scripts
npm run check
node prototype/compare.cjs
```

The comparison uses simulated input. It reproduces two known unsafe headless clicks in the added-control and focus-change scenarios. See [the original comparison](kb/architecture.md).

Build on the target machine with `node windows/build.cjs` (Windows x64) or `node mac/build.cjs` (Apple silicon). Both stage output under `.deps/`. Use these build scripts for the preview identities and packaging.

## Upstream

This independent fork includes the Git history of [Opensky 0.9.14](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150) by Saad Kamal and Opensky contributors under the [MIT license](LICENSE). See the [archived upstream README](OPENSKY.md) for the original project. Run `git diff 1740d9e HEAD -- app` to review our application changes. Upstream automatic updates are disabled.
