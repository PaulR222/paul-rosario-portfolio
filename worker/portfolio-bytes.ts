/// <reference types="vite/client" />
import illustration from "../private/portfolio/paul-illustration.png?inline";
import resume from "../private/portfolio/paul-rosario-resume.pdf?inline";

// Workers have no access to the repo filesystem. Bundle only in the server module.
export function portfolioBytes(file: "illustration" | "resume") {
  const dataUrl = file === "illustration" ? illustration : resume;
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}
