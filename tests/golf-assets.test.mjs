import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { courses } from '../public/golf/v1/front-nine.mjs';
import { terrainFile, terrainUrl } from '../public/golf/v1/assets.mjs';

test('compressed surface masks match scoring data for every hole', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(url)));
  for (const [course, { holes }] of Object.entries(courses)) {
    for (const { number } of holes) {
      const url = terrainUrl(number, 'lies.bin', course);
      const response = await terrainFile(url);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(url));
      const request = fetch.mock.calls.at(-1).arguments[0];
      assert.equal(request.pathname, url.pathname + '.gz');
      assert.equal(request.search, url.search);
    }
  }
});

test('unavailable or damaged compressed files fall back to raw data', async t => {
  const url = terrainUrl(1, 'lies.bin');
  const bytes = await readFile(url);
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  for (const failure of [new Response(null, { status: 404 }), new Response('truncated')]) {
    request.mock.mockImplementationOnce(async () => failure);
    const response = await terrainFile(url);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    assert.equal(request.mock.calls.at(-1).arguments[0].href, url.href);
  }
});

test('Alpine WebP textures preserve all original pixels', async () => {
  const { default: sharp } = await import('sharp');
  for (const name of ['grass', 'ridge', 'relief']) {
    const decode = async extension => {
      const path = new URL(`../public/golf/v1/alpine/assets/${name}.${extension}`, import.meta.url);
      return sharp(await readFile(path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    };
    const original = await decode('png');
    const optimized = await decode('webp');
    assert.equal(optimized.info.width, original.info.width);
    assert.equal(optimized.info.height, original.info.height);
    assert.ok(optimized.data.equals(original.data), name);
  }
});
