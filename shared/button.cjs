// Resolve a direct command only against native controls in the pinned window.
// Keep the complete map for hit testing, including non-buttons.
function buttonRequest(text, number) {
  if (number !== undefined && number !== 0) return null;
  const match = /^(?:please )?click (.+)$/i.exec(
    text
      .trim()
      .toLowerCase()
      .replace(/[.!?]+$/, "")
      .replace(/\s+/g, " "),
  );
  if (!match || /^(?:number\b|[+#-]?\d)/.test(match[1])) return null;
  const name = match[1];
  if (/^(?:the |this |that )?button$/.test(name)) return [];
  const names = [name];
  if (name.endsWith(" button"))
    names.push(name.slice(0, -7).replace(/^the /, ""));
  return names;
}

function resolveButton(items, names, hit, choices = items) {
  const candidates = choices.filter(
    (item) =>
      item.role === "button" &&
      (!names.length || names.includes(item.name.toLowerCase())),
  );
  if (candidates.length !== 1) return null;
  const item = candidates[0];
  return hit(items, item.x, item.y) === item ? item : null;
}
module.exports = { buttonRequest, resolveButton };
