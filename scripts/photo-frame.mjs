import sharp from "sharp";

// New uploads receive a photo-aware starting treatment. The hash makes each
// profile stable without imposing a repeating sequence on the gallery.
export async function suggestPhotoFrame(source, sourceHash) {
  const { data, info } = await sharp(source).rotate().resize(32, 32, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let red = 0, green = 0, blue = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    red += data[i]; green += data[i + 1]; blue += data[i + 2];
  }
  const count = data.length / info.channels;
  red = Math.round(red / count); green = Math.round(green / count); blue = Math.round(blue / count);
  const accent = `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  const brightness = (red + green + blue) / 3;
  const warmth = red - blue;
  const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
  const seed = Number.parseInt((sourceHash || accent.slice(1)).slice(0, 8), 16);
  const choices = brightness < 84
    ? ["ebony", "graphite", "oxblood", "slate"]
    : warmth > 22
      ? ["walnut", "mahogany", "copper", "terracotta", "driftwood"]
      : brightness > 168
        ? ["bone", "limestone", "champagne", "aluminum"]
        : blue > red + 16
          ? ["pewter", "slate", "aluminum", "graphite"]
          : saturation > 42
            ? ["sage", "copper", "oxblood", "brass"]
            : ["pewter", "brass", "driftwood", "limestone", "ebony"];
  const style = choices[seed % choices.length];
  const mats = brightness < 90 ? ["none", "charcoal", "none"] : ["none", "ivory", "linen", "slate", "none"];
  const mat = mats[(seed >>> 5) % mats.length];
  const width = 5 + ((seed >>> 10) % 19);
  const matWidth = mat === "none" ? 0 : 15 + ((seed >>> 15) % 26);
  const trim = ["none", "hairline", "double", "bead", "inlay"][(seed >>> 20) % 5];
  const corner = ["square", "soft", "cut"][(seed >>> 25) % 3];
  const angle = 12 + ((seed >>> 12) % 157);
  return { style, mat, accent, width, matWidth, trim, corner, angle };
}
