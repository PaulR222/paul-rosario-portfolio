import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/golf", destination: "/golf/index.html" }];
  },
};

export default nextConfig;
