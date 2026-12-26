// Only a standalone, unscoped selection may use the native Gmail shortcut.
// Leave follow-ups, visible-only requests and anything destructive to review.
const { execFile } =
  require("node:child_process") as typeof import("node:child_process");

function repository(text: string) {
  const match =
    /^(?:please )?select all (?:of )?(?:the )?([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([a-z0-9_.-]{1,100}) github (?:emails?|notifications?)[.!]?$/i.exec(
      text.trim().replace(/\s+/g, " "),
    );
  if (!match || /^\.{1,2}$/.test(match[2])) return;
  return match[1] + "/" + match[2];
}

async function selectRepository(
  program: string,
  slug: string,
  pid: number,
  signal: AbortSignal,
): Promise<string | false> {
  const result = await new Promise<string>((resolve, reject) => {
    execFile(
      program,
      [String(pid), slug],
      { signal, timeout: 6000, maxBuffer: 128 },
      (err, stdout) => {
        if (err && err.code !== "ENOENT")
          reject(Error("Paused · Check the Gmail selection."));
        else resolve(stdout.trim());
      },
    );
  });
  signal.throwIfAborted();
  if (result === "skip" || !result) return false;
  if (/^[1-9]\d?$/.test(result))
    return "Selected " + result + " conversations for " + slug + ".";
  throw Error(
    "Paused · Couldn’t verify the Gmail selection. Check the selected rows.",
  );
}
export = { repository, selectRepository };
