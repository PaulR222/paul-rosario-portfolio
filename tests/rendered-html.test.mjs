import assert from "node:assert/strict";
import test from "node:test";
import { accessories } from "../public/studio/accessories.mjs";
import { gunzipSync } from "node:zlib";
import { existsSync, readFileSync } from "node:fs";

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
  const html = await response.text();
  assert.match(html, /Paul Rosario/);
  assert.match(html, /<source[^>]+type="image\/avif"[^>]+640w/i);
  assert.match(html, /<img[^>]+src="\/paul-headshot\.jpg"/i);
  const caption = html.match(/<figure class="portfolio-portrait">.*?<figcaption[^>]*>(.*?)<\/figcaption>/s)?.[1];
  assert.ok(caption);
  assert.match(caption, /This is me\s*<br\s*\/?>(?:<!-- -->)?in <span>Japan<\/span>/);
  assert.match(caption, /<svg[^>]*aria-hidden="true"/);
});

test("server-renders the photography archive", async () => {
  const response = await render("/photography");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.doesNotMatch(html, /Paul R Photography/i);
  assert.doesNotMatch(html, /\d+ photographs/i);
  const orderedPhotos = photos.toSorted((a, b) => b.archiveNumber - a.archiveNumber);
  const photoPositions = orderedPhotos.map((photo) => html.indexOf(photo.videoSrc ? `poster="${photo.src}"` : `src="${photo.src}"`));
  assert.ok(photoPositions.every((position) => position >= 0));
  assert.deepEqual(photoPositions, photoPositions.toSorted((a, b) => a - b));
  assert.doesNotMatch(html, /<figcaption|photo-caption|photo-primary-meta|photo-secondary-meta/);
  assert.doesNotMatch(html, /photo-number|data-archive-number/);
  const entries = [...html.matchAll(/<article class="photo-entry">.*?<\/article>/gs)];
  assert.equal(entries.length, orderedPhotos.length);
  for (const [index, photo] of orderedPhotos.entries()) {
    const entry = entries[index][0];
    assert.ok(entry.includes(`photo-frame--${photo.frame.style} `));
    if (photo.videoSrc) {
      assert.ok(entry.includes(`<source src="${photo.videoSrc}"`));
      assert.match(entry, /<video[^>]*loop[^>]*muted[^>]*playsInline[^>]*preload="none"/);
    } else {
      assert.doesNotMatch(entry, /<video\b/i);
    }
    if (photo.frame.moulding) assert.ok(entry.includes(`data-moulding="/frames/${photo.frame.moulding}.webp"`));
    const landscape = !photo.videoSrc && (photo.rotateClockwise ? photo.height > photo.width : photo.width > photo.height);
    assert.match(entry, new RegExp(`photo-frame--mat-${landscape ? "none" : photo.frame.mat}\\b`));
    if (landscape) assert.match(entry, /--mat-width:0px/);
    if (photo.src.includes("glass-building-reflections")) assert.match(entry, /class="photo-image-rotation"/);
  }
  assert.match(html, /<img[^>]+srcSet="[^"]+640w/i);
  assert.match(html, /<img[^>]+loading="lazy"/i);
  assert.match(html, /photo-frame--walnut/);
  assert.match(html, /photo-frame--limestone/);
  assert.match(html, /photo-frame--graphite/);
  assert.match(html, /photo-frame--mat-ivory/);
  assert.equal(new Set(photos.map((photo) => [photo.frame.style, photo.frame.mat, photo.frame.width, photo.frame.matWidth, photo.frame.trim, photo.frame.corner].join("|"))).size, photos.length);
  assert.match(html, /Sunlit hand wearing a silver watch on a steering wheel/i);
  assert.match(html, /photo-image/);
  assert.equal([...html.matchAll(/<video\b/gi)].length, photos.filter((photo) => photo.videoSrc).length);
  assert.doesNotMatch(html, /<video[^>]*autoplay/i);
  assert.match(html, /aria-label="Previous photo"/);
  assert.match(html, /aria-label="Next photo"/);
  assert.equal([...html.matchAll(/<div class="photo-slide" hidden/g)].length, photos.length - 1);
  assert.doesNotMatch(html, /photo-zoom-trigger|photo-lightbox/);
  assert.doesNotMatch(html, /Date unknown|Camera unknown|Unknown location/i);
  assert.doesNotMatch(html, /latitude|longitude/i);
});

test("signed-out visitors see the gate and private files are not static assets", async () => {
  const page = await render("/portfolio");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /id="site-password"/);
  assert.doesNotMatch(html, /class="portfolio-showcase"/);

  for (const file of ["paul-illustration.png", "paul-rosario-resume.pdf"]) {
    for (const directory of ["public", "dist/client"]) {
      assert.equal(existsSync(new URL(`../${directory}/${file}`, import.meta.url)), false);
    }
    const response = await render(`/${file}`);
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), "http://localhost").pathname, "/portfolio");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});

