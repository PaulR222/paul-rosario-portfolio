// Only use synthetic values. This job runs on untrusted pull requests.
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

const names = ["PORTFOLIO_RESUME_KEY", "PORTFOLIO_SESSION_KEY", "PORTFOLIO_FILE_KEY",
  "GEOCODING_API_KEY", "SITE_GATE_PASSWORD", "GOLF_DATABASE_URL", "TOWER_DEFENSE_PASSWORD"];
for (const name of names) process.env[name] = randomBytes(32).toString("hex");
process.env.VERCEL_ENV = "preview";
execFileSync("pnpm", ["exec", "next", "build", "--webpack"], { stdio: "inherit" });
await import("./check-build.mjs");
