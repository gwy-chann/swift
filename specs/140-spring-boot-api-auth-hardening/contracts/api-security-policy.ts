/**
 * SIAA-140 API Security Policy & Sanitized Error Envelope Contract
 * Canonical specification for Spring Boot SecurityFilterChain, RBAC, Actuator, Swagger & CORS.
 */

export type SwiftStaffRole =
  | 'ADMIN'
  | 'CASHIER'
  | 'MECHANIC'
  | 'INVENTORY_CLERK'
  | 'STAFF';

export interface SanitizedErrorDetails {
  timestamp: string;
  status: 401 | 403 | 404 | 400 | 409 | 500;
  error: string;
  message: string;
  path: string;
  validationErrors?: string[] | null;
}

export interface HealthProbeUnauthenticatedResponse {
  status: 'UP' | 'DOWN' | 'OUT_OF_SERVICE' | 'UNKNOWN';
  // MUST NOT contain `components` or `details` for unauthenticated callers
  components?: never;
  details?: never;
}

export interface RouteAccessRule {
  pattern: string;
  methods?: Array<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS'>;
  access: 'PERMIT_ALL' | 'AUTHENTICATED' | 'ROLE_ADMIN' | 'ROLE_ADMIN_OR_CASHIER' | 'OWN_USER_OR_ADMIN' | 'DISABLED_404_IN_PROD';
}

export const SWIFT_BACKEND_SECURITY_MATRIX: RouteAccessRule[] = [
  { pattern: '/actuator/health/**', access: 'PERMIT_ALL' },
  { pattern: '/actuator/**', access: 'ROLE_ADMIN' },
  { pattern: '/swagger-ui/**', access: 'DISABLED_404_IN_PROD' },
  { pattern: '/swagger-ui.html', access: 'DISABLED_404_IN_PROD' },
  { pattern: '/v3/api-docs/**', access: 'DISABLED_404_IN_PROD' },
  { pattern: '/api/v1/auth/**', access: 'PERMIT_ALL' },
  { pattern: '/api/v1/staff/kiosk-auth', access: 'PERMIT_ALL' },
  { pattern: '/api/v1/staff/admin-elevation', access: 'PERMIT_ALL' },
  { pattern: '/api/v1/motomatcher/**', methods: ['GET'], access: 'PERMIT_ALL' },
  { pattern: '/api/v1/inventory/pricecheck', methods: ['GET'], access: 'PERMIT_ALL' },
  { pattern: '/api/v1/services/labor/**', methods: ['GET'], access: 'PERMIT_ALL' },
  { pattern: '/api/v1/admin/**', access: 'ROLE_ADMIN' },
  { pattern: '/api/v1/analytics/**', access: 'ROLE_ADMIN' },
  { pattern: '/api/v1/pos/**', access: 'ROLE_ADMIN_OR_CASHIER' },
  { pattern: '/api/v1/shifts/**', access: 'OWN_USER_OR_ADMIN' },
  { pattern: '/api/v1/staff/attendance-history', access: 'OWN_USER_OR_ADMIN' },
  { pattern: '/**', access: 'AUTHENTICATED' },
];

export const SWIFT_CORS_ALLOWED_HEADERS = [
  'Authorization',
  'Content-Type',
  'Accept',
  'Origin',
  'X-Requested-With',
  'X-CSRF-Token',
  'X-Request-Id',
] as const;
