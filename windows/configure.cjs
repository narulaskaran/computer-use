const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const macPreview =
  process.cwd() === path.resolve(__dirname, "../.deps/mac-preview");
if (!macPreview)
  assert.equal(
    process.cwd(),
    path.resolve(__dirname, "../.deps/ComputerUse-win/resources/app"),
  );
const pkg = JSON.parse(fs.readFileSync("package.json"));
Object.assign(pkg, {
  name: "computer-use-preview",
  productName: "Computer Use Preview",
});
if (macPreview) {
  // Update the existing Opensky install in place so its permissions carry over.
  pkg.productName = "Opensky";
  pkg.build.appId = "app.opensky.desktop.dev";
  pkg.build.extraResources = [{ from: "LICENSE", to: "OPENSKY-LICENSE.txt" }];
} else delete pkg.build;
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));
function patch(file, before, after) {
  const src = fs.readFileSync(file, "utf8");
  assert.equal(src.split(before).length, 2, before);
  fs.writeFileSync(
    file,
    src.replace(before, () => after),
  );
}
if (!macPreview)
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
let scopedVoice=null, voiceSequence=0;
setupHandler("beginScopedVoice", event=>{
  if(!fromBar(event)||!windowOnly.active||!whisper||busy||reviewing()||!config.localVoice||config.voice===false)
    throw Error("Local voice unavailable");
  watchEscape();
  scopedVoice={id:++voiceSequence,pin:windowOnly.pin};
  return scopedVoice.id;
});
setupHandler("dictate", async (event, data, id) => {
  if(!scopedVoice || scopedVoice.id!==id || !fromBar(event) || !windowOnly.active || !whisper || !config.localVoice ||
     !(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength>640000 || data.byteLength%640)
     throw Error("Local dictation unavailable");
  const wav = require("./speech").wave(Buffer.from(data),16000);
  return transcribe(wav,fetch,AbortSignal.timeout(60000),languageCode(config.language),tr);
});
setupHandler("set",`,
);
patch("app/preload.js", '"voice",', '"beginScopedVoice", "dictate", "voice",');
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
  if(local) {
    const id=await sky.invoke("beginScopedVoice");
    if(v!==version)return;
    dictation={id};newTurn(dictation);
    closeSheet();
  }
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
  '$("stop").onclick = () => dictation ? stopLocal("Voice off") : sky.send("stop");',
);
patch(
  "app/bar.js",
  "if (e.isComposing) return;",
  `if (e.isComposing) return;
  if(dictation && ["Escape","Enter"].includes(e.key)){
    e.preventDefault();
    if(e.key==="Escape")stopLocal("Voice off");
    return;
  }`,
);
patch(
  "app/bar.js",
  '$("stop").hidden =',
  `$("stop").title = dictation ? "Stop listening" : "Stop";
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
  if (dictation && dictation.pending) return resumeLocal({kind,text});
  if (prefs?.oneWindow && kind === "note" && text) {
    show("idle");
    showReply(text);
    return announce(text);
  }
  if (kind === "missed" && !text)`,
);
if (!macPreview) {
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
}
patch(
  "app/main.js",
  "  windowOnly.clear();",
  "  scopedVoice=null; windowOnly.clear();",
);
patch(
  "app/main.js",
  'if (!numbers.active) globalShortcut.unregister("Escape");',
  'if (!numbers.active && !scopedVoice) globalShortcut.unregister("Escape");',
);
patch(
  "app/main.js",
  'if (!busy && !voice) globalShortcut.unregister("Escape");',
  'if (!busy && !voice && !scopedVoice) globalShortcut.unregister("Escape");',
);
patch(
  "app/main.js",
  "if (!busy && !voice && !numbers.active)",
  "if (!busy && !voice && !numbers.active && !scopedVoice)",
);
patch(
  "app/main.js",
  "  const handled = manageLearning(input, editor);",
  `
  if(editor?.voiceSession!==undefined){
    if(!scopedVoice || scopedVoice.id!==editor.voiceSession)return;
    if(!windowOnly.active || !windowOnly.pin || scopedVoice.pin!==windowOnly.pin || busy || reviewing()){
      stop();return end("note",tr(lostWindow));
    }
    if(desktopCommand(input)||browserCommand(input)||isWorkflow(input))
      return end("note","Type this command outside voice mode.");
    rememberRequest(input);
    return run(input,request.number);
  }
  const handled = manageLearning(input, editor);`,
);
patch(
  "app/main.js",
  "          : await act([step], true);",
  "          : await act([step], !scopedVoice);",
);

patch(
  "app/bar.js",
  '  if (kind === "notice") return notice(problem);',
  `  if(dictation && ["notice","paused"].includes(kind)){reset();sky.send("stop");}
  if (kind === "notice") return notice(problem);`,
);
patch(
  "app/bar.js",
  "  if (e.metaKey || e.ctrlKey || e.altKey || [...e.key].length !== 1) return;",
  "  if (dictation || e.metaKey || e.ctrlKey || e.altKey || [...e.key].length !== 1) return;",
);

patch(
  "app/bar.js",
  'tr(typed ? "Send" : "Start listening")',
  'typed ? tr("Send") : prefs?.oneWindow ? "Start continuous voice (auto-send after a pause)" : tr("Start listening")',
);

if (macPreview) require("../mac/configure.cjs")(patch);