test("server-renders the full-screen studio and accessible object controls", async () => {
  const response = await render("/desk");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<canvas[^>]*aria-label="Interactive 3D desk/);
  assert.match(html, /<source[^>]*portrait-sm\.webp[^>]*portrait\.webp/);
  assert.match(html, /<img[^>]*standing\.webp/);
  assert.match(html, /id="objects"/);
  assert.match(html, /<script[^>]+src="\/studio\/controls\.mjs"/);
  assert.match(html, /<script[^>]+src="\/studio\/geometry\.mjs"/);
  assert.match(html, /<button[^>]+aria-controls="picker"/);
  assert.doesNotMatch(html, /data-action="collection"|Next collection|changes the collection/i);
  assert.match(html, />Beginner</);
  assert.match(html, /Salt lamp/);
  assert.match(html, /data-action="weather" aria-label="Switch to sunny day"/);
  assert.match(html, /switches between a cold, rainy night and a sunny day/);
  assert.ok(existsSync(new URL("../public/studio/minato-fuji.webp", import.meta.url)));
  for (const action of ["weather", "height", "reset", "back", "previous", "next"]) {
    assert.match(html, new RegExp(`<button[^>]+data-action="${action}"[^>]*aria-label=`));
  }
  assert.match(html, /role="status"/);
  assert.match(html, /href="\/desk" aria-current="page"/);
  assert.doesNotMatch(html, />Play loop<|>Reset view</);
});

test("the studio ships the room, all object buttons and on-demand inspection meshes", async () => {
  function readSet(file) {
    const packed = readFileSync(new URL(`../public/studio/${file}.bin`, import.meta.url));
    const bytes = gunzipSync(packed);
    const end = 4 + bytes.readUInt32LE();
    const { meshes } = JSON.parse(bytes.toString("utf8", 4, end));
    let size = end;
    for (const { count, indices } of meshes) {
      assert.ok(count > 0 && indices > 0 && indices % 3 === 0);
      size += count * 10 + indices * (count > 65535 ? 4 : 2);
    }
    assert.equal(size, bytes.length, file);
    return meshes.map(mesh => mesh.id);
  }
  const studio = readSet("studio");
  const html = await (await render("/desk")).text();
  const items = [...html.matchAll(/<button[^>]*data-item="([^"]+)"/g)].map(match => match[1]);
  const structure = new Set(["room", "desk", "middle", "feet", "controller"]);
  const models = studio.filter(id => !structure.has(id));
  assert.deepEqual(items, ["lamp", "display", "keyboard", "mouse", "coffee", "notebook", "pen", "tacoma", "chair"]);
  assert.deepEqual(items.sort(), [...models, ...Object.keys(accessories())].sort());
  for (const id of models) assert.deepEqual(readSet(`details/${id}`), [id]);
});

test("both navigation templates show only Home, Photography, Golf and Desk", async () => {
  const links = [
    ["/", "Home"],
    ["/photography", "Photography"],
    ["/golf", "Golf"],
    ["/desk", "Desk"],
  ];
  for (const path of ["/", "/photography", "/golf", "/desk", "/portfolio", "/blog", "/tower-defense"]) {
    const html = path === "/golf"
      ? readFileSync(new URL("../public/golf/index.html", import.meta.url), "utf8")
      : await (await render(path)).text();
    const nav = html.match(/<nav\b[^>]*>.*?<\/nav>/s)?.[0];
    assert.ok(nav, path);
    const anchors = [...nav.matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)<\/a>/g)];
    assert.deepEqual(anchors.map(([, href, , label]) => [href, label]), links, path);
    for (const [, href, attrs] of anchors) {
      assert.equal(attrs.includes('aria-current="page"'), href === path, path);
    }
    assert.doesNotMatch(nav, /<details|<summary|Archive|Portfolio|Blog|Tower Defense|Coming soon/i);
    assert.doesNotMatch(html, /src="\/site-nav.js"/);
  }
});

test("Tower Defense protects the game even on direct requests", async () => {
  const page = await render("/tower-defense");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<h1>Tower Defense<\/h1>/);
  assert.match(html, /id="tower-password"/);
  assert.doesNotMatch(html, /<iframe|loadGameResources/);
  const game = await render("/tower-defense/play");
  assert.equal(game.status, 403);
  assert.match(game.headers.get("cache-control"), /no-store/);
  assert.match(game.headers.get("x-robots-tag"), /noindex/);
  for (const directory of ["public", "dist/client"]) {
    assert.equal(existsSync(new URL("../" + directory + "/tower-defense/game.html", import.meta.url)), false);
  }
});

test("public pages use short tab titles and identify Paul in link previews", async () => {
  for (const [path, tabTitle, subject] of [
    ["/", "Home", /photography/i],
    ["/photography", "Photography", /photography/i],
    ["/desk", "Desk", /desk/i],
    ["/golf", "Golf", /golf/i],
  ]) {
    const html = path === "/golf"
      ? readFileSync(new URL("../public/golf/index.html", import.meta.url), "utf8")
      : await (await render(path)).text();
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.equal(title, tabTitle, path);
    assert.ok(html.includes(`property="og:title" content="${tabTitle} | Paul Rosario"`), path);
    assert.match(description, subject);
    assert.ok(html.includes(`property="og:description" content="${description}"`), path);
    assert.doesNotMatch(html, /paid media growth|the landing spot/i);
    assert.ok(html.includes(`rel="canonical" href="https://www.paulrosario.com${path}"`));
  }
});
