import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { suggestPhotoFrame } from "../scripts/photo-frame.mjs";

test("a recurring subject color wins over neutral surroundings and a tiny brighter detail", async () => {
  const data = Buffer.alloc(72 * 72 * 3, 155);
  data.fill(Buffer.from([164, 24, 40]), 0, 3 * 72 * 8);
  data.fill(Buffer.from([0, 0, 255]), 0, 3 * 72);
  const source = await sharp(data, { raw: { width: 72, height: 72, channels: 3 } }).png().toBuffer();
  const frame = await suggestPhotoFrame(source, "1234abcd");
  assert.equal(frame.accent, "#a41828");
  assert.deepEqual(await suggestPhotoFrame(source, "1234abcd"), frame);
});

test("a neutral landscape keeps its tone and gets no mat or arch", async () => {
  const source = await sharp({ create: { width: 72, height: 36, channels: 3, background: "#787878" } })
    .greyscale().toColourspace("b-w").png().toBuffer();
  const frame = await suggestPhotoFrame(source, "ffffffff");
  assert.equal(frame.accent, "#787878");
  assert.equal(frame.mat, "none");
  assert.equal(frame.matWidth, 0);
  assert.notEqual(frame.corner, "arch");
});

test("new photos get a compatible lacquer or wood profile, with tall shapes reserved for portraits", async () => {
  for (const [color, expected] of [
    ["#de1722", ["rally", "cherry", "daybreak"]],
    ["#674324", ["walnut", "ash", "burl"]],
    ["#305df1", ["lapis", "lagoon"]],
    ["#25844d", ["forest", "ivy"]],
  ]) {
    const source = await sharp({ create: { width: 96, height: 60, channels: 3, background: color } }).png().toBuffer();
    const frame = await suggestPhotoFrame(source, "0002cafe");
    assert.ok(expected.includes(frame.moulding), color);
    assert.equal(frame.mat, "none");
  }
});
