# Data Model & Security Policy Schema: SIAA-143 ([SEC-07])

This feature introduces no PostgreSQL tables or Prisma schema changes. Instead, it defines strongly typed security header policy models and declarative gateway manifests used by `next.config.ts` and automated verification tests.

## 1. HTTP Security Header Model

```ts
export interface NextHttpHeader {
  key: string;
  value: string;
}

export interface SecurityHeaderPolicyOptions {
  nodeEnv?: string;
  supabaseUrl?: string;
}
```

### Canonical Security Headers Matrix

| Header | Production Value | Development Value | Emitted By |
| --- | --- | --- | --- |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Omitted in Next.js dev HTTP; emitted on Nginx HTTPS 443 | Nginx (HTTPS) & Next.js (`NODE_ENV=production`) |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' <supabase> <supabase-ws>; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` | Same without `upgrade-insecure-requests`, with `'unsafe-eval'` in `script-src` for React Fast Refresh | Nginx (HTTPS) & Next.js (`/:path*`) |
| `X-Frame-Options` | `DENY` | `DENY` | Nginx & Next.js |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | Nginx & Next.js |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | `strict-origin-when-cross-origin` | Nginx & Next.js |
| `Permissions-Policy` | `camera=(self), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()` | Same | Nginx & Next.js |

## 2. Nginx Gateway Hardening Manifest Model

```ts
export interface NginxRateLimitZoneContract {
  name: string;
  rate: string;
  burst: number;
  routes: readonly string[];
}

export interface GatewaySecurityManifest {
  nginxConfigPath: string;
  prodComposePath: string;
  tlsProtocols: readonly string[];
  maxBodySize: string;
  rateLimitStatus: number;
  internalAllowedCidrs: readonly string[];
  internalRestrictedLocations: readonly string[];
  rateLimitZones: {
    strict: NginxRateLimitZoneContract;
    standard: NginxRateLimitZoneContract;
  };
  requiredSecurityHeaders: readonly string[];
  suppressedResponseHeaders: readonly string[];
}
```
