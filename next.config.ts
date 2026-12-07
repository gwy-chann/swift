import type { NextConfig } from "next";
import path from "path";
import {
  resolveAllowedDevOrigins,
  resolveServerActionAllowedOrigins,
} from "./lib/security/origin-config";
import { buildNextRouteHeaders } from "./lib/security/security-headers";

const allowedDevOrigins = resolveAllowedDevOrigins(process.env);
const serverActionAllowedOrigins = resolveServerActionAllowedOrigins(process.env);

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
  async headers() {
    return buildNextRouteHeaders(process.env);
  },
};

export default nextConfig;
