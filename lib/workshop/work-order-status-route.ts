import 'server-only';
import type { ResolvedSession } from '../auth/session-guards.ts';
import type { WorkOrderStatus } from '../types/service.ts';
import {
  buildApiErrorResponse,
  createSanitizedErrorResponse,
  requireApiSession,
  type StructuredErrorLogEntry,
} from '../security/api-guard.ts';
import { updateWorkOrderStatusSchema } from '../../specs/099-mechanic-workshop-queue/contracts/workshop-contracts.ts';
import { workOrderIdSchema } from '../../specs/142-harden-api-routes-server-actions-scanner/contracts/api-hardening.ts';

export interface WorkOrderStatusPatchDeps {
  resolveSession?: () => Promise<ResolvedSession>;
  updateStatus?: (
    orderId: string,
    status: WorkOrderStatus,
    notes?: string
  ) => Promise<{
    success: boolean;
    data?: { updatedAt?: string | Date };
    error?: string;
  }>;
  logError?: (entry: StructuredErrorLogEntry) => void;
}

const NO_STORE_JSON_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Content-Type': 'application/json',
};

/**
 * PATCH /api/v1/analytics/work-orders/[id]/status
 * Enforces:
 *  1. Authenticated Admin or Mechanic session (401/403)
 *  2. Zod validation of path `id` and JSON `{ status, notes }` (400)
 *  3. Sanitized error responses with structured server-side logging (never leaks raw err.message)
 */
export async function handleWorkOrderStatusPatch(
  request: Request,
  rawId: string,
  deps: WorkOrderStatusPatchDeps = {}
): Promise<Response> {
  const auth = await requireApiSession({
    allowedRoles: ['admin', 'staff'],
    allowedStaffRoles: ['admin', 'mechanic'],
    resolveSession: deps.resolveSession,
  });

  if (!auth.authorized) {
    return buildApiErrorResponse(auth.status, auth.code, auth.error);
  }

  try {
    const idParsed = workOrderIdSchema.safeParse(rawId);
    if (!idParsed.success) {
      return buildApiErrorResponse(
        400,
        'VALIDATION_ERROR',
        'Valid work order ID is required.'
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return buildApiErrorResponse(
        400,
        'INVALID_JSON',
        'Request body must be valid JSON.'
      );
    }

    const bodyParsed = updateWorkOrderStatusSchema.safeParse(rawBody);
    if (!bodyParsed.success) {
      return buildApiErrorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid work order status payload. Valid statuses: QUEUED, IN PROGRESS, PENDING_PARTS, COMPLETED, CANCELLED.'
      );
    }

    const updateStatus =
      deps.updateStatus ??
      (async (orderId: string, status: WorkOrderStatus, notes?: string) => {
        const { updateWorkshopOrderStatusAction } = await import(
          './workshop-actions.ts'
        );
        return updateWorkshopOrderStatusAction(orderId, status, notes);
      });

    const result = await updateStatus(
      idParsed.data,
      bodyParsed.data.status,
      bodyParsed.data.notes
    );

    if (!result.success) {
      return buildApiErrorResponse(
        400,
        'WORK_ORDER_STATUS_REJECTED',
        result.error || 'Unable to update work order status.'
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        orderId: idParsed.data,
        status: bodyParsed.data.status,
        updatedAt: result.data?.updatedAt ?? new Date().toISOString(),
      }),
      {
        status: 200,
        headers: NO_STORE_JSON_HEADERS,
      }
    );
  } catch (err) {
    return createSanitizedErrorResponse(err, {
      route: 'PATCH /api/v1/analytics/work-orders/[id]/status',
      code: 'WORK_ORDER_STATUS_UPDATE_FAILED',
      userMessage: 'Failed to update work order status.',
      log: deps.logError,
    });
  }
}
