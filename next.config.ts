import type { NextConfig } from "next";
import { execFileSync } from "node:child_process";

function lastCommitTime(): string {
  try {
    return new Date(execFileSync("git", ["log", "-1", "--format=%cI"], { encoding: "utf8" }).trim()).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SITE_UPDATED_AT: lastCommitTime() },
  async headers() {
    return [{ source: "/starfield-reference-v1.webp", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  async rewrites() {
    return [{ source: "/golf", destination: "/golf/index.html" }];
  },
};

export default nextConfig;
