// Mac bundle IDs and Windows program names of web browsers. Their address bars
// and tabs work alike.
const known =
  /^(?:com\.apple\.safari(?:technologypreview)?|com\.brave\.browser.*|com\.google\.chrome.*|org\.chromium\.chromium|com\.microsoft\.edgemac.*|org\.mozilla\.(?:firefox|nightly|firefoxdeveloperedition)|company\.thebrowser\.(?:browser|dia)|com\.vivaldi\.vivaldi|com\.operasoftware\.opera.*|com\.kagi\.kagimacos|app\.zen-browser\.zen|com\.duckduckgo\.macos\.browser|(?:chrome|msedge|brave|firefox|opera|vivaldi|arc|zen)\.exe)$/i;
const isBrowser = (id?: string) => !!id && known.test(id);

// The app that “browser” means on a Mac: the one in front if that is a browser,
// or else the default one. Both are names on disk without “.app”.
function browserApp(
  front: { id: string; file?: string } | null | undefined,
  standard: () => string,
) {
  const name = (file = "") => file.replace(/\.app$/i, "").trim();
  if (front && isBrowser(front.id) && name(front.file)) return name(front.file);
  try {
    return name(standard()) || "Safari";
  } catch {
    return "Safari";
  }
}

const sites: Record<string, string> = {
  youtube: "www.youtube.com",
  gmail: "mail.google.com",
  google: "www.google.com",
  "google docs": "docs.google.com",
  "google drive": "drive.google.com",
  "google calendar": "calendar.google.com",
  "google maps": "maps.google.com",
  github: "github.com",
  reddit: "www.reddit.com",
  wikipedia: "www.wikipedia.org",
  amazon: "www.amazon.com",
  netflix: "www.netflix.com",
  linkedin: "www.linkedin.com",
  twitter: "x.com",
};
// “Go to youtube.com” or “open Reddit”. Only a whole request that names one
// well-known site or a plain address. File names such as notes.md don't count.
function site(text: string) {
  const said = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!]+$/, "")
    .replace(/^(?:okay|ok),? /, "")
    .replace(/^(?:please )?(?:(?:can|could) you )?(?:please )?/, "")
    .replace(/,? please$/, "");
  const name =
    /^(?:go to|open(?: up)?|visit|navigate to|take me to|pull up) (.+?)(?: (?:website|site))?$/.exec(
      said,
    )?.[1];
  if (!name) return;
  if (Object.hasOwn(sites, name)) return "https://" + sites[name] + "/";
  const address = name.replace(/^https:\/\//, "").replace(/\/$/, "");
  if (
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|ai|edu|gov|tv|co|co\.uk)$/.test(
      address,
    )
  )
    return "https://" + address + "/";
}
export = { isBrowser, browserApp, site };
