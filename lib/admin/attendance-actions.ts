'use server';

import type {
  AdminStaffShift,
  AttendanceFilterState,
  AttendanceSummaryMetrics,
  DbStaffShift,
  ShiftStatus,
} from '../types/logs.ts';
import {
  computeAttendanceMetrics,
  computeElapsedShiftSeconds,
  filterAdminShifts,
  formatBreakDuration,
  formatSecondsToDuration,
  formatShiftDate,
  formatWallClockTime,
  isExtendedShift,
} from './attendance-utils.ts';
import { MOCK_ADMIN_SHIFTS } from './mock-data/attendance-mock.ts';

export interface GetAdminStaffAttendanceParams {
  limit?: number;
  offset?: number;
  searchQuery?: string;
  status?: 'all' | ShiftStatus;
  datePreset?: 'all' | 'today' | 'yesterday' | 'last_7_days' | 'last_30_days' | 'custom';
  startDate?: string;
  endDate?: string;
  profileId?: string;
}

export interface GetAdminStaffAttendanceResult {
  success: boolean;
  shifts: AdminStaffShift[];
  metrics: AttendanceSummaryMetrics;
  totalCount: number;
  error?: string;
}

const STATUS_LABELS: Record<DbStaffShift['status'], 'On Shift' | 'Break' | 'Completed'> = {
  on_shift: 'On Shift',
  break: 'Break',
  completed: 'Completed',
};

import { MOCK_STAFF_PROFILES } from '../mock-data/users.ts';
import { CANONICAL_DB_PROFILE_IDS } from '../staff/constants.ts';

const STAFF_METADATA_BY_PROFILE: Record<string, { name: string; role: string }> = {
  'c0000000-0000-0000-0000-000000000002': { name: 'Mike Morales', role: 'Cashier' },
  '00000000-0000-0000-0000-000000000002': { name: 'Mike Morales', role: 'Cashier' },
  'd0000000-0000-0000-0000-000000000003': { name: 'Dante Reyes', role: 'Mechanic' },
  '00000000-0000-0000-0000-000000000003': { name: 'Dante Reyes', role: 'Mechanic' },
  '00000000-0000-0000-0000-000000000004': { name: 'Rico Santos', role: 'Inventory Clerk' },
  'd0000000-0000-0000-0000-000000000004': { name: 'Rico Santos', role: 'Inventory Clerk' },
  '1d72a1c9-13c3-4dc1-a035-166299b4d060': { name: 'Elena Vance', role: 'Inventory Clerk' },
  'a0000000-0000-0000-0000-000000000001': { name: 'Carlos Rodriguez', role: 'Admin' },
  '00000000-0000-0000-0000-000000000001': { name: 'Carlos Rodriguez', role: 'Admin' },
  'c9e4d1e8-ac08-4215-852c-e5d8a01ff57c': { name: 'Rene Baterbonia', role: 'Cashier' },
};

// Also enrich with any profiles in MOCK_STAFF_PROFILES
for (const p of MOCK_STAFF_PROFILES) {
  STAFF_METADATA_BY_PROFILE[p.id] = { name: p.name, role: p.roleDisplay };
  const canonical = CANONICAL_DB_PROFILE_IDS[p.id];
  if (canonical) {
    STAFF_METADATA_BY_PROFILE[canonical] = { name: p.name, role: p.roleDisplay };
  }
}

/**
 * Maps a raw DbStaffShift row from PostgreSQL into an enriched AdminStaffShift.
 */
function mapDbRowToAdminShift(row: DbStaffShift): AdminStaffShift {
  const isClockedOut = Boolean(row.clock_out);
  const nowMs = Date.now();
  const rawDurationSeconds = row.duration_seconds ?? computeElapsedShiftSeconds(row.clock_in, row.clock_out, 0, nowMs);
  const { dateStr, isToday } = formatShiftDate(row.clock_in);

  const matchedMeta = row.profile_id ? STAFF_METADATA_BY_PROFILE[row.profile_id] : undefined;
  let resolvedName = row.staff_name || matchedMeta?.name || 'Staff Member';
  if (resolvedName === 'Maria Santos' || resolvedName === 'SWIFT Fast-Lane Cashier') {
    resolvedName = matchedMeta?.name || (resolvedName === 'SWIFT Fast-Lane Cashier' ? 'Mike Morales' : resolvedName);
  }
  const resolvedRole = matchedMeta?.role || 'Staff';

  const isOnBreak = row.status === 'break';
  let breakSeconds = row.break_duration_seconds ?? 0;
  if (isOnBreak && breakSeconds === 0 && row.updated_at) {
    const breakStartMs = new Date(row.updated_at).getTime();
    if (!Number.isNaN(breakStartMs)) {
      breakSeconds = Math.max(0, Math.floor((nowMs - breakStartMs) / 1000));
    }
  }
  const breakDuration = formatBreakDuration(breakSeconds, isOnBreak);

  return {
    id: row.id,
    profileId: row.profile_id,
    staffName: resolvedName,
    staffRole: resolvedRole,
    terminalId: row.terminal_id || 'Terminal #1',
    date: dateStr,
    isToday,
    timeIn: formatWallClockTime(row.clock_in),
    clockInIso: row.clock_in,
    timeOut: isClockedOut ? formatWallClockTime(row.clock_out) : '-- Active Shift --',
    clockOutIso: row.clock_out,
    duration: formatSecondsToDuration(rawDurationSeconds),
    durationSeconds: rawDurationSeconds,
    breakDuration,
    breakDurationSeconds: breakSeconds,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status] || 'Completed',
    isExtendedShift: isExtendedShift(rawDurationSeconds),
    notes: row.notes,
  };
}

