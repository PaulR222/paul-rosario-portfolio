import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const photos = JSON.parse(readFileSync(new URL("../src/data/photos.json", import.meta.url), "utf8"));

async function render(pathname) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${pathname}`, { headers: { accept: "text/html" } }), {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the portfolio", async () => {
  const response = await render("/");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Paul Rosario/);
});

test("server-renders the photography archive", async () => {
  const response = await render("/photography");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.doesNotMatch(html, /Paul R Photography/i);
  assert.doesNotMatch(html, /\d+ photographs/i);
  const photoPositions = photos.toSorted((a, b) => b.archiveNumber - a.archiveNumber).map((photo) => html.indexOf(photo.videoSrc ? `poster="${photo.src}"` : `src="${photo.src}"`));
  assert.ok(photoPositions.every((position) => position >= 0));
  assert.deepEqual(photoPositions, photoPositions.toSorted((a, b) => a - b));
  assert.doesNotMatch(html, /photo-number|data-archive-number/);
  assert.match(html, /photo-frame--walnut/);
  assert.match(html, /photo-frame--limestone/);
  assert.match(html, /photo-frame--graphite/);
  assert.match(html, /photo-frame--mat-ivory/);
  assert.equal(new Set(photos.map((photo) => [photo.frame.style, photo.frame.mat, photo.frame.width, photo.frame.matWidth, photo.frame.trim, photo.frame.corner].join("|"))).size, photos.length);
  assert.equal(new Set(photos.map((photo) => photo.frame.style)).size, 16);
  assert.match(html, /Sunlit hand wearing a silver watch on a steering wheel/i);
  assert.match(html, /photo-image/);
  assert.match(html, /2026-11-15-chicago-skyline-001\.mp4/);
  assert.match(html, /<video[^>]*autoPlay[^>]*loop[^>]*muted[^>]*playsInline/);
  assert.doesNotMatch(html, /photo-zoom-trigger|photo-lightbox/);
  assert.doesNotMatch(html, /Date unknown|Camera unknown|Unknown location/i);
  assert.doesNotMatch(html, /latitude|longitude/i);
});
