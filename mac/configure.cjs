module.exports = (patch) => {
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
  // While a window is captured, macOS replaces its title bar buttons with a
  // sharing pill. Ignore that corner, unless the click itself belongs there.
  // `win` is the selected window's size in points.
  patch(
    "app/controls/review.js",
    "function patchMatches(old, current, step, area) {",
    `const pill = { width: 92, height: 52 };
function patchMatches(old, current, step, area, win) {`,
  );
  patch(
    "app/controls/review.js",
    "  if (!first.length || first.length !== second.length) return false;",
    `  if (!first.length || first.length !== second.length) return false;
  let covered = () => false;
  if (win) {
    const full = nativeImage.createFromDataURL(old).getSize();
    const at = placeOf(full, step, area) || { x: 0, y: 0 };
    const w = (pill.width * full.width) / win.width,
      h = (pill.height * full.height) / win.height;
    const own =
      step.action.includes("click") &&
      (step.x * full.width) / 1000 < w &&
      (step.y * full.height) / 1000 < h;
    if (!own)
      covered = (i) =>
        at.x + ((i / 4) % size.width) < w &&
        at.y + Math.floor(i / 4 / size.width) < h;
  }`,
  );
  patch(
    "app/controls/review.js",
    "    if (differs(first, second, i) && ++different > limit) return false;",
    "    if (differs(first, second, i) && !covered(i) && ++different > limit)\n      return false;",
  );
  patch(
    "app/main.js",
    "  reviewMode,\n  patchMatches,",
    `  reviewMode,
  patchMatches: (old, now, step, area) =>
    patchMatches(old, now, step, area, windowOnly.active && windowOnly.pin?.frame),`,
  );
};
