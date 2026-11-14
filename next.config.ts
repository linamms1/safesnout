import type { NextConfig } from "next";

// SafeSnout pages are per-user and always live from the database, so we use the
// classic dynamic rendering model rather than Cache Components.
const nextConfig: NextConfig = {
  experimental: {
    // Pet photos are uploaded through a server action (5 MB max file size).
    serverActions: { bodySizeLimit: "6mb" },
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
