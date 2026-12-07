/**
 * Contracts for SIAA-143 ([SEC-07]):
 * Nginx Strangler Gateway & Next.js HTTP Security Headers
 */

export interface NextHttpHeader {
  key: string;
  value: string;
}

export interface NextRouteHeaderRule {
  source: string;
  headers: NextHttpHeader[];
}

export interface NginxRateLimitZoneContract {
  name: 'swift_strict' | 'swift_api_standard';
  rate: string;
  burst: number;
  routes: readonly string[];
}

export interface GatewaySecurityManifest {
  nginxConfigPath: string;
  prodComposePath: string;
  tlsProtocols: readonly string[];
  maxBodySize: string;
  rateLimitStatus: 429;
  internalAllowedCidrs: readonly string[];
  internalRestrictedLocations: readonly string[];
  rateLimitZones: {
    strict: NginxRateLimitZoneContract;
    standard: NginxRateLimitZoneContract;
  };
  requiredSecurityHeaders: readonly string[];
  suppressedResponseHeaders: readonly string[];
}