function buildAttendanceFilterState(
  params?: GetAdminStaffAttendanceParams
): AttendanceFilterState {
  return {
    searchQuery: params?.searchQuery || '',
    statusFilter: params?.status || 'all',
    datePreset: params?.datePreset || 'all',
    startDate: params?.startDate,
    endDate: params?.endDate,
    selectedStaffId: params?.profileId,
  };
}

async function fetchShiftsFromSupabase(
  params: GetAdminStaffAttendanceParams | undefined,
  offset: number,
  limit: number
): Promise<{ data: DbStaffShift[]; count: number | null } | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return null;
  }

  try {
    const { createAdminClient, createClient } = await import('../supabase/server.ts');
    let supabase: ReturnType<typeof createAdminClient>;
    try {
      supabase = createAdminClient();
    } catch {
      supabase = (await createClient()) as unknown as ReturnType<typeof createAdminClient>;
    }

    let query = supabase
      .from('staff_shifts')
      .select('*', { count: 'exact' })
      .order('clock_in', { ascending: false });

    if (params?.profileId && params.profileId !== 'all') {
      query = query.eq('profile_id', params.profileId);
    }

    if (params?.status && params.status !== 'all') {
      query = query.eq('status', params.status);
    }

    const { data, count, error } = await query.range(offset, offset + limit - 1);

    if (error) {
      console.warn('[getAdminStaffAttendanceAction] Supabase query error:', error.message);
      return null;
    }

    const validData = ((data || []) as DbStaffShift[]).filter((r) => {
      if (r.status === 'completed') {
        if (r.duration_seconds === 0 || r.duration_seconds === null) {
          if (r.clock_in && r.clock_out) {
            const diffMs = Math.abs(new Date(r.clock_out).getTime() - new Date(r.clock_in).getTime());
            if (diffMs < 2000) return false;
          }
        }
        if (r.notes === 'End of shift' || r.notes === 'End of test shift') {
          return false;
        }
      }
      return true;
    });

    // SIAA-122 / FR-004: Ensure cumulative break duration is populated from staff_shift_audit_logs
    // when break_duration_seconds is 0 or null, or when actively on break
    if (validData.length > 0) {
      const shiftIdsNeedingAudit = validData
        .filter((r) => (!r.break_duration_seconds || r.break_duration_seconds === 0 || r.status === 'break'))
        .map((r) => r.id);

      if (shiftIdsNeedingAudit.length > 0) {
        try {
          const { data: auditLogs } = await supabase
            .from('staff_shift_audit_logs')
            .select('shift_id, action, created_at')
            .in('shift_id', shiftIdsNeedingAudit)
            .in('action', ['break_start', 'break_end', 'clock_out'])
            .order('created_at', { ascending: true });

          if (auditLogs && auditLogs.length > 0) {
            const breaksByShift = new Map<string, number>();
            const activeBreakStarts = new Map<string, number>();

            for (const log of auditLogs) {
              if (log.action === 'break_start') {
                activeBreakStarts.set(log.shift_id, new Date(log.created_at).getTime());
              } else if ((log.action === 'break_end' || log.action === 'clock_out') && activeBreakStarts.has(log.shift_id)) {
                const startMs = activeBreakStarts.get(log.shift_id)!;
                const endMs = new Date(log.created_at).getTime();
                const diffSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
                breaksByShift.set(log.shift_id, (breaksByShift.get(log.shift_id) || 0) + diffSec);
                activeBreakStarts.delete(log.shift_id);
              }
            }

            for (const row of validData) {
              const auditBreakSec = breaksByShift.get(row.id);
              if (auditBreakSec !== undefined && auditBreakSec > 0) {
                row.break_duration_seconds = Math.max(row.break_duration_seconds || 0, auditBreakSec);
              } else if (activeBreakStarts.has(row.id) && row.status === 'break') {
                const startMs = activeBreakStarts.get(row.id)!;
                const ongoingSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
                row.break_duration_seconds = (breaksByShift.get(row.id) || 0) + ongoingSec;
              }
            }
          }
        } catch (auditErr) {
          console.warn('[getAdminStaffAttendanceAction] Could not calculate break duration from audit logs:', auditErr);
        }
      }
    }

    return {
      data: validData,
      count: count ?? validData.length,
    };
  } catch (err) {
    console.warn(
      '[getAdminStaffAttendanceAction] Supabase connection issue, using mock baseline:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

let memoryAdminShifts: AdminStaffShift[] = [];

export async function resetMemoryAdminShifts(mode: 'complete_active' | 'clear_all' = 'complete_active'): Promise<void> {
  if (mode === 'clear_all') {
    memoryAdminShifts = [];
  } else {
    // Complete all active or on-break shifts so no staff remains actively clocked in
    memoryAdminShifts = MOCK_ADMIN_SHIFTS.map((shift) => {
      if (shift.status === 'on_shift' || shift.status === 'break') {
        return {
          ...shift,
          status: 'completed' as const,
          statusLabel: 'Completed' as const,
          timeOut: '05:00:00 PM',
          clockOutIso: shift.clockInIso
            ? new Date(new Date(shift.clockInIso).getTime() + 8 * 3600 * 1000).toISOString()
            : null,
          isToday: shift.isToday,
        };
      }
      return { ...shift };
    });
  }
}

/**
 * Server Action: Resets all staff attendance records and active shifts.
 * Closes or clears active shifts in public.staff_shifts and resets in-memory mock attendance.
 */
export async function resetStaffAttendanceAction(
  mode: 'complete_active' | 'clear_all' = 'complete_active'
): Promise<{ success: boolean; message: string }> {
  const { requireActionSession } = await import('../security/api-guard.ts');
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      message: auth.error,
    };
  }

  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
      const { createAdminClient } = await import('../supabase/server.ts');
      const supabase = createAdminClient();

      if (mode === 'clear_all') {
        await supabase
          .from('staff_shifts')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
      } else {
        await supabase
          .from('staff_shifts')
          .update({
            status: 'completed',
            clock_out: new Date().toISOString(),
          })
          .in('status', ['on_shift', 'break']);
      }
    }
  } catch (err) {
    console.warn('[resetStaffAttendanceAction] Supabase reset error:', err);
  }

  await resetMemoryAdminShifts(mode);

  try {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/admin/attendance');
    revalidatePath('/staff/clock');
    revalidatePath('/admin/pos');
    revalidatePath('/staff/pos');
  } catch {
    // Suppressed when outside Next.js request context
  }

  return {
    success: true,
    message: 'Staff attendance and active shifts successfully reset.',
  };
}

