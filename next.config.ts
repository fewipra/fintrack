import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Mengizinkan perangkat lain pada Wi-Fi lokal memuat resource dev Next.js.
  allowedDevOrigins: ["192.168.0.105"],
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
