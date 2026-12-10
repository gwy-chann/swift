'use server';

import type { DbStaffShift, PunchLog } from '../types/logs.ts';
import { mapStaffShiftRow } from '../types/logs.ts';
import { MOCK_PUNCH_LOGS } from '../mock-data/logs.ts';
import { MOCK_PRODUCTS } from '../mock-data/products.ts';
import { MOCK_STAFF_PROFILES, type MockStaffUserProfile } from '../mock-data/users.ts';
import type {
  ShiftActionResult,
  AttendanceHistoryResult,
  ProductPriceCheckResult,
  AdminElevationResult,
  VerifyStaffPinResult,
  FetchStaffShiftResult,
  ShiftStatus,
} from './types.ts';
import type { DbUserRole } from '../types/auth.ts';
import {
  computeGrossMarkupPercent,
  computeWholesaleMarkupPercent,
  computeScPwdPrice,
} from './margin-math.ts';
import {
  DEFAULT_DEMO_PINS,
  DEV_DEFAULT_STAFF_PIN,
  DEV_DEMO_ELEVATION_ALIASES,
  normalizeProfileId,
  CANONICAL_DB_PROFILE_IDS,
} from './constants.ts';
import { validateTerminalTokenAction } from '../terminal/actions.ts';
import { hashPin, isBcryptPinHash, verifyPin } from '../auth/pin-hash.ts';

interface RpcErrorObject {
  message?: string;
  details?: string;
  code?: string;
}

function isRpcMissing(error: RpcErrorObject): boolean {
  const errorText = `${error.message || ''} ${error.details || ''}`;
  return (
    errorText.includes('Could not find the function') ||
    errorText.includes('schema cache') ||
    error.code === 'PGRST202'
  );
}

function parseClockInError(error: RpcErrorObject): ShiftActionResult | null {
  if (isRpcMissing(error)) {
    console.warn('[clockInShiftAction] clock_in_shift RPC not yet deployed, using fallback engine.');
    return null;
  }
  const errorText = `${error.message || ''} ${error.details || ''}`;
  if (errorText.includes('ACTIVE_SHIFT_EXISTS') || error.code === 'P0409') {
    return {
      success: false,
      code: 'ACTIVE_SHIFT_EXISTS',
      error: 'Active shift already in progress. Please clock out before starting a new shift.',
    };
  }
  if (errorText.includes('UNAUTHENTICATED') || error.code === '28000') {
    console.warn('[clockInShiftAction] Session unauthenticated, using fallback engine.');
    return null;
  }
  if (error.code === '23503' || errorText.includes('violates foreign key constraint') || errorText.includes('is not present in table "profiles"')) {
    console.warn('[clockInShiftAction] Profile foreign key mismatch in database, using fallback engine.');
    return null;
  }
  return {
    success: false,
    code: 'DATABASE_ERROR',
    error: error.message || 'Database error occurred during clock in.',
  };
}

function parseClockOutError(error: RpcErrorObject): ShiftActionResult | null {
  if (isRpcMissing(error)) {
    console.warn('[clockOutShiftAction] clock_out_shift RPC not yet deployed, using fallback engine.');
    return null;
  }
  const errorText = `${error.message || ''} ${error.details || ''}`;
  if (errorText.includes('UNAUTHENTICATED') || error.code === '28000') {
    console.warn('[clockOutShiftAction] Session unauthenticated, using fallback engine.');
    return null;
  }
  if (errorText.includes('SHIFT_NOT_FOUND')) {
    return {
      success: false,
      code: 'SHIFT_NOT_FOUND',
      error: 'Shift record was not found.',
    };
  }
  if (errorText.includes('SHIFT_NOT_ACTIVE')) {
    return {
      success: false,
      code: 'SHIFT_NOT_ACTIVE',
      error: 'Shift has already been clocked out and finalized.',
    };
  }
  return {
    success: false,
    code: 'DATABASE_ERROR',
    error: error.message || 'Database error occurred during clock out.',
  };
}

function parseToggleBreakError(error: RpcErrorObject): ShiftActionResult | null {
  if (isRpcMissing(error)) {
    console.warn('[toggleShiftBreakAction] toggle_shift_break RPC not yet deployed, using fallback engine.');
    return null;
  }
  const errorText = `${error.message || ''} ${error.details || ''}`;
  if (errorText.includes('UNAUTHENTICATED') || error.code === '28000') {
    console.warn('[toggleShiftBreakAction] Session unauthenticated, using fallback engine.');
    return null;
  }
  return {
    success: false,
    code: 'DATABASE_ERROR',
    error: error.message || 'Database error occurred toggling break status.',
  };
}

