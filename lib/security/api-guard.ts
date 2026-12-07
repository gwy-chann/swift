import 'server-only';
import { getServerSession, type ResolvedSession } from '../auth/session-guards.ts';
import type { PortalRole } from '../auth/types.ts';

/**
 * Centralized API Route & Server Action Authorization Guard + Error Sanitizer
 * (SIAA-142 / SEC-06)
 *
 * Enforces explicit session + role verification and ensures raw internal error
 * messages / stack traces are never leaked to HTTP or Server Action clients.
 */

export interface RoleGuardOptions {
  /** Allowed portal roles ('admin' | 'staff'). Defaults to ['admin', 'staff']. */
  allowedRoles?: readonly PortalRole[];
  /**
   * Optional fine-grained staffRole allowlist (e.g. ['admin', 'mechanic']).
   * Portal 'admin' users always satisfy this check unless explicitly excluded.
   */
  allowedStaffRoles?: readonly string[];
  /** Injectable session resolver for deterministic testing */
  resolveSession?: () => Promise<ResolvedSession>;
}

export type SessionGuardResult =
  | {
      authorized: true;
      session: ResolvedSession;
    }
  | {
      authorized: false;
      status: 401 | 403;
      code: 'UNAUTHORIZED' | 'FORBIDDEN';
      error: string;
    };

export interface StructuredErrorLogEntry {
  event: 'api_error' | 'action_error';
  target: string;
  code: string;
  status?: number;
  errorName: string;
  reason: string;
  timestamp: string;
}

const NO_STORE_JSON_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Content-Type': 'application/json',
};

let testActionSessionResolver: (() => Promise<ResolvedSession>) | null = null;

/**
 * Test-only hook to inject a deterministic session resolver into `requireActionSession`.
 * Pass `null` to clear after each test.
 */
export function setActionSessionResolverForTesting(
  resolver: (() => Promise<ResolvedSession>) | null
): void {
  testActionSessionResolver = resolver;
}

function evaluateRoleAccess(
  session: ResolvedSession,
  options: RoleGuardOptions
): SessionGuardResult {
  if (!session.isAuthenticated || session.isInactive || !session.role) {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Authentication required.',
    };
  }

  const allowedRoles = options.allowedRoles ?? ['admin', 'staff'];
  if (!allowedRoles.includes(session.role)) {
    return {
      authorized: false,
      status: 403,
      code: 'FORBIDDEN',
      error: 'Insufficient permissions for this operation.',
    };
  }

  if (options.allowedStaffRoles && options.allowedStaffRoles.length > 0) {
    const normalizedAllowed = options.allowedStaffRoles.map((r) => r.toLowerCase());
    const normalizedStaffRole = (session.staffRole ?? session.role).toLowerCase();
    const isPortalAdmin = session.role === 'admin';
    if (!isPortalAdmin && !normalizedAllowed.includes(normalizedStaffRole)) {
      return {
        authorized: false,
        status: 403,
        code: 'FORBIDDEN',
        error: 'Insufficient role privileges for this operation.',
      };
    }
  }

  return { authorized: true, session };
}

/**
 * Strictly enforces session + role authorization on Next.js API Route Handlers.
 * Always fails closed (401/403) when unauthenticated or unauthorized.
 */
export async function requireApiSession(
  options: RoleGuardOptions = {}
): Promise<SessionGuardResult> {
  const resolver = options.resolveSession ?? getServerSession;
  try {
    const session = await resolver();
    return evaluateRoleAccess(session, options);
  } catch {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Authentication required.',
    };
  }
}

/**
 * Enforces session + role authorization on Next.js Server Actions.
 *
 * - In `production` and `development`: ALWAYS fails closed when no authenticated
 *   session is present or role is insufficient.
 * - In `test`: if `setActionSessionResolverForTesting` or `options.resolveSession`
 *   is provided, or `SWIFT_STRICT_ACTION_AUTH_IN_TEST === 'true'`, strictly enforces
 *   that session. Otherwise, when running outside a Next.js request context (where
 *   `next/headers` `cookies()` is unavailable), permits legacy unit tests to execute.
 */
