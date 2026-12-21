import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Keep literal paths so the Next.js serverless file tracer includes each file.
export function portfolioBytes(file: "illustration" | "resume") {
  return file === "illustration"
    ? readFile(join(process.cwd(), "private/portfolio/paul-illustration.png"))
    : readFile(join(process.cwd(), "private/portfolio/paul-rosario-resume.pdf"));
}
