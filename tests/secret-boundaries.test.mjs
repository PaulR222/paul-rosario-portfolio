import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { decryptResume } from "../src/lib/resume.mjs";

test("only ciphertext is tracked for the résumé", () => {
  const encrypted = readFileSync("private/portfolio/resume.enc");
  assert.ok(encrypted.length > 28);
  assert.equal(encrypted.includes(Buffer.from("%PDF-")), false);
  assert.equal(existsSync("private/portfolio/paul-rosario-resume.pdf"), false);
});

test("the résumé requires the right key and intact ciphertext", (t) => {
  const previous = process.env.PORTFOLIO_RESUME_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.PORTFOLIO_RESUME_KEY;
    else process.env.PORTFOLIO_RESUME_KEY = previous;
  });
  const key = randomBytes(32);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const pdf = Buffer.from("%PDF-test");
  const data = Buffer.concat([cipher.update(pdf), cipher.final()]);
  const sealed = Buffer.concat([nonce, cipher.getAuthTag(), data]);
  delete process.env.PORTFOLIO_RESUME_KEY;
  assert.throws(() => decryptResume(sealed));
  process.env.PORTFOLIO_RESUME_KEY = randomBytes(32).toString("hex");
  assert.throws(() => decryptResume(sealed));
  process.env.PORTFOLIO_RESUME_KEY = key.toString("hex");
  assert.deepEqual(decryptResume(sealed), pdf);
  sealed[sealed.length - 1] ^= 1;
  assert.throws(() => decryptResume(sealed));
});

test("only the main production site requires a key, and all projects scan public assets", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "website-build-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ["public", ".next/static", ".next/server/app", "private/portfolio"]) {
    mkdirSync(join(cwd, dir), { recursive: true });
  }
  writeFileSync(join(cwd, "private/portfolio/resume.enc"), randomBytes(80));
  const fake = randomBytes(24).toString("hex");
  function check(domain) {
    return spawnSync(process.execPath, [resolve("scripts/security/check-build.mjs")], {
      cwd, encoding: "utf8",
      env: { VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: domain, GEOCODING_API_KEY: fake },
    });
  }
  assert.equal(check("www.paulrosario.com").status, 1);
  assert.equal(check("paulrosario.com").status, 1);
  assert.equal(check("other.example.com").status, 0);
  writeFileSync(join(cwd, ".next/static/client.js"), Buffer.from(fake).toString("base64"));
  const result = check("other.example.com");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Potential secret/);
  assert.ok(!result.stderr.includes(fake) && !result.stdout.includes(fake));
});
