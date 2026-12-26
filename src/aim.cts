// Luna answers in pixels unless it is told the size of the picture. That missed
// 7 of 10 controls. With this sentence it hit all 10. See kb/macos.md.
function size(url: string): [number, number] | null {
  const data = /^data:image\/(?:png|jpeg);base64,(.+)$/s.exec(url)?.[1];
  if (!data) return null;
  const b = Buffer.from(data, "base64");
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47)
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  // Walk the JPEG segments up to the frame header.
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const kind = b[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind))
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
// Goes in front of whatever else is said about this picture.
function aim(url: unknown, hint: string) {
  const at = typeof url === "string" && size(url);
  if (!at) return hint;
  return [
    `This image is ${at[0]} by ${at[1]} pixels. Give positions in thousandths of its width and height (0 to 1000), never in pixels.`,
    hint,
  ]
    .filter(Boolean)
    .join("\n");
}
export = { aim, size };
