// Use an input file outside the repository. Never pass the key as a CLI argument.
import { createCipheriv, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { decryptResume } from "../src/lib/resume.mjs";

const key = process.env.PORTFOLIO_RESUME_KEY;
if (!process.argv[2] || !key || !/^[0-9a-f]{64}$/i.test(key)) {
  throw new Error("Provide an input PDF and a 32-byte hex PORTFOLIO_RESUME_KEY.");
}
const pdf = await readFile(process.argv[2]);
const nonce = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), nonce);
const ciphertext = Buffer.concat([cipher.update(pdf), cipher.final()]);
const sealed = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
if (!decryptResume(sealed).equals(pdf)) throw new Error("Résumé verification failed");
await writeFile(new URL("../private/portfolio/resume.enc", import.meta.url), sealed);
