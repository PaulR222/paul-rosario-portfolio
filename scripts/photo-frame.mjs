import sharp from "sharp";

// Favour a recurring pigment (paint, foliage, sky) over grey pavement and
// white highlights. Ignore tiny splashes of colour in otherwise neutral photos.
function samplePalette(data) {
  const bins = Array.from({ length: 12 }, () => ({ sum: [0, 0, 0], weight: 0, count: 0 }));
  const mean = [0, 0, 0];
  const pixels = data.length / 3;
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    mean[0] += r; mean[1] += g; mean[2] += b;
    const high = Math.max(r, g, b), chroma = high - Math.min(r, g, b);
    if (chroma < 24 || high < 48) continue;
    const hue = high === r ? (g - b) / chroma : high === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
    const bin = bins[(Math.round(hue * 2) + 12) % 12];
    const weight = chroma ** 2;
    bin.weight += weight;
    bin.count++;
    bin.sum[0] += r * weight; bin.sum[1] += g * weight; bin.sum[2] += b * weight;
  }
  const pigment = bins.filter(bin => bin.count >= pixels * .025).sort((a, b) => b.weight - a.weight)[0];
  const rgb = pigment ? pigment.sum.map(value => value / pigment.weight) : mean.map(value => value / pixels);
  const brightness = (mean[0] + mean[1] + mean[2]) / (3 * pixels);
  const accent = "#" + rgb.map(value => Math.round(value).toString(16).padStart(2, "0")).join("");
  return { rgb, accent, brightness };
}

// Analyse the small sample once during import. Use the hash to choose among
// compatible finishes, keeping the same photo stable across imports.
export async function suggestPhotoFrame(source, sourceHash) {
  const { data, info } = await sharp(source).rotate().resize(72, 72, { fit: "inside" })
    .toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { rgb: [red, green, blue], accent, brightness } = samplePalette(data);
  const seed = Number.parseInt((sourceHash || accent.slice(1)).slice(0, 8), 16);
  const landscape = info.width > info.height;
  const neutral = Math.max(red, green, blue) - Math.min(red, green, blue) < 24;
  let choices;
  if (neutral) choices = brightness < 110 ? ["ebony", "pewter", "graphite"] : ["limestone", "bone", "aluminum"];
  else if (green > red && green > blue) choices = ["sage", "driftwood", "brass"];
  else if (blue > red) choices = ["pewter", "slate", "aluminum", "graphite"];
  else if (red > green * 1.6) choices = ["oxblood", "mahogany", "copper"];
  else choices = ["walnut", "champagne", "terracotta", "brass"];

  const corners = ["cut", "soft", "step", "leaf", "cove", "scallop", "square"];
  if (!landscape) corners.push("arch");
  const corner = corners[(seed >>> 25) % corners.length];
  const mats = brightness < 90 ? ["none", "charcoal"] : ["ivory", "linen", "slate", "none"];
  const mat = landscape ? "none" : mats[(seed >>> 5) % mats.length];
  const trim = corner === "scallop" ? "hairline" : ["hairline", "double", "bead", "inlay"][(seed >>> 20) % 4];
  const width = (corner === "square" ? 11 : 16) + ((seed >>> 10) % 9);
  const matWidth = mat === "none" ? 0 : 16 + ((seed >>> 15) % 12);
  const angle = 12 + ((seed >>> 12) % 157);
  return { style: choices[seed % choices.length], mat, accent, width, matWidth, trim, corner, angle };
}
