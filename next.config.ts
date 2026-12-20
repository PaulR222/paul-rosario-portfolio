import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SITE_UPDATED_AT: new Date().toISOString() },
  async rewrites() {
    return [{ source: "/golf", destination: "/golf/index.html" }];
  },
};

export default nextConfig;
