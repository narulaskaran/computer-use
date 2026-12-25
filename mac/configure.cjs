const fs = require("node:fs"),
  path = require("node:path");
module.exports = (patch) => {
  for (const file of ["preview.cjs", "../shared/router.cjs"])
    fs.copyFileSync(
      path.resolve(__dirname, file),
      "app/" + path.basename(file),
    );
  // Some Electron AX groups reject ranged reads even at index zero.
  // Retry the same attribute, preserving all other named-search failures.
  patch(
    "app/controls/mac.js",
    "      if (code) {",
    `      if (code === -25201 && fn === children && named) {
        const list = copy(attribute, el, args[0]);
        if (list && type(list) !== arrayType) throw Error("Invalid AX children");
        return list;
      }
      if (code) {`,
  );
  patch(
    "app/controls/guard.js",
    "      await check(true);",
    `      await check(true);
      if (item?.previewRecheck) {
        await item.previewRecheck();
        signal.throwIfAborted();
      }`,
  );
  const main = (a, b) => patch("app/main.js", a, b);
  main(
    "    packagedWhisper();",
    `
    Object.assign(config,{provider:"chatgpt",models:{chatgpt:"gpt-6-luna"},voice:true,onboarded:true});
    if(process.argv.includes("--permission-status")){
      const p=require("electron").systemPreferences;
      console.log(JSON.stringify({accessibility:p.isTrustedAccessibilityClient(false),screen:p.getMediaAccessStatus("screen"),microphone:p.getMediaAccessStatus("microphone")}));
      return app.exit(0);
    }
    if(process.argv.includes("--import-jev-key")){
      try {
        const key=fs.readFileSync(0,"utf8").trim();
        if(!/^sk-or-[a-zA-Z0-9_-]+$/.test(key)||!safeStorage.isEncryptionAvailable())throw Error("Storage unavailable");
        write({...config,routerSecret:safeStorage.encryptString(key).toString("base64")});
        return app.exit(0);
      }catch {return app.exit(2)}
    }
    packagedWhisper();`,
  );
  main(
    "function change(name, value) {",
    `function change(name, value) {
    if (["oneWindow","reviewMode","automaticUpdates","autoListen","localVoice"].includes(name)) throw Error("Locked in this preview.");`,
  );
  main(
    "function write(next) {",
    `function write(next) {
   Object.assign(next,{oneWindow:true,localVoice:true,reviewMode:"all",autoListen:false,automaticUpdates:false,provider:"chatgpt",models:{chatgpt:"gpt-6-luna"}});`,
  );
  main(
    "function connect() {",
    'function connect() { throw Error("Use Ask Luna for a selected-window question.");',
  );
  main(
    "  const handled = manageLearning(input, editor);",
    `  if (spokenStop(input)||/^cancel[.!?]*$/i.test(input.trim())) return stop();
  if(isWorkflow(input)||learningCommand(input))return end("note","Workflows are disabled in this preview.");
  const handled = manageLearning(input, editor);`,
  );
  main(
    "  const step =\n    command === undefined",
    "  let step =\n    command === undefined",
  );
  main(
    "  const target = !step && pointTarget(input, config.language);",
    `  if(step?.action==="scroll")step={action:"press",text:step.dy>0?"pagedown":"pageup"};
  const target = !step && pointTarget(input, config.language);`,
  );
  main(
    "    if (saved) {",
    `    if(saved)throw Error("Workflows are disabled in this preview.");
    if(!step){
      arm();
      const answer=await require("./preview.cjs")(input,{guard,scope:windowOnly,current:()=>token===epoch,stop,act,media,
        key:()=>readKey("openrouter",config,safeStorage,{})});
      if(token===epoch)finish(answer,"note");
      return;
    }
    if (saved) {`,
  );
  main(
    "          : await act([step], !scopedVoice);",
    "          : await act([step], false);",
  );
  main(
    'if (!configured() || provider() !== "chatgpt" || live || busy || voice)',
    'if (windowOnly.active || !configured() || provider() !== "chatgpt" || live || busy || voice)',
  );
  patch(
    "app/controls/guard.js",
    'if (step.action === "press") return !safeKey.test(step.text);',
    'if (step.action === "press") return true;',
  );
  patch("app/bar.js", 'tr("One window only")', '"One window · Jev / Ask Luna"');
};
