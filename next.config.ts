import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export so the whole app can be served from Firebase Hosting
  output: "export",
  images: { unoptimized: true },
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