export async function requireActionSession(
  options: RoleGuardOptions = {}
): Promise<SessionGuardResult> {
  const explicitResolver = options.resolveSession ?? testActionSessionResolver;
  if (explicitResolver) {
    try {
      const session = await explicitResolver();
      return evaluateRoleAccess(session, options);
    } catch {
      return {
        authorized: false,
        status: 401,
        code: 'UNAUTHORIZED',
        error: 'Authentication required.',
      };
    }
  }

  // Detect whether we are inside a Next.js request scope by checking cookies()
  let hasRequestScope = false;
  try {
    const { cookies } = await import('next/headers');
    await cookies();
    hasRequestScope = true;
  } catch {
    hasRequestScope = false;
  }

  if (
    !hasRequestScope &&
    process.env.NODE_ENV === 'test' &&
    process.env.SWIFT_STRICT_ACTION_AUTH_IN_TEST !== 'true'
  ) {
    return {
      authorized: true,
      session: {
        isAuthenticated: true,
        role: 'admin',
        staffRole: 'admin',
        userId: 'test-runner',
        userName: 'Test Runner',
        source: 'demo',
      },
    };
  }

  return requireApiSession(options);
}

/**
 * Builds a JSON error Response with `Cache-Control: no-store`.
 */
export function buildApiErrorResponse(
  status: number,
  code: string,
  error: string
): Response {
  return new Response(
    JSON.stringify({
      success: false,
      code,
      error,
    }),
    {
      status,
      headers: NO_STORE_JSON_HEADERS,
    }
  );
}

/**
 * Logs a structured server-side diagnostic entry and returns a sanitized HTTP
 * error Response that NEVER leaks raw `err.message`, stack traces, or SQL details.
 */
export function createSanitizedErrorResponse(
  err: unknown,
  options: {
    route: string;
    code?: string;
    status?: number;
    userMessage?: string;
    log?: (entry: StructuredErrorLogEntry) => void;
  }
): Response {
  const status = options.status ?? 500;
  const code = options.code ?? 'INTERNAL_SERVER_ERROR';
  const userMessage =
    options.userMessage ?? 'An unexpected server error occurred. Please try again.';

  const entry: StructuredErrorLogEntry = {
    event: 'api_error',
    target: options.route,
    code,
    status,
    errorName: err instanceof Error ? err.name : 'UnknownError',
    reason: err instanceof Error ? err.message : String(err),
    timestamp: new Date().toISOString(),
  };

  const logger =
    options.log ??
    ((logEntry: StructuredErrorLogEntry) => {
      console.error(`[API_ERROR] ${logEntry.target}`, JSON.stringify(logEntry));
    });
  logger(entry);

  return buildApiErrorResponse(status, code, userMessage);
}

/**
 * Logs a structured server-side diagnostic entry for a Server Action and returns
 * a safe generic client-facing error message (never raw `err.message`).
 */
export function sanitizeActionError(
  err: unknown,
  options: {
    action: string;
    code?: string;
    userMessage?: string;
    log?: (entry: StructuredErrorLogEntry) => void;
  }
): { code: string; error: string } {
  const code = options.code ?? 'INTERNAL_ACTION_ERROR';
  const userMessage =
    options.userMessage ?? 'Operation failed due to a server error. Please try again.';

  const entry: StructuredErrorLogEntry = {
    event: 'action_error',
    target: options.action,
    code,
    errorName: err instanceof Error ? err.name : 'UnknownError',
    reason: err instanceof Error ? err.message : String(err),
    timestamp: new Date().toISOString(),
  };

  const logger =
    options.log ??
    ((logEntry: StructuredErrorLogEntry) => {
      console.error(`[ACTION_ERROR] ${logEntry.target}`, JSON.stringify(logEntry));
    });
  logger(entry);

  return { code, error: userMessage };
}
