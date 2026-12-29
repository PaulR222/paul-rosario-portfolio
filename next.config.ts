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
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/golf": ["./public/golf/v1/terrain/*.bin", "./public/golf/v1/terrain/*layout.json", "./public/golf/v1/alpine/assets/*-Far.glb", "./public/golf/v1/alpine/terrain/*", "./public/golf/v1/kuroshio/terrain/*.bin", "./public/golf/v1/kuroshio/terrain/*layout.json"],
    "/paul-rosario-resume.pdf": ["./private/portfolio/resume.enc"],
    "/tower-defense/play": ["./private/tower-defense/game.html"],
  },
  env: { NEXT_PUBLIC_SITE_UPDATED_AT: lastCommitTime() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/tower-defense/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/studio/:file(.+\\.(?:pack|bin|webp|svg))",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/studio/:file(.+\\.mjs)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=300, must-revalidate" },
        ],
      },
      {
        source: "/golf/v1/vendor/:file(three\\.(?:module|core)\\.min\\.js)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/starfield-pattern-v1.svg",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  async rewrites() {
    return [{ source: "/golf", destination: "/golf/index.html" }];
  },
};

export default nextConfig;
