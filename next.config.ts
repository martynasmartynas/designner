import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node:sqlite", "cheerio", "playwright"],
};

export default nextConfig;
