import type { NextConfig } from "next";
import path from "path";

const ALLOWED_PROXY_ORIGINS = [
  "sprint-bagged-quickly.ngrok-free.dev",
  "*.ngrok-free.dev",
  "*.ngrok-free.app",
  "*.trycloudflare.com",
  "localhost:3000",
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg"],
  turbopack: {
    root: path.resolve(__dirname),
  },
  allowedDevOrigins: ALLOWED_PROXY_ORIGINS,
  experimental: {
    serverActions: {
      allowedOrigins: ALLOWED_PROXY_ORIGINS,
    },
  },
};

export default nextConfig;
