import sharp from "sharp";

// A restrained starting point for new uploads; individual entries can be curated later.
export async function suggestPhotoFrame(source) {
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
  if (brightness < 85) return { style: "deco", mat: "none", accent };
  if (warmth > 22) return { style: "walnut", mat: brightness > 145 ? "linen" : "ivory", accent };
  if (brightness > 170) return { style: "stone", mat: "slate", accent };
  if (blue > red + 18) return { style: "metal", mat: "none", accent };
  return { style: "gallery", mat: brightness > 125 ? "charcoal" : "ivory", accent };
}
