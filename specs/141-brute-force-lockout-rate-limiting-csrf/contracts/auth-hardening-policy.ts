/**
 * SIAA-141 ([SEC-05]) — Auth Hardening Policy Contracts
 * Documents the canonical HTTP contracts for brute-force lockout (429),
 * CSRF protection (403), CSRF token bootstrap, and cookie security attributes.
 */

export type ProtectedAuthEndpoint =
  | "/api/v1/auth/login"
  | "/api/v1/staff/kiosk-auth"
  | "/api/v1/staff/admin-elevation";

export interface RateLimitPolicy {
  readonly maxFailedAttempts: 5;
  readonly slidingWindowSeconds: 900; // 15 minutes
  readonly progressiveLockoutSeconds: readonly [900, 1800, 3600]; // 15m, 30m, 60m
  readonly auditAction: "BRUTE_FORCE_LOCKOUT";
  readonly auditSeverity: "security_alert";
}

export interface RateLimitExceededResponse {
  timestamp: string;
  status: 429;
  error: "Too Many Requests";
  message: string;
  path: string;
  details: null;
}

export interface CsrfTokenResponse {
  csrfToken: string;
}

export interface CsrfProtectionPolicy {
  readonly cookieName: "XSRF-TOKEN";
  readonly headerName: "X-CSRF-Token";
  readonly enforcedMethods: readonly ["POST", "PUT", "PATCH", "DELETE"];
  readonly safeMethods: readonly ["GET", "HEAD", "OPTIONS", "TRACE"];
  readonly bypassForBearerJwt: true;
  readonly validateOriginOrRefererAgainstCorsAllowlist: true;
}

export interface CookieSecurityAttributes {
  readonly name:
    | "swift-session-role"
    | "swift-staff-session"
    | "swift_admin_elevated"
    | "swift-user-name"
    | "XSRF-TOKEN";
  readonly httpOnly: boolean;
  readonly secureInProd: true;
  readonly sameSite: "Lax" | "Strict";
  readonly path: "/";
}
