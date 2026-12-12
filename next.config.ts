import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Arena's HTTPS preview proxies the browser through a generated *.e2b.app host.
  allowedDevOrigins: ["*.e2b.app"],
};

export default nextConfig;
