import type { NextConfig } from "next";
import path from "path";
import {
  resolveAllowedDevOrigins,
  resolveServerActionAllowedOrigins,
} from "./lib/security/origin-config";

const allowedDevOrigins = resolveAllowedDevOrigins(process.env);
const serverActionAllowedOrigins = resolveServerActionAllowedOrigins(process.env);

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg"],
  turbopack: {
    root: path.resolve(__dirname),
  },
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  experimental: {
    serverActions: {
      allowedOrigins: serverActionAllowedOrigins,
    },
  },
};

export default nextConfig;
