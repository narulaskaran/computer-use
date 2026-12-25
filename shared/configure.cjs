// Everything both desktop builds share. Platform folders hold native patches only.
const fs = require("node:fs"),
  path = require("node:path");
module.exports = (patch) => {
  for (const file of ["router.cjs", "apps.cjs", "aim.cjs"])
    fs.copyFileSync(path.join(__dirname, file), "app/" + file);
  const main = (a, b) => patch("app/main.js", a, b);

  // Our build must not be replaced by the upstream one.
  patch(
    "app/updates.js",
    "this.enabled = choice === true && this.app.isPackaged;",
    "this.enabled = false;",
  );
  patch(
    "app/updates.js",
    "async check(manual = true) {",
    "async check(manual = true) { return;",
  );

  // Defaults apply once. After that, Settings decides.
  main(
    "    packagedWhisper();",
    `    config = {
      shortcut: "Control+Alt+Space",
      ...config,
      ...(config.defaults !== 2 && {
        defaults: 2,
        onboarded: true,
        provider: "chatgpt",
        models: { ...config.models, chatgpt: "gpt-6-luna" },
        language: "en",
        voice: true,
        localVoice: true,
        autoListen: true,
        oneWindow: false,
        reviewMode: "matters",
        asksLess: true,
      }),
      automaticUpdates: false,
    };
    if (process.argv.includes("--permission-status")) {
      const p = require("electron").systemPreferences;
      console.log(
        JSON.stringify({
          accessibility: p.isTrustedAccessibilityClient(false),
          screen: p.getMediaAccessStatus("screen"),
          microphone: p.getMediaAccessStatus("microphone"),
        }),
      );
      return app.exit(0);
    }
    if (process.argv.includes("--import-jev-key")) {
      try {
        const key = fs.readFileSync(0, "utf8").trim();
        if (
          !/^sk-or-[a-zA-Z0-9_-]+$/.test(key) ||
          !safeStorage.isEncryptionAvailable()
        )
          throw Error("Storage unavailable");
        write({
          ...config,
          routerSecret: safeStorage.encryptString(key).toString("base64"),
        });
        return app.exit(0);
      } catch {
        return app.exit(2);
      }
    }
    packagedWhisper();`,
  );

  // One key turns the microphone on. It stays on until the same key, Escape
  // or “stop”.
  main(
    "      if (bar.isVisible() && bar.isFocused()) {",
    "      if (voice || (bar.isVisible() && bar.isFocused())) {",
  );
  main(
    "    listen && !bar.isVisible() && !visibility?.parked && !setup?.active;",
    "    listen && !visibility?.parked && !setup?.active;",
  );
  patch(
    "app/bar.js",
    '      if (mode === "paused") show("idle");\n      opened = true;',
    `      if (["paused", "done"].includes(mode)) show("idle");
      if ($("sheet").dataset.kind !== "offer") closeSheet();
      opened = true;`,
  );
  // The first time, macOS shows its own question about the microphone.
  patch(
    "app/bar.js",
    '  if (!["ready", "test"].includes(prefs.permissions.mic)) return;',
    '  if (!["ready", "test", "allow"].includes(prefs.permissions.mic)) return;',
  );

  // The fast path runs where Opensky already checks for a local answer, for
  // typed and spoken requests alike. False means that Luna looks instead.
  main(
    "async function run(input, command) {",
    `async function fast(text, ready) {
  if (await guard.point(text, config.language)) return tr("Marked");
  if (windowOnly.active) return false;
  await voiceHandoff;
  const token = epoch;
  const { signal } = guard;
  const check = () => {
    signal.throwIfAborted();
    if (token !== epoch) throw Error("Cancelled");
  };
  const send = async (step, localOnly) => {
    await aside();
    await act([step], localOnly);
  };
  // Whatever is under the bar can't be read or clicked, so it moves aside.
  let moved;
  const aside = async () => {
    await (moved ??= ready());
    check();
  };
  return require("./router.cjs").route(text, {
    signal,
    check,
    language: config.language,
    key: () => readKey("openrouter", config, safeStorage, {}),
    hit: require("./controls/map").hit,
    // The keyboard may only just be going back to the app. Ask until it's there.
    map: async (enough) => {
      await aside();
      const until = Math.max(performance.now() + 200, handedBack + 350);
      for (;;) {
        const items = await guard.map({ named: true });
        check();
        if (enough(items) || performance.now() >= until) return items;
        await delay(30);
      }
    },
    act: (step) => send(step, false),
    move: (step) => send(step, true),
    select: async (item) => {
      // The page can still be painting the last click. Nothing was sent if the
      // target changed, so look again. What someone approved is never retried.
      for (let left = 3; ; left--) {
        let sent = false;
        try {
          await guard.select(item);
          check();
          sent = true;
          return await act([{ action: "click", x: item.x, y: item.y }]);
        } catch (error) {
          check();
          const unsent = !sent || error.redrawn;
          if (!left || !unsent || guard.answered) throw error;
          await delay(100);
        }
      }
    },
  });
}
async function run(input, command) {`,
  );
  main(
    `      if (await guard.point(input, config.language)) {
        if (token === epoch) finish(tr("Marked"));
        return;
      }`,
    `      const quick = await fast(input, async () => {
        if (visibility.park()) await delay(55);
      });
      if (quick) {
        if (token === epoch) finish(quick);
        return;
      }`,
  );
  main(
    "    point: (text) => inPlace(() => guard.point(text, config.language)),",
    `    point: (text) =>
      inPlace(() =>
        fast(text, async () => {
          prepare();
          await settled;
        }),
      ),`,
  );
  patch(
    "app/codex.js",
    `      if (this.point && (await this.point(text))) {
        if (!this.closed && g === this.generation) this.done("Marked");
        return;
      }`,
    `      const quick = this.point && (await this.point(text));
      if (quick) {
        if (!this.closed && g === this.generation)
          this.done(quick === true ? "Marked" : quick);
        return;
      }`,
  );
  main(
    "  const handled = manageLearning(input, editor);",
    `  if (spokenStop(input)) return stop();
  const handled = manageLearning(input, editor);`,
  );
  patch(
    "app/codex.js",
    "    const { image: url, hint } = shot;",
    `    const { image: url } = shot;
    const hint = require("./aim.cjs").aim(url, shot.hint);`,
  );
  patch(
    "app/codex.js",
    "      const { image: imageUrl, hint, prompt } = shot;",
    `      const { image: imageUrl, prompt } = shot;
      const hint = require("./aim.cjs").aim(imageUrl, shot.hint);`,
  );
  // A click that was refused or declined is no reason to stop listening.
  main(
    "  let settled;\n  // Only when a request is on its way.",
    `  const halt = (message) => {
    const listening = voice;
    stop(message);
    if (!listening || !/^(?:Action cancelled|Paused · )/.test(message)) return;
    const token = epoch;
    setTimeout(() => {
      if (token === epoch && !voice && !busy && bar.isVisible()) ui("listen");
    }, 1500);
  };
  let settled;
  // Only when a request is on its way.`,
  );
  main(
    '      if (message.startsWith("Paused · ")) return stop(message);\n      // It ended',
    '      if (message.startsWith("Paused · ")) return halt(message);\n      // It ended',
  );
  main("    error: stop,\n    status:", "    error: halt,\n    status:");
  // A number was read off the screen, so it follows the same rule as a name.
  patch(
    "app/controls/guard.js",
    "    if (item?.number != null) return true;",
    "    if (item?.number != null && !item.name) return true;",
  );

  // Apps by name, in the words people use.
  const commands = (a, b) => patch("app/commands.js", a, b);
  commands(
    "// Keep the initial instructions and first-call correction in sync.",
    `const listedApps = [...appNames];
if (process.platform === "darwin")
  require("./apps.cjs")(programs, appNames, appName);
// Keep the initial instructions and first-call correction in sync.`,
  );
  commands(
    '                appNames.join(", "),',
    '                listedApps.join(", "),',
  );
  commands(
    '"Use open only for listed app and folder names. It cannot search. For an unlisted app,',
    `(process.platform === "darwin"
    ? "Use open only for listed app and folder names, or the exact name of another installed app. It cannot search. For an unlisted app that does not open,"
    : "Use open only for listed app and folder names. It cannot search. For an unlisted app,") + "`,
  );
  commands(
    "/^open (?:up )?(?:(?:my|the) )?([a-z ]+?)(?: (app|folder))?$/",
    "/^(?:open(?: up)?|launch|start|switch to|bring up) (?:(?:my|the) )?([a-z0-9 .&'+-]+?)(?: (app|folder))?$/",
  );
};
