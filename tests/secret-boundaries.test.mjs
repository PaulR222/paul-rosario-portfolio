import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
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
