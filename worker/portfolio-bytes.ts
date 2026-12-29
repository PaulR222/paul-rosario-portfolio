/// <reference types="vite/client" />
import illustration from "../private/portfolio/paul-illustration.png?inline";
import resume from "../private/portfolio/resume.enc?inline";
import { decryptResume } from "../src/lib/resume.mjs";

// Workers have no access to the repo filesystem. Bundle only in the server module.
export function portfolioBytes(file: "illustration" | "resume") {
  const dataUrl = file === "illustration" ? illustration : resume;
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  return file === "resume" ? decryptResume(bytes) : bytes;
}
