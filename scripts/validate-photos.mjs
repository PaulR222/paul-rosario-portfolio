import path from "node:path";
import { stat } from "node:fs/promises";
import mouldings from "../src/data/frame-mouldings.json" with { type: "json" };
import sharp from "sharp";
import { exists, publicFilePath, readPhotos } from "./photo-utils.mjs";

const errors = [];
const photos = await readPhotos().catch((error) => {
  errors.push(`Cannot read photo data: ${error.message}`);
  return [];
});

if (!Array.isArray(photos)) errors.push("src/data/photos.json must contain an array.");
const ids = new Set();
const hashes = new Set();
const archiveNumbers = new Set();
const checkedImages = new Set();
const frameStyles = new Set(["ebony", "brass", "pewter", "walnut", "limestone", "copper", "bone", "sage", "oxblood", "driftwood", "graphite", "mahogany", "champagne", "slate", "terracotta", "aluminum"]);
const frameMats = new Set(["none", "ivory", "slate", "linen", "charcoal"]);
const frameTrims = new Set(["none", "hairline", "double", "bead", "inlay"]);
const frameCorners = new Set(["square", "soft", "cut", "step", "arch", "cove", "leaf", "scallop"]);

async function validateLocalImage(file, label) {
  if (checkedImages.has(file)) return;
  checkedImages.add(file);
  try {
    await sharp(file).stats();
  } catch (error) {
    errors.push(`${label} references an unreadable image: ${path.relative(process.cwd(), file)} (${error.message})`);
  }
}

for (const [index, photo] of (Array.isArray(photos) ? photos : []).entries()) {
  const label = `Photo ${index + 1}`;
  if (!photo || typeof photo !== "object") { errors.push(`${label} must be an object.`); continue; }
  if (!photo.id || typeof photo.id !== "string") errors.push(`${label} has no valid id.`);
  else if (ids.has(photo.id)) errors.push(`${label} duplicates id "${photo.id}".`);
  else ids.add(photo.id);
  if (!Number.isInteger(photo.archiveNumber) || photo.archiveNumber <= 0) errors.push(`${label} has no valid archiveNumber.`);
  else if (archiveNumbers.has(photo.archiveNumber)) errors.push(`${label} duplicates archiveNumber ${photo.archiveNumber}.`);
  else archiveNumbers.add(photo.archiveNumber);
  if (photo.sourceHash) {
    if (hashes.has(photo.sourceHash)) errors.push(`${label} duplicates an existing sourceHash.`);
    hashes.add(photo.sourceHash);
  }
  if (photo.frame && (
    !frameStyles.has(photo.frame.style) || !frameMats.has(photo.frame.mat) || !/^#[0-9a-f]{6}$/i.test(photo.frame.accent) ||
    !Number.isInteger(photo.frame.width) || photo.frame.width < 4 || photo.frame.width > 32 ||
    !Number.isInteger(photo.frame.matWidth) || photo.frame.matWidth < 0 || photo.frame.matWidth > 52 ||
    (photo.frame.mat === "none") !== (photo.frame.matWidth === 0) ||
    !frameTrims.has(photo.frame.trim) || !frameCorners.has(photo.frame.corner) ||
    !Number.isInteger(photo.frame.angle) || photo.frame.angle < 0 || photo.frame.angle > 180
  )) {
    errors.push(`${label} has an invalid frame treatment.`);
  }
  if (photo.frame?.moulding != null) {
    const name = photo.frame.moulding;
    if (typeof name !== "string" || !Object.hasOwn(mouldings, name)) {
      errors.push(`${label} has an invalid moulding name.`);
    } else {
      await validateLocalImage(path.resolve("public/frames", name + ".webp"), label);
    }
  }
  if (!photo.src || typeof photo.src !== "string") errors.push(`${label} has no valid src.`);
  else if (/^https?:\/\//.test(photo.src)) {
    // Hosted URLs are allowed; availability is intentionally not network-checked.
  } else {
    const file = publicFilePath(photo.src);
    if (!file) errors.push(`${label} uses an unsafe or unsupported local src: ${photo.src}`);
    else if (!(await exists(file))) errors.push(`${label} references a missing file: ${path.relative(process.cwd(), file)}`);
    else await validateLocalImage(file, label);
  }
  if (photo.dateTaken && Number.isNaN(Date.parse(photo.dateTaken))) errors.push(`${label} has an invalid dateTaken value.`);
  if (photo.videoSrc) {
    const file = publicFilePath(photo.videoSrc);
    if (!file || path.extname(file).toLowerCase() !== ".mp4" || !(await exists(file))) errors.push(`${label} has a missing or unsafe video: ${photo.videoSrc}`);
    else if ((await stat(file)).size === 0) errors.push(`${label} references an empty video: ${photo.videoSrc}`);
  }
  for (const field of ["width", "height"]) if (photo[field] != null && (!Number.isInteger(photo[field]) || photo[field] <= 0)) errors.push(`${label} has an invalid ${field}.`);
  for (const variant of photo.variants || []) {
    const file = publicFilePath(variant.src);
    if (!file || !(await exists(file))) errors.push(`${label} has a missing or unsafe variant: ${variant.src}`);
    else await validateLocalImage(file, label);
  }
}

if (errors.length) {
  console.error(`Photography validation failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Photography collection is valid (${photos.length} photo${photos.length === 1 ? "" : "s"}).`);
}
