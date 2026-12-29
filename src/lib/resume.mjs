import { createDecipheriv } from "node:crypto";

// Layout: 12-byte nonce, 16-byte authentication tag, ciphertext.
// This module and its key must stay on the server.
export function decryptResume(bytes) {
  const key = process.env.PORTFOLIO_RESUME_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(key) || bytes.length <= 28) {
    throw new Error("Résumé unavailable");
  }
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const pdf = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
  if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("Invalid résumé");
  return pdf;
}