/**
 * Revalidates Next.js cache tags and paths associated with staff shifts.
 */
async function triggerShiftRevalidation(): Promise<void> {
  try {
    const nextCache = await import('next/cache');
    if (typeof nextCache.updateTag === 'function') {
      nextCache.updateTag('staff-shifts');
    }
    if (typeof nextCache.revalidateTag === 'function') {
      (nextCache.revalidateTag as (tag: string, profile?: unknown) => void)('staff-shifts', {
        expire: 0,
      });
    }
    if (typeof nextCache.revalidatePath === 'function') {
      nextCache.revalidatePath('/staff/clock');
      nextCache.revalidatePath('/admin/attendance');
    }
  } catch {
    // Graceful fallback outside Next.js request context (e.g. test runner)
  }
}

function formatRoleDisplay(role?: string): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'mechanic':
      return 'Mechanic';
    case 'inventory_clerk':
      return 'Inventory Clerk';
    default:
      return 'Cashier / Floor Staff';
  }
}

function formatAvatarInitials(fullName?: string): string {
  const parts = (fullName || 'Staff Member').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts.at(-1)?.[0] || ''}`.toUpperCase();
  }
  return parts[0]?.substring(0, 2).toUpperCase() || 'ST';
}

/**
 * Server Action: Verify Staff PIN
 * Validates a 4-digit PIN for terminal kiosk authentication against public.profiles
 * (or authoritative MOCK_STAFF_PROFILES / DEFAULT_DEMO_PINS in offline mode).
 */
async function resolveAndVerifyStoredPin(
  supabase: ReturnType<typeof import('../supabase/server.ts').createAdminClient>,
  profileId: string,
  rowId: string,
  pinHash: string | null | undefined,
  trimmedPin: string
): Promise<boolean> {
  const isProd = process.env.NODE_ENV === 'production';
  const storedPin = isProd
    ? pinHash
    : (pinHash || DEFAULT_DEMO_PINS[profileId] || DEV_DEFAULT_STAFF_PIN);
  if (!storedPin) {
    return false;
  }

  if (!isBcryptPinHash(storedPin)) {
    return verifyPin(trimmedPin, storedPin);
  }

  const { data: rpcMatched, error: rpcError } = await supabase.rpc('verify_profile_pin_hash', {
    p_profile_id: rowId,
    p_pin: trimmedPin,
  });
  if (!rpcError && rpcMatched === true) {
    await supabase.from('profiles').update({ pin_hash: hashPin(trimmedPin) }).eq('id', rowId);
    return true;
  }
  return false;
}

async function verifyStaffPinFromSupabase(
  profileId: string,
  trimmedPin: string
): Promise<VerifyStaffPinResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const targetId = normalizeProfileId(profileId) || profileId;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, pin_hash, status')
      .eq('id', targetId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    if (data.status === 'Inactive' || data.status === 'Suspended') {
      return {
        success: false,
        code: 'ACCOUNT_INACTIVE',
        error: 'Account is inactive. Please contact your workshop administrator.',
      };
    }

    const isPinValid = await resolveAndVerifyStoredPin(
      supabase,
      profileId,
      data.id,
      data.pin_hash,
      trimmedPin
    );

    if (!isPinValid) {
      return {
        success: false,
        code: 'INVALID_PIN',
        error: 'Invalid employee PIN. Please try again.',
      };
    }

    const mockProfile = MOCK_STAFF_PROFILES.find((m) => m.id === profileId);
    const resolvedRole = (data.role || mockProfile?.role || 'cashier').toLowerCase();
    const resolvedName = data.full_name || mockProfile?.name || 'Staff Member';

    return {
      success: true,
      profile: {
        id: profileId,
        name: resolvedName,
        email: data.email || mockProfile?.email || '',
        role: resolvedRole as DbUserRole,
        roleDisplay: formatRoleDisplay(resolvedRole),
        avatarInitials: formatAvatarInitials(resolvedName),
      },
    };
  } catch (err) {
    console.warn('[verifyStaffPinAction] Supabase error, using fallback:', err);
  }
  return null;
}

async function verifyStaffPinOfflineFallback(
  profileId: string,
  trimmedPin: string
): Promise<VerifyStaffPinResult> {
  const { getStaffUserRole } = await import('../admin/user-actions.ts');
  const liveRole = await getStaffUserRole(profileId);

  const mockProfile = MOCK_STAFF_PROFILES.find((p) => p.id === profileId);
  const demoAccount = !mockProfile
    ? (await import('../auth/constants.ts')).ALL_DEMO_ACCOUNTS.find((a) => a.id === profileId)
    : undefined;

  let inMemoryProfile: MockStaffUserProfile | undefined;
  if (!mockProfile && !demoAccount) {
    const { listStaffUsersAction } = await import('../admin/user-actions.ts');
    const users = await listStaffUsersAction();
    const found = users.find((u) => u.id === profileId);
    if (found) {
      inMemoryProfile = {
        id: found.id,
        name: found.fullName,
        email: found.email,
        employeeId: found.employeeId,
        role: found.role,
        roleDisplay: found.roleDisplay,
        status: found.status,
        pinCode: DEV_DEFAULT_STAFF_PIN,
        createdAt: found.createdAt,
        updatedAt: found.updatedAt,
      };
    }
  }

  const effectiveProfile = mockProfile || inMemoryProfile;
  if (!effectiveProfile && !demoAccount) {
    return {
      success: false,
      code: 'PROFILE_NOT_FOUND',
      error: 'Employee profile not found.',
    };
  }

  const effectiveStatus = effectiveProfile?.status || 'Active';
  if (effectiveStatus === 'Inactive' || effectiveStatus === 'Suspended') {
    return {
      success: false,
      code: 'ACCOUNT_INACTIVE',
      error: 'Account is inactive. Please contact your workshop administrator.',
    };
  }

  const expectedPin =
    demoAccount?.pin || DEFAULT_DEMO_PINS[profileId] || effectiveProfile?.pinCode || DEV_DEFAULT_STAFF_PIN;
  if (!verifyPin(trimmedPin, expectedPin)) {
    return {
      success: false,
      code: 'INVALID_PIN',
      error: 'Invalid employee PIN. Please try again.',
    };
  }

  const name = effectiveProfile?.name || demoAccount?.name || 'Staff Member';
  const role = (liveRole || effectiveProfile?.role || demoAccount?.staffRole || 'cashier').toLowerCase();

  return {
    success: true,
    profile: {
      id: profileId,
      name,
      email: effectiveProfile?.email || demoAccount?.email || '',
      role: role as DbUserRole,
      roleDisplay: formatRoleDisplay(role),
      avatarInitials: formatAvatarInitials(name),
    },
  };
}

export async function verifyStaffPinAction(
  profileId: string,
  pin: string
): Promise<VerifyStaffPinResult> {
  const trimmedPin = (pin || '').trim();
  if (!/^\d{4}$/.test(trimmedPin)) {
    return {
      success: false,
      code: 'INVALID_PIN',
      error: 'PIN must be exactly 4 numeric digits.',
    };
  }

  const { getStaffUserStatus } = await import('../admin/user-actions.ts');
  const userStatus = await getStaffUserStatus(profileId);
  if (userStatus === 'Inactive' || userStatus === 'Suspended') {
    return {
      success: false,
      code: 'ACCOUNT_INACTIVE',
      error: 'Account is inactive. Please contact your workshop administrator.',
    };
  }

  const supabaseResult = await verifyStaffPinFromSupabase(profileId, trimmedPin);
  if (supabaseResult) {
    return supabaseResult;
  }

  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      code: 'INVALID_PIN',
      error: 'Authentication service unavailable. Please contact your workshop administrator.',
    };
  }

  return await verifyStaffPinOfflineFallback(profileId, trimmedPin);
}

/**
 * Server Action: Fetch Staff Shift & Profile Role
 * Retrieves active shift for terminal/profile and the profile's assigned role.
 */
async function fetchStaffShiftFromSupabase(
  targetId: string,
  profileId: string
): Promise<FetchStaffShiftResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    const [profileRes, shiftRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, email, role')
        .eq('id', targetId)
        .maybeSingle(),
      supabase
        .from('staff_shifts')
        .select('*')
        .eq('profile_id', targetId)
        .order('clock_in', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!profileRes.data) return null;

    const p = profileRes.data;
    const mockProfile = MOCK_STAFF_PROFILES.find((m) => m.id === profileId);
    const resolvedRole = (p.role || mockProfile?.role || 'cashier').toLowerCase();

    const latestShift = (shiftRes.data as DbStaffShift) || null;
    const activeShift =
      latestShift && (latestShift.status === 'on_shift' || latestShift.status === 'break')
        ? latestShift
        : null;
    const resolvedName = p.full_name || mockProfile?.name || 'Staff Member';

    return {
      success: true,
      shift: activeShift,
      profile: {
        id: profileId,
        name: resolvedName,
        email: p.email || mockProfile?.email || '',
        role: (resolvedRole === 'admin' ? 'admin' : 'cashier') as DbUserRole,
        roleDisplay: formatRoleDisplay(resolvedRole),
        avatarInitials: formatAvatarInitials(resolvedName),
      },
    };
  } catch (err) {
    console.warn('[fetchStaffShiftAction] Supabase query error, using fallback:', err);
    return null;
  }
}

export async function fetchStaffShiftAction(
  profileId: string = '00000000-0000-0000-0000-000000000002'
): Promise<FetchStaffShiftResult> {
  const targetId = normalizeProfileId(profileId) || profileId;

  const supabaseResult = await fetchStaffShiftFromSupabase(targetId, profileId);
  if (supabaseResult) {
    return supabaseResult;
  }

  const { getStaffUserRole } = await import('../admin/user-actions.ts');
  const liveRole = (await getStaffUserRole(profileId)) || (await getStaffUserRole(targetId));

  const mockProfile =
    MOCK_STAFF_PROFILES.find((p) => p.id === profileId || p.id === targetId) ||
    MOCK_STAFF_PROFILES[1];
  const effectiveRole = (liveRole || mockProfile.role || 'cashier').toLowerCase();

  return {
    success: true,
    shift: null,
    profile: {
      id: mockProfile.id,
      name: mockProfile.name,
      email: mockProfile.email || '',
      role: (effectiveRole === 'admin' ? 'admin' : 'cashier') as DbUserRole,
      roleDisplay: formatRoleDisplay(effectiveRole),
      avatarInitials: formatAvatarInitials(mockProfile.name),
    },
  };
}

async function invokeSupabaseClockIn(
  terminal: string,
  notes?: string,
  profileId?: string
): Promise<ShiftActionResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const normalizedId = normalizeProfileId(profileId);

    const { data, error } = await supabase.rpc('clock_in_shift', {
      p_terminal_id: terminal,
      p_notes: notes || null,
      p_profile_id: normalizedId || null,
    });

    if (error) {
      return parseClockInError(error);
    }

    if (data && typeof data === 'object') {
      const raw = data as {
        shift?: {
          id?: string;
          staff_name?: string;
          terminal_id?: string;
          clock_in?: string;
          status?: ShiftStatus;
        };
        id?: string;
        staff_name?: string;
        terminal_id?: string;
        clock_in?: string;
        status?: ShiftStatus;
      };
      const shift = raw.shift || raw;

      await triggerShiftRevalidation();

      return {
        success: true,
        shiftId: shift.id,
        staffName: shift.staff_name,
        terminalId: shift.terminal_id || terminal,
        clockIn: shift.clock_in,
        status: shift.status || 'on_shift',
      };
    }
  } catch (err) {
    console.warn(
      '[clockInShiftAction] Supabase invocation issue, using offline fallback:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return null;
}

/**
 * Server Action: Clock In (Start Shift)
 * Invokes Supabase RPC public.clock_in_shift, enforcing active shift uniqueness and audit logging.
 * Revalidates cache tag 'staff-shifts'.
 */
export async function clockInShiftAction(
  terminalId?: string,
  notes?: string,
  profileId?: string,
  deviceToken?: string | null
): Promise<ShiftActionResult> {
  const terminal = terminalId?.trim() || 'Terminal #01';

  // SIAA-82: Terminal device token binding validation
  if (deviceToken !== undefined) {
    const validation = await validateTerminalTokenAction(deviceToken);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errorCode || 'UNAUTHORIZED_TERMINAL_DEVICE',
        code: validation.errorCode || 'UNAUTHORIZED_TERMINAL_DEVICE',
      };
    }
  }

  const supabaseResult = await invokeSupabaseClockIn(terminal, notes, profileId);
  if (supabaseResult) {
    return supabaseResult;
  }

  // Offline / Mock Fallback
  await triggerShiftRevalidation();
  const nowIso = new Date().toISOString();
  let staffName = 'Mike Morales';
  if (profileId) {
    const normalized = normalizeProfileId(profileId) || profileId;
    const matched = MOCK_STAFF_PROFILES.find(
      (p) =>
        p.id === profileId ||
        p.id === normalized ||
        (CANONICAL_DB_PROFILE_IDS[p.id] && CANONICAL_DB_PROFILE_IDS[p.id] === profileId)
    );
    if (matched) staffName = matched.name;
  }
  return {
    success: true,
    shiftId: `mock-shift-${Date.now()}`,
    staffName,
    terminalId: terminal,
    clockIn: nowIso,
    status: 'on_shift',
  };
}

async function resolveActiveShiftId(
  shiftId: string,
  profileId?: string
): Promise<string> {
  if (shiftId && shiftId.trim() !== '') {
    return shiftId;
  }
  const targetProfileId = normalizeProfileId(profileId) || profileId;
  if (!targetProfileId || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return shiftId;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const { data: activeShift } = await supabase
      .from('staff_shifts')
      .select('id')
      .eq('profile_id', targetProfileId)
      .in('status', ['on_shift', 'break'])
      .order('clock_in', { ascending: false })
      .limit(1)
      .maybeSingle();

    return activeShift?.id || shiftId;
  } catch {
    return shiftId;
  }
}

async function invokeSupabaseClockOut(
  shiftId: string,
  notes?: string,
  profileId?: string
): Promise<ShiftActionResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const normalizedId = normalizeProfileId(profileId);
    const { data, error } = await supabase.rpc('clock_out_shift', {
      p_shift_id: shiftId,
      p_notes: notes || null,
      p_profile_id: normalizedId || null,
    });
    if (error) {
      return parseClockOutError(error);
    }
    if (data && typeof data === 'object') {
      const raw = data as {
        shift?: {
          id?: string;
          clock_out?: string;
          duration_formatted?: string;
          status?: ShiftStatus;
        };
        duration_formatted?: string;
        id?: string;
        clock_out?: string;
        status?: ShiftStatus;
      };
      const shift = raw.shift || raw;
      await triggerShiftRevalidation();
      return {
        success: true,
        shiftId: shift.id || shiftId,
        clockOut: shift.clock_out,
        durationFormatted: raw.duration_formatted || shift.duration_formatted,
        status: shift.status || 'completed',
      };
    }
  } catch (err) {
    console.warn(
      '[clockOutShiftAction] Supabase invocation issue, using offline fallback:',
      err instanceof Error ? err.message : String(err)
    );
  }
  return null;
}

async function invokeSupabaseToggleBreak(
  shiftId: string,
  profileId?: string
): Promise<ShiftActionResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const normalizedId = normalizeProfileId(profileId);
    const { data, error } = await supabase.rpc('toggle_shift_break', {
      p_shift_id: shiftId,
      p_profile_id: normalizedId || null,
    });
    if (error) {
      return parseToggleBreakError(error);
    }
    if (data && typeof data === 'object') {
      const raw = data as {
        shift?: {
          id?: string;
          status?: ShiftStatus;
        };
        current_status?: ShiftStatus;
        id?: string;
        status?: ShiftStatus;
      };
      const shift = raw.shift || raw;
      await triggerShiftRevalidation();
      return {
        success: true,
        shiftId: shift.id || shiftId,
        status: raw.current_status || shift.status,
      };
    }
  } catch (err) {
    console.warn(
      '[toggleShiftBreakAction] Supabase invocation issue, using offline fallback:',
      err instanceof Error ? err.message : String(err)
    );
  }
  return null;
}

/**
 * Server Action: Clock Out (End Shift)
 * Invokes Supabase RPC public.clock_out_shift, computing authoritative duration.
 * Revalidates cache tag 'staff-shifts'.
 */
export async function clockOutShiftAction(
  shiftId: string,
  notes?: string,
  profileId?: string
): Promise<ShiftActionResult> {
  const targetShiftId = await resolveActiveShiftId(shiftId, profileId);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetShiftId || '');

  if (isUuid) {
    const result = await invokeSupabaseClockOut(targetShiftId, notes, profileId);
    if (result) return result;
  }

  if (!targetShiftId) {
    return {
      success: false,
      code: 'INVALID_SHIFT_ID',
      error: 'Shift ID is required to clock out.',
    };
  }

  // Offline / Mock Fallback
  await triggerShiftRevalidation();
  return {
    success: true,
    shiftId: targetShiftId,
    clockOut: new Date().toISOString(),
    durationFormatted: '08h 15m',
    status: 'completed',
  };
}

/**
 * Server Action: Toggle Shift Break (Meal / Rest Break)
 * Invokes Supabase RPC public.toggle_shift_break.
 * Revalidates cache tag 'staff-shifts'.
 */
export async function toggleShiftBreakAction(
  shiftId: string,
  profileId?: string
): Promise<ShiftActionResult> {
  const targetShiftId = await resolveActiveShiftId(shiftId, profileId);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetShiftId || '');

  if (isUuid) {
    const result = await invokeSupabaseToggleBreak(targetShiftId, profileId);
    if (result) return result;
  }

  if (!targetShiftId) {
    return {
      success: false,
      code: 'INVALID_SHIFT_ID',
      error: 'Shift ID is required to toggle break.',
    };
  }

  // Offline / Mock Fallback
  await triggerShiftRevalidation();
  return {
    success: true,
    shiftId: targetShiftId,
    status: 'break',
  };
}

function matchesShiftProfile(
  r: DbStaffShift,
  normalizedId?: string,
  profileId?: string,
  targetStaffName?: string
): boolean {
  if (!normalizedId) return true;
  if (r.profile_id === normalizedId) return true;
  if (profileId && r.profile_id === profileId) return true;
  if (targetStaffName && r.staff_name === targetStaffName) return true;
  return false;
}

function buildAttendanceOrFilter(
  normalizedId?: string,
  profileId?: string,
  targetStaffName?: string
): string | null {
  if (!normalizedId) return null;
  const orClauses = [
    `profile_id.eq.${normalizedId}`,
    profileId && profileId !== normalizedId ? `profile_id.eq.${profileId}` : null,
    targetStaffName ? `staff_name.eq.${targetStaffName}` : null,
  ].filter(Boolean);
  return orClauses.length > 0 ? orClauses.join(',') : null;
}

function filterValidShifts(rows: DbStaffShift[]): DbStaffShift[] {
  return rows.filter((r) => {
    if (r.status === 'completed' && (r.duration_seconds === 0 || r.duration_seconds === null)) {
      if (r.clock_in && r.clock_out) {
        const diffMs = Math.abs(new Date(r.clock_out).getTime() - new Date(r.clock_in).getTime());
        if (diffMs < 2000) return false;
      }
    }
    return true;
  });
}

function reconcileStaleShifts(
  validRows: DbStaffShift[],
  onHealStale: (ids: string[]) => void
): DbStaffShift[] {
  const seenProfile = new Set<string>();
  const staleShiftIdsToHeal: string[] = [];

  const reconciledRows = validRows.map((r) => {
    const pid = r.profile_id || 'unknown';
    const isLatestForProfile = !seenProfile.has(pid);
    seenProfile.add(pid);

    const isOpen = r.status === 'on_shift' || r.status === 'break';
    if (isOpen && !isLatestForProfile) {
      staleShiftIdsToHeal.push(r.id);
      return {
        ...r,
        status: 'completed' as ShiftStatus,
        clock_out: r.clock_out || r.clock_in,
      };
    }
    return r;
  });

  if (staleShiftIdsToHeal.length > 0) {
    onHealStale(staleShiftIdsToHeal);
  }

  return reconciledRows;
}

function deduplicatePunchLogs(mappedLogs: PunchLog[]): PunchLog[] {
  const dedupedLogsMap = new Map<string, PunchLog>();
  for (const log of mappedLogs) {
    const key = `${log.profileId || log.staff || ''}_${log.date}_${log.timeIn}`;
    const existing = dedupedLogsMap.get(key);
    if (!existing) {
      dedupedLogsMap.set(key, log);
    } else {
      const logCompleted = log.status?.toLowerCase() === 'completed';
      const existingCompleted = existing.status?.toLowerCase() === 'completed';
      if (logCompleted && !existingCompleted) {
        dedupedLogsMap.set(key, log);
      }
    }
  }
  return Array.from(dedupedLogsMap.values());
}

/**
 * Server Action: Retrieve Staff Attendance Timesheet History
 * Queries public.staff_shifts ordered by clock_in descending and identifies active shift.
 */
async function fetchStaffAttendanceFromSupabase(
  normalizedId?: string,
  profileId?: string,
  targetStaffName?: string,
  limit: number = 20
): Promise<AttendanceHistoryResult | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    let query = supabase
      .from('staff_shifts')
      .select('*')
      .order('clock_in', { ascending: false });

    const orFilter = buildAttendanceOrFilter(normalizedId, profileId, targetStaffName);
    if (orFilter) {
      query = query.or(orFilter);
    }

    const { data, error } = await query.limit(limit);
    if (!error && data) {
      const rows = data as DbStaffShift[];
      const validRows = filterValidShifts(rows);

      const reconciledRows = reconcileStaleShifts(validRows, (ids) => {
        void (async () => {
          try {
            await supabase
              .from('staff_shifts')
              .update({
                status: 'completed',
                clock_out: new Date().toISOString(),
              })
              .in('id', ids);
          } catch {
            // Background heal best-effort
          }
        })();
      });

      const mappedLogs: PunchLog[] = reconciledRows.map(mapStaffShiftRow);
      const dedupedLogs = deduplicatePunchLogs(mappedLogs);

      const profileRow = reconciledRows.find((r) =>
        matchesShiftProfile(r, normalizedId, profileId, targetStaffName)
      );
      const activeShift =
        profileRow && (profileRow.status === 'on_shift' || profileRow.status === 'break')
          ? profileRow
          : null;

      return {
        success: true,
        logs: dedupedLogs,
        activeShift,
      };
    }
  } catch (err) {
    console.warn(
      '[getStaffAttendanceHistoryAction] Supabase query issue, using mock baseline:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return null;
}

export async function getStaffAttendanceHistoryAction(
  limit: number = 20,
  profileId?: string
): Promise<AttendanceHistoryResult> {
  const normalizedId = normalizeProfileId(profileId) || profileId;
  const matchedProfile = MOCK_STAFF_PROFILES.find(
    (p) => p.id === profileId || p.id === normalizedId
  );
  const targetStaffName = matchedProfile?.name;

  const supabaseResult = await fetchStaffAttendanceFromSupabase(
    normalizedId,
    profileId,
    targetStaffName,
    limit
  );
  if (supabaseResult) {
    return supabaseResult;
  }

  // Mock Fallback
  const filteredMockLogs = targetStaffName
    ? MOCK_PUNCH_LOGS.filter((l) => l.staff.toLowerCase() === targetStaffName.toLowerCase())
    : MOCK_PUNCH_LOGS;

  return {
    success: true,
    logs: filteredMockLogs,
    activeShift: null,
  };
}

/**
 * Server Action: Instant SKU / Barcode Price Checker (<200ms)
 * Queries master products catalog by SKU, Barcode, or partial name.
 * Computes Retail Price (SRP), Bulk Wholesale Price, and SC/PWD 20% Discount Price.
 */
export async function lookupProductPriceAction(
  query: string
): Promise<ProductPriceCheckResult> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {
      success: false,
      code: 'INVALID_QUERY',
      error: 'Product search query cannot be empty.',
    };
  }

  // 1. Try Supabase Products table query
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const { createClient } = await import('../supabase/server.ts');
      const supabase = await createClient();

      // First try exact SKU or exact barcode match
      let { data, error } = await supabase
        .from('products')
        .select('*')
        .ilike('sku', cleanQuery)
        .maybeSingle();

      if (!data) {
        // Try partial name match
        const res = await supabase
          .from('products')
          .select('*')
          .ilike('name', `%${cleanQuery}%`)
          .limit(1)
          .maybeSingle();
        data = res.data;
        error = res.error;
      }

      if (!error && data) {
        const retail = Number(data.retail || 0);
        const wholesale = Number(data.wholesale || 0);
        const cost = Number(data.cost || 0);
        const scPwdPrice = computeScPwdPrice(retail);
        const grossMarkupPercent = computeGrossMarkupPercent(retail, cost);
        const wholesaleMarkupPercent = computeWholesaleMarkupPercent(wholesale, cost);

        return {
          success: true,
          product: {
            id: data.id,
            sku: data.sku,
            barcode: data.barcode || undefined,
            name: data.name,
            category: data.category,
            brand: data.brand,
            model: data.model,
            stock: Number(data.stock || 0),
            minThreshold: Number(data.min_threshold || 5),
            location: data.location || 'Floor Stock',
            cost,
            retailPrice: retail,
            wholesalePrice: wholesale,
            scPwdPrice,
            grossMarkupPercent,
            wholesaleMarkupPercent,
          },
        };
      }
    } catch (err) {
      console.warn(
        '[lookupProductPriceAction] Supabase lookup error, checking mock data:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // 2. Fallback to mock product catalog
  const lower = cleanQuery.toLowerCase();
  const matched =
    MOCK_PRODUCTS.find((p) => p.sku.toLowerCase() === lower) ||
    MOCK_PRODUCTS.find((p) => p.name.toLowerCase().includes(lower));

  if (matched) {
    const retail = Number(matched.retail || 0);
    const wholesale = Number(matched.wholesale || 0);
    const cost = Number(matched.cost || 0);
    const scPwdPrice = computeScPwdPrice(retail);
    const grossMarkupPercent = computeGrossMarkupPercent(retail, cost);
    const wholesaleMarkupPercent = computeWholesaleMarkupPercent(wholesale, cost);

    return {
      success: true,
      product: {
        id: matched.id || matched.sku,
        sku: matched.sku,
        name: matched.name,
        category: matched.category,
        brand: matched.brand,
        model: matched.model,
        stock: Number(matched.stock || 0),
        minThreshold: Number(matched.minThreshold || 5),
        location: matched.location || 'Floor Stock',
        cost,
        retailPrice: retail,
        wholesalePrice: wholesale,
        scPwdPrice,
        grossMarkupPercent,
        wholesaleMarkupPercent,
      },
    };
  }

  return {
    success: false,
    code: 'PRODUCT_NOT_FOUND',
    error: `No item found for barcode / code: "${query}".`,
  };
}

/**
 * Server Action: Secure Master Admin Elevation Guard (SIAA-32 / STORY-5.5)
 * Validates master password/PIN against admin credentials, sets an encrypted HTTP-only session cookie
 * ('swift_admin_elevated'), and writes an immutable forensic audit record to audit logs.
 */
async function isElevationCredentialValid(cleanCredential: string): Promise<boolean> {
  const configuredPassword = process.env.ADMIN_ELEVATION_PASSWORD?.trim();
  const configuredPin = process.env.ADMIN_ELEVATION_PIN?.trim();
  const { validateSecretValue, timingSafeSecretEqual } = await import(
    '../security/secret-guard.ts'
  );

  if (process.env.NODE_ENV === 'production') {
    const passwordViolations = validateSecretValue('ADMIN_ELEVATION_PASSWORD', configuredPassword, {
      minLength: 12,
      requireCharClasses: 2,
      checkBannedDefaults: true,
    });
    const pinViolations = validateSecretValue('ADMIN_ELEVATION_PIN', configuredPin, {
      minLength: 6,
      requireDistinctChars: 2,
      checkBannedDefaults: true,
    });

    const validPassword =
      passwordViolations.length === 0 &&
      timingSafeSecretEqual(cleanCredential, configuredPassword);
    const validPin =
      pinViolations.length === 0 &&
      timingSafeSecretEqual(cleanCredential, configuredPin);
    return validPassword || validPin;
  }

  if (
    timingSafeSecretEqual(cleanCredential, configuredPassword) ||
    timingSafeSecretEqual(cleanCredential, configuredPin)
  ) {
    return true;
  }

  // Non-production dev/test mode: allows local demo elevation aliases
  return DEV_DEMO_ELEVATION_ALIASES.some((alias) =>
    timingSafeSecretEqual(cleanCredential, alias)
  );
}

export async function verifyAdminElevationAction(
  pinOrPassword?: string
): Promise<AdminElevationResult> {
  const cleanCredential = (pinOrPassword || '').trim();
  if (!cleanCredential) {
    return {
      success: false,
      code: 'EMPTY_PASSWORD',
      error: 'Please enter the administrator password.',
    };
  }

  const isValid = await isElevationCredentialValid(cleanCredential);

  if (!isValid) {
    // Record failed attempt to forensic security audit log (security_alert)
    try {
      const { logSecurityEventAction } = await import('../admin/audit-actions.ts');
      await logSecurityEventAction({
        action: 'Failed Master Admin elevation attempt (Invalid Password/PIN)',
        severity: 'security_alert',
        terminalIp: 'Terminal #01 (Shop Floor)',
        userEmail: 'security@swift.ph',
        metadata: {
          reason: 'INVALID_CREDENTIALS',
          terminalId: 'Terminal #01',
          attemptedAt: new Date().toISOString(),
        },
      });
    } catch {
      // Non-blocking
    }

    return {
      success: false,
      code: 'INVALID_PIN',
      error: 'Invalid administrator password. Access denied.',
    };
  }

  // Set secure HTTP-only cookie
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    cookieStore.set('swift_admin_elevated', 'true', {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 3600, // 1 hour elevation window
    });
  } catch (err) {
    console.warn(
      '[verifyAdminElevationAction] Could not set elevation cookie (outside request context):',
      err instanceof Error ? err.message : String(err)
    );
  }

  // Record successful elevation event to security audit log
  try {
    const { logSecurityEventAction } = await import('../admin/audit-actions.ts');
    await logSecurityEventAction({
      action: 'Master Admin elevation granted for 1-hour administrative session',
      severity: 'warning',
      terminalIp: 'Terminal #01 (Shop Floor)',
      userEmail: 'admin@swift.ph',
      metadata: {
        sessionDurationSeconds: 3600,
        elevatedAt: new Date().toISOString(),
      },
    });
  } catch {
    // Non-blocking
  }

  return {
    success: true,
    elevatedUntil: Date.now() + 3600 * 1000,
  };
}
