const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
assert.equal(
  process.cwd(),
  path.resolve(__dirname, "../.deps/ComputerUse-win/resources/app"),
);
const pkg = JSON.parse(fs.readFileSync("package.json"));
Object.assign(pkg, {
  name: "computer-use-preview",
  productName: "Computer Use Preview",
});
delete pkg.build;
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));
function patch(file, before, after) {
  const src = fs.readFileSync(file, "utf8");
  assert.equal(src.split(before).length, 2, before);
  fs.writeFileSync(
    file,
    src.replace(before, () => after),
  );
}
patch(
  "app/main.js",
  "const waylandOnly =",
  `
app.setAppUserModelId("dev.computeruse.preview");
const waylandOnly =`,
);
patch(
  "app/main.js",
  "if (server.incomplete && !app.isPackaged) return;",
  "if (server.incomplete) return;",
);
patch(
  "app/main.js",
  "    packagedWhisper();",
  `
    config = { onboarded:true, shortcut:"Control+Alt+Space", provider:"chatgpt", language:"en", ...config,
      models:{chatgpt:"gpt-6.1-terra", ...config.models},
      oneWindow:true, automaticUpdates:false, reviewMode:"all", asksLess:true,
      autoListen:false, localVoice:true };
    packagedWhisper();`,
);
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
patch(
  "app/main.js",
  'setupHandler("set",',
  `
setupHandler("dictate", async (event, data) => {
  if(!fromBar(event) || !windowOnly.active || !whisper || !config.localVoice ||
     !(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength>640000 || data.byteLength%640)
     throw Error("Local dictation unavailable");
  const wav = require("./speech").wave(Buffer.from(data),16000);
  return transcribe(wav,fetch,AbortSignal.timeout(60000),languageCode(config.language),tr);
});
setupHandler("set",`,
);
patch("app/preload.js", '"voice",', '"dictate", "voice",');
patch(
  "app/bar.js",
  "!!lesson || prefs?.oneWindow || prefs?.wayland",
  "!!lesson || (prefs?.oneWindow && !prefs?.packagedVoice) || prefs?.wayland",
);
patch(
  "app/bar.js",
  "function reset() {",
  fs.readFileSync(path.join(__dirname, "dictation.js"), "utf8") +
    "\nfunction reset() {\n  dictation=null;",
);
patch(
  "app/bar.js",
  'const session = await sky.invoke("voice", automatic, trialId);',
  `
  const local = prefs?.oneWindow && !automatic && !trialId;
  if(local) dictation={blocks:[],spoken:0,quiet:0};
  const session = local ? {rate:16000} : await sky.invoke("voice", automatic, trialId);`,
);
patch(
  "app/bar.js",
  'sky.send("audio", data);',
  'if(local) collectLocal(data); else sky.send("audio", data);',
);
patch(
  "app/bar.js",
  '$("stop").onclick = () => sky.send("stop");',
  '$("stop").onclick = () => dictation ? (dictation.pending ? reset() : finishLocal()) : sky.send("stop");',
);
patch(
  "app/bar.js",
  "if (e.isComposing) return;",
  `if (e.isComposing) return;
  if(dictation && ["Escape","Enter"].includes(e.key)){
    e.preventDefault();
    if(!e.repeat) e.key==="Escape"?reset():finishLocal();
    return;
  }`,
);
patch(
  "app/bar.js",
  '$("stop").hidden =',
  `$("stop").title = dictation && !dictation.pending ? "Finish dictation" : "Stop";
  $("stop").setAttribute("aria-label",$("stop").title);
  $("stop").hidden =`,
);
// Stop invalidates the Windows UIA reader. Wait for its replacement before
// reading focus, retaining the original window and session checks.
patch(
  "app/main.js",
  "    await windowOnly.select(intended);",
  `
    if (windows) await guard.access.warm(guard.signal);
    if (token !== epoch) return;
    await windowOnly.select(intended);`,
);
patch(
  "app/main.js",
  "      const intended = await (",
  `
      const beforeWarm = windows && frontNow();
      if (windows) await guard.access.warm(guard.signal);
      if (bar.isDestroyed() || token !== epoch) return;
      const intended = await (`,
);
patch(
  "app/main.js",
  "      candidate = intended;",
  `
      candidate = !windows || (beforeWarm && beforeWarm === frontNow()) ? intended : undefined;`,
);
patch(
  "app/main.js",
  "    const before = linux ? null : await identifyWindow();",
  `
    const before = linux ? null : await identifyWindow();
    // Clearing a numbered overlay also releases the UIA reader.
    if (windows && before) await guard.access.warm(guard.signal);`,
);
patch(
  "app/bar.js",
  '  if (kind === "missed" && !text)',
  `
  if (prefs?.oneWindow && kind === "note" && text) {
    show("idle");
    showReply(text);
    return announce(text);
  }
  if (kind === "missed" && !text)`,
);
fs.copyFileSync(path.join(__dirname, "button.cjs"), "app/button.cjs");
patch(
  "app/main.js",
  "  if (command === undefined) numbers.clear();",
  `
  const {buttonRequest,resolveButton}=require("./button.cjs");
  const names=windows && windowOnly.active ? buttonRequest(input,command) : null;
  if (names) command=undefined;
  if (command === undefined) numbers.clear();`,
);
patch(
  "app/main.js",
  "  if (!saved && !step && !configured() && !target) {",
  "  if (!names && !saved && !step && !configured() && !target) {",
);
patch(
  "app/main.js",
  "    if (saved) {",
  `    if (names) {
      const signal=guard.signal;
      const items=await guard.map({named:true});
      signal.throwIfAborted();
      const item=resolveButton(items,names,require("./controls/map").hit);
      if (!item) {
        const hint=await navigate("show");
        if (token===epoch) finish("No unique button matched. "+hint,"note");
        return;
      }
      await guard.select(item);
      signal.throwIfAborted();
      await act([{action:"click",x:item.x,y:item.y}]);
      if(token===epoch) finish("Clicked "+item.name,"note");
      return;
    }
    if (saved) {`,
);
