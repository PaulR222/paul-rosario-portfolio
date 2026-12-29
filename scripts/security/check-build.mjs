// Run after Next builds. Check the actual public output without logging any values.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { decryptResume } from "../../src/lib/resume.mjs";

const protectedNames = [
  "PORTFOLIO_RESUME_KEY", "PORTFOLIO_SESSION_KEY", "PORTFOLIO_FILE_KEY",
  "GEOCODING_API_KEY", "SITE_GATE_PASSWORD", "GOLF_DATABASE_URL", "TOWER_DEFENSE_PASSWORD",
];
const needles = [];
for (const name of protectedNames) {
  const value = process.env[name];
  if (!value || value.length < 8) continue;
  for (const encoded of new Set([value, encodeURIComponent(value), JSON.stringify(value).slice(1, -1), Buffer.from(value).toString("base64")])) {
    needles.push(Buffer.from(encoded));
  }
}

// Only the primary site needs a working download. Other deployments can
// run without its secret. The download route fails closed on those sites.
const primarySite = ["paulrosario.com", "www.paulrosario.com"].includes(process.env.VERCEL_PROJECT_PRODUCTION_URL);
if (process.env.VERCEL_ENV === "production" && (primarySite || process.env.PORTFOLIO_RESUME_KEY)) {
  const pdf = decryptResume(await readFile("private/portfolio/resume.enc"));
  needles.push(pdf, Buffer.from(pdf.toString("base64")));
}

let count = 0;
async function checkTree(root, renderedOnly = false) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      await checkTree(path, renderedOnly);
      continue;
    }
    if (renderedOnly && !/\.(html|rsc|body|txt|segment\.rsc|json)$/i.test(path)) continue;
    if (!entry.isFile()) throw new Error("Unexpected non-file in public output");
    const bytes = await readFile(path);
    if (needles.some(value => bytes.includes(value)) || bytes.subarray(0, 5).toString() === "%PDF-") {
      throw new Error("Potential secret or unapproved PDF in public output. Inspect the build privately.");
    }
    count++;
  }
}
await checkTree("public");
await checkTree(".next/static");
await checkTree(".next/server/app", true);
console.log("Checked %d public assets and rendered files.", count);
