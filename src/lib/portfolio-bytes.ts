import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decryptResume } from "./resume.mjs";

// Keep literal paths so the Next.js serverless file tracer includes each file.
export async function portfolioBytes(file: "illustration" | "resume") {
  if (file === "illustration") return readFile(join(process.cwd(), "private/portfolio/paul-illustration.png"));
  const sealed = await readFile(join(process.cwd(), "private/portfolio/resume.enc"));
  return decryptResume(sealed);
}
