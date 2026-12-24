// The browser can download a tiny lossless copy of each surface mask.
// Keep the original bytes for the scoring server and older browsers.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { courses } from '../public/golf/v1/front-nine.mjs';
import { terrainUrl } from '../public/golf/v1/assets.mjs';

const masks = new Set();
for (const [course, { holes }] of Object.entries(courses)) {
  for (const { number } of holes) {
    const url = terrainUrl(number, 'lies.bin', course);
    url.search = '';
    masks.add(url.href);
  }
}
for (const mask of masks) {
  const data = await readFile(new URL(mask));
  await writeFile(new URL(mask + '.gz'), gzipSync(data, { level: 9 }));
}
