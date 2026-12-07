import type { NextConfig } from "next";
import path from "path";
import {
  resolveAllowedDevOrigins,
  resolveServerActionAllowedOrigins,
} from "./lib/security/origin-config";
import { buildNextRouteHeaders } from "./lib/security/security-headers";

const allowedDevOrigins = resolveAllowedDevOrigins(process.env);
const serverActionAllowedOrigins = resolveServerActionAllowedOrigins(process.env);
let springBackendUrl = (process.env.SPRING_BACKEND_URL ?? "").trim();
while (springBackendUrl.endsWith("/")) {
  springBackendUrl = springBackendUrl.slice(0, -1);
}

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
  async rewrites() {
    if (!springBackendUrl) {
      return [];
    }
    return {
      beforeFiles: [],
      afterFiles: [
        {
          source: "/api/v1/:path*",
          destination: `${springBackendUrl}/api/v1/:path*`,
        },
      ],
      fallback: [],
    };
  },
  async headers() {
    return buildNextRouteHeaders(process.env);
  },
};

export default nextConfig;