/**
 * Server Action: Fetches all staff shifts for the Admin Attendance & History page.
 * Leverages Supabase PostgreSQL staff_shifts table with graceful deterministic fallback.
 */
export async function getAdminStaffAttendanceAction(
  params?: GetAdminStaffAttendanceParams
): Promise<GetAdminStaffAttendanceResult> {
  const { requireActionSession } = await import('../security/api-guard.ts');
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      shifts: [],
      metrics: computeAttendanceMetrics([]),
      totalCount: 0,
      error: auth.error,
    };
  }

  const limit = params?.limit ?? 100;
  const offset = params?.offset ?? 0;
  const filterState = buildAttendanceFilterState(params);

  // 1. Try Supabase query if credentials exist
  const supabaseResult = await fetchShiftsFromSupabase(params, offset, limit);
  if (supabaseResult) {
    const enrichedShifts = supabaseResult.data.map(mapDbRowToAdminShift);
    const filteredShifts = filterAdminShifts(enrichedShifts, filterState);
    const metrics = computeAttendanceMetrics(enrichedShifts);

    return {
      success: true,
      shifts: filteredShifts,
      metrics,
      totalCount: supabaseResult.count ?? filteredShifts.length,
    };
  }

  // 2. Deterministic Mock Fallback
  const baseline = memoryAdminShifts.length > 0 ? memoryAdminShifts : MOCK_ADMIN_SHIFTS;
  const filtered = filterAdminShifts(baseline, filterState);
  const metrics = computeAttendanceMetrics(baseline);

  return {
    success: true,
    shifts: filtered.slice(offset, offset + limit),
    metrics,
    totalCount: filtered.length,
  };
}
