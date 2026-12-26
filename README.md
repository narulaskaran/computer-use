# Computer Use

Voice and screen control for Windows and macOS. Both desktop builds use the [same TypeScript application](src/). Edit the source here and rebuild. No separate Opensky checkout or patch step is needed.

## Where to start

- [Main process](src/main.ts) handles voice, shortcuts, settings and actions.
- [Command routing](src/router.cts) handles exact names locally and asks Jev about ambiguous commands. [Luna](src/codex.ts) can receive screen images for more complex tasks.
- [Windows](src/controls/windows.ts) and [Mac](src/controls/mac.ts) accessibility drivers share the [action guard](src/controls/guard.ts).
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

`npm run build` compiles the desktop sources into `app/` alongside the HTML, styles and native helpers. Edit TypeScript in `src/`. The generated JavaScript is ignored by Git. The compiler preserves CommonJS for Electron and plain scripts for sandboxed windows. Both platform packaging scripts run the compiler before staging the application.

`npm run typecheck` runs without emitting files. The [base configuration](tsconfig.json) checks the entire desktop app. The [strict configuration](tsconfig.strict.json) adds strict checks for routing, shortcuts, control mapping, action costs, preloads, audio and bar placement. Some provider and native interfaces still use dynamic types. The test suite and build tooling run in JavaScript.

The comparison uses simulated input. It reproduces two known unsafe headless clicks in the added-control and focus-change scenarios. See [the original comparison](kb/architecture.md).

Build on the target machine with `node windows/build.cjs` (Windows x64) or `node mac/build.cjs` (Apple silicon). Both stage output under `.deps/`. Use these build scripts for the preview identities and packaging.

## Upstream

This [GitHub fork](https://github.com/narulaskaran/computer-use) includes the Git history of [Opensky 0.9.14](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150) by Saad Kamal and Opensky contributors under the [MIT license](LICENSE). See the [archived upstream README](OPENSKY.md) for the original project. The original import is based on commit `1740d9e`. Upstream automatic updates are disabled.
