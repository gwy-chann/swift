'use server';

import type { PricingRules, PricingRulesAuditLog } from '../types/pricing.ts';
import { MOCK_PRICING_RULES } from '../mock-data/pricing.ts';
import { SWIFT_SEED_DATABASE } from '../mock-data/index.ts';
import { requireActionSession } from '../security/api-guard.ts';

// In-memory store for pricing rules, initialized from baseline mock data
let memoryPricingRules: PricingRules = {
  ...MOCK_PRICING_RULES
};

export interface PricingActionResult<T = PricingRules> {
  success: boolean;
  data?: T;
  error?: string;
  code?: 'VALIDATION_ERROR' | 'DATABASE_ERROR' | 'UNAUTHORIZED';
}

async function safeRevalidatePaths(): Promise<void> {
  try {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/admin/rates');
    revalidatePath('/staff/pos');
    revalidatePath('/admin/pos');
    revalidatePath('/admin/inventory');
    revalidatePath('/admin/motomatcher');
    revalidatePath('/staff/compat');
  } catch {
    // Suppressed when executing in unit testing or environments without Next.js cache context
  }
}

async function syncProductWholesalePrices(wholesaleMarkup: number): Promise<void> {
  const computeWholesale = (cost: number) =>
    Math.round(cost * (1 + wholesaleMarkup / 100) * 100) / 100;

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const adminClient = createAdminClient();
    const { data: products, error } = await adminClient
      .from('products')
      .select('id, cost');

    if (!error && products && products.length > 0) {
      await Promise.all(
        products
          .filter((p) => Number(p.cost) > 0)
          .map((p) =>
            adminClient
              .from('products')
              .update({ wholesale: computeWholesale(Number(p.cost)) })
              .eq('id', p.id)
          )
      );
      return;
    }
  } catch {
    // Fall back to Prisma or skip in offline/test mode
  }

  try {
    const { getPrismaClient } = await import('../prisma.ts');
    const prisma = getPrismaClient();
    if (prisma) {
      const products = await prisma.product.findMany({ select: { id: true, cost: true } });
      await Promise.all(
        products
          .filter((p: { id: string; cost: unknown }) => Number(p.cost) > 0)
          .map((p: { id: string; cost: unknown }) =>
            prisma.product.update({
              where: { id: p.id },
              data: { wholesale: computeWholesale(Number(p.cost)) }
            })
          )
      );
    }
  } catch {
    // Non-blocking in offline/test mode
  }
}

/**
 * Server action to retrieve the active shop pricing rules including benchmark hourly labor rate.
 * Queries public.pricing_rules (singleton row id=1) from Supabase with graceful fallback to memory.
 */
export async function getPricingRulesAction(): Promise<PricingRules> {
  try {
    const { createClient, createAdminClient } = await import('../supabase/server.ts');
    const supabase = await createClient();
    let { data, error } = await supabase
      .from('pricing_rules')
      .select('*')
      .eq('id', 1)
      .single();

    if (error || !data) {
      const adminClient = createAdminClient();
      const res = await adminClient
        .from('pricing_rules')
        .select('*')
        .eq('id', 1)
        .single();
      data = res.data;
      error = res.error;
    }

    if (!error && data) {
      const rules: PricingRules = {
        id: Number(data.id),
        retailMarkup: Number(data.retail_markup ?? memoryPricingRules.retailMarkup),
        wholesaleMarkup: Number(data.wholesale_markup ?? memoryPricingRules.wholesaleMarkup),
        aftermarketMarkup: Number(data.aftermarket_markup ?? memoryPricingRules.aftermarketMarkup),
        hourlyLaborRate: Number(data.hourly_labor_rate ?? memoryPricingRules.hourlyLaborRate),
        updatedAt: data.updated_at,
        updatedBy: data.updated_by
      };
      memoryPricingRules = { ...rules };
      return rules;
    }
  } catch {
    // Fall back to memory pricing rules gracefully
  }

  return { ...memoryPricingRules };
}

function validatePricingRuleUpdates(
  updates: Partial<PricingRules>
): string | null {
  if (
    updates.hourlyLaborRate !== undefined &&
    (typeof updates.hourlyLaborRate !== 'number' || updates.hourlyLaborRate <= 0)
  ) {
    return 'Hourly labor rate must be a positive number greater than 0';
  }

  if (
    updates.retailMarkup !== undefined &&
    (typeof updates.retailMarkup !== 'number' || updates.retailMarkup <= 0 || updates.retailMarkup > 200)
  ) {
    return 'Retail markup must be greater than 0% and cannot exceed 200%';
  }

  if (
    updates.wholesaleMarkup !== undefined &&
    (typeof updates.wholesaleMarkup !== 'number' || updates.wholesaleMarkup <= 0 || updates.wholesaleMarkup > 200)
  ) {
    return 'Wholesale markup must be greater than 0% and cannot exceed 200%';
  }

  if (
    updates.aftermarketMarkup !== undefined &&
    (typeof updates.aftermarketMarkup !== 'number' || updates.aftermarketMarkup <= 0 || updates.aftermarketMarkup > 200)
  ) {
    return 'Aftermarket markup must be greater than 0% and cannot exceed 200%';
  }

  return null;
}

function buildAuditActionDescription(
  previousRules: PricingRules,
  newRules: PricingRules,
  updates: Partial<PricingRules> & { reason?: string }
): string {
  const auditChanges: string[] = [];
  if (updates.retailMarkup !== undefined && updates.retailMarkup !== previousRules.retailMarkup) {
    auditChanges.push(`Retail from ${previousRules.retailMarkup}% to ${newRules.retailMarkup}%`);
  }
  if (updates.wholesaleMarkup !== undefined && updates.wholesaleMarkup !== previousRules.wholesaleMarkup) {
    auditChanges.push(`Wholesale from ${previousRules.wholesaleMarkup}% to ${newRules.wholesaleMarkup}%`);
  }
  if (updates.aftermarketMarkup !== undefined && updates.aftermarketMarkup !== previousRules.aftermarketMarkup) {
    auditChanges.push(`Aftermarket from ${previousRules.aftermarketMarkup}% to ${newRules.aftermarketMarkup}%`);
  }
  if (updates.hourlyLaborRate !== undefined && updates.hourlyLaborRate !== previousRules.hourlyLaborRate) {
    auditChanges.push(`Hourly Labor Rate from ₱${previousRules.hourlyLaborRate} to ₱${newRules.hourlyLaborRate}`);
  }

  return auditChanges.length > 0
    ? `Modified Global Pricing Markup rules: ${auditChanges.join(', ')}`
    : (updates.reason || 'Modified Global Pricing Markup rules');
}

async function persistPricingRulesToSupabase(
  newRules: PricingRules,
  previousRules: PricingRules,
  userName: string,
  reason?: string
): Promise<string | null> {
  try {
    const { createClient, createAdminClient } = await import('../supabase/server.ts');
    const supabase = await createClient();

    let userId: string | null = null;
    let resolvedUserName = userName;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        userId = user.id;
        resolvedUserName = user.user_metadata?.full_name || user.email || userName;
      }
    } catch {
      // User auth context not available
    }

    const { data: updatedData, error: updateError } = await supabase
      .from('pricing_rules')
      .update({
        retail_markup: newRules.retailMarkup,
        wholesale_markup: newRules.wholesaleMarkup,
        aftermarket_markup: newRules.aftermarketMarkup,
        hourly_labor_rate: newRules.hourlyLaborRate,
        updated_at: newRules.updatedAt,
        updated_by: userId
      })
      .eq('id', 1)
      .select();

    let writeClient = supabase;
    let finalUpdateError = updateError;

    // If update failed or updated 0 rows (e.g. RLS blocked unauthenticated session)
    if (updateError || !updatedData || updatedData.length === 0) {
      const adminClient = createAdminClient();
      const retry = await adminClient
        .from('pricing_rules')
        .update({
          retail_markup: newRules.retailMarkup,
          wholesale_markup: newRules.wholesaleMarkup,
          aftermarket_markup: newRules.aftermarketMarkup,
          hourly_labor_rate: newRules.hourlyLaborRate,
          updated_at: newRules.updatedAt,
          updated_by: userId
        })
        .eq('id', 1)
        .select();

      if (retry.error) {
        console.error('[updatePricingRulesAction] Supabase admin update error:', retry.error);
        finalUpdateError = retry.error;
      } else {
        finalUpdateError = null;
        writeClient = adminClient;
      }
    }

    if (!finalUpdateError) {
      const { error: auditError } = await writeClient
        .from('pricing_rules_audit_logs')
        .insert({
          changed_by: userId,
          user_name: resolvedUserName,
          old_retail_markup: previousRules.retailMarkup,
          new_retail_markup: newRules.retailMarkup,
          old_wholesale_markup: previousRules.wholesaleMarkup,
          new_wholesale_markup: newRules.wholesaleMarkup,
          old_aftermarket_markup: previousRules.aftermarketMarkup,
          new_aftermarket_markup: newRules.aftermarketMarkup,
          old_hourly_labor_rate: previousRules.hourlyLaborRate,
          new_hourly_labor_rate: newRules.hourlyLaborRate,
          reason: reason || 'Admin global pricing update'
        });

      if (auditError) {
        const adminClient = createAdminClient();
        await adminClient
          .from('pricing_rules_audit_logs')
          .insert({
            changed_by: userId,
            user_name: resolvedUserName,
            old_retail_markup: previousRules.retailMarkup,
            new_retail_markup: newRules.retailMarkup,
            old_wholesale_markup: previousRules.wholesaleMarkup,
            new_wholesale_markup: newRules.wholesaleMarkup,
            old_aftermarket_markup: previousRules.aftermarketMarkup,
            new_aftermarket_markup: newRules.aftermarketMarkup,
            old_hourly_labor_rate: previousRules.hourlyLaborRate,
            new_hourly_labor_rate: newRules.hourlyLaborRate,
            reason: reason || 'Admin global pricing update'
          });
      }
    }

    return userId;
  } catch (err) {
    console.error('[persistPricingRulesToSupabase] Unexpected error:', err);
    return null;
  }
}

/**
 * Server action to update global pricing rules and benchmark hourly labor rate.
 * Validates bounds (0 < markup <= 200, labor >= 0), updates singleton row 1,
 * inserts an immutable audit log, and revalidates /admin/rates, /staff/pos, and /admin/inventory.
 */
export async function updatePricingRulesAction(
  updates: Partial<PricingRules> & { userName?: string; reason?: string }
): Promise<PricingActionResult<PricingRules>> {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      error: auth.error,
      code: 'UNAUTHORIZED',
    };
  }

  const validationError = validatePricingRuleUpdates(updates);
  if (validationError) {
    return {
      success: false,
      error: validationError,
      code: 'VALIDATION_ERROR'
    };
  }

  const currentRules = await getPricingRulesAction();
  const previousRules = { ...currentRules };

  const newRules: PricingRules = {
    ...currentRules,
    retailMarkup: updates.retailMarkup !== undefined ? updates.retailMarkup : currentRules.retailMarkup,
    wholesaleMarkup: updates.wholesaleMarkup !== undefined ? updates.wholesaleMarkup : currentRules.wholesaleMarkup,
    aftermarketMarkup: updates.aftermarketMarkup !== undefined ? updates.aftermarketMarkup : currentRules.aftermarketMarkup,
    hourlyLaborRate: updates.hourlyLaborRate !== undefined ? updates.hourlyLaborRate : currentRules.hourlyLaborRate,
    updatedAt: new Date().toISOString()
  };

  const userName = updates.userName || 'Admin Manager';
  const userId = await persistPricingRulesToSupabase(newRules, previousRules, userName, updates.reason);
  newRules.updatedBy = userId;

  memoryPricingRules = { ...newRules };
  SWIFT_SEED_DATABASE.pricingRules = { ...newRules };

  if (
    updates.wholesaleMarkup !== undefined &&
    updates.wholesaleMarkup !== previousRules.wholesaleMarkup
  ) {
    await syncProductWholesalePrices(newRules.wholesaleMarkup);
  }

  const actionDescription = buildAuditActionDescription(previousRules, newRules, updates);

  try {
    const { logSecurityEventAction } = await import('./audit-actions.ts');
    await logSecurityEventAction({
      action: actionDescription,
      severity: 'warning',
      terminalIp: '192.168.1.100 (Admin Portal)',
      userEmail: userName,
      metadata: {
        userName,
        userEmail: userName,
        previousRules: {
          retailMarkup: previousRules.retailMarkup,
          wholesaleMarkup: previousRules.wholesaleMarkup,
          aftermarketMarkup: previousRules.aftermarketMarkup,
          hourlyLaborRate: previousRules.hourlyLaborRate,
        },
        newRules: {
          retailMarkup: newRules.retailMarkup,
          wholesaleMarkup: newRules.wholesaleMarkup,
          aftermarketMarkup: newRules.aftermarketMarkup,
          hourlyLaborRate: newRules.hourlyLaborRate,
        },
        reason: updates.reason || 'Admin global pricing update',
      },
    });
  } catch {
    // Non-blocking
  }

  SWIFT_SEED_DATABASE.auditLogs.unshift({
    id: `AUD-${Date.now()}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
    user: userName,
    action: actionDescription,
    ip: '192.168.1.100 (Admin Portal)'
  });

  await safeRevalidatePaths();

  return {
    success: true,
    data: { ...memoryPricingRules }
  };
}

/**
 * Server action to retrieve immutable pricing rules audit logs from Supabase
 * or fallback mock store.
 */
export async function getPricingRulesAuditLogsAction(
  limit = 50
): Promise<PricingRulesAuditLog[]> {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return [];
  }

  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 50)));
  try {
    const { createClient, createAdminClient } = await import('../supabase/server.ts');
    const supabase = await createClient();
    let { data, error } = await supabase
      .from('pricing_rules_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error || !data || data.length === 0) {
      const adminClient = createAdminClient();
      const res = await adminClient
        .from('pricing_rules_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (!res.error && res.data) {
        data = res.data;
        error = null;
      }
    }

    if (!error && data && data.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return data.map((d: any) => ({
        id: String(d.id),
        changedBy: d.changed_by ?? d.changedBy ?? null,
        userName: d.user_name ?? d.userName ?? 'Admin Manager',
        oldRetailMarkup: Number(d.old_retail_markup ?? d.oldRetailMarkup ?? 35),
        newRetailMarkup: Number(d.new_retail_markup ?? d.newRetailMarkup ?? 35),
        oldWholesaleMarkup: Number(d.old_wholesale_markup ?? d.oldWholesaleMarkup ?? 18),
        newWholesaleMarkup: Number(d.new_wholesale_markup ?? d.newWholesaleMarkup ?? 18),
        oldAftermarketMarkup: Number(d.old_aftermarket_markup ?? d.oldAftermarketMarkup ?? 40),
        newAftermarketMarkup: Number(d.new_aftermarket_markup ?? d.newAftermarketMarkup ?? 40),
        oldHourlyLaborRate: Number(d.old_hourly_labor_rate ?? d.oldHourlyLaborRate ?? 450),
        newHourlyLaborRate: Number(d.new_hourly_labor_rate ?? d.newHourlyLaborRate ?? 450),
        reason: d.reason || undefined,
        createdAt: d.created_at ?? d.createdAt ?? new Date().toISOString()
      }));
    }
  } catch (err) {
    console.warn('[getPricingRulesAuditLogsAction] Supabase query error:', err);
  }

  // Fallback: derive from SWIFT_SEED_DATABASE.auditLogs in test/mock mode
  const fallbackLogs = SWIFT_SEED_DATABASE.auditLogs
    .filter(
      (log) =>
        log.action.includes('Pricing') ||
        log.action.includes('Markup') ||
        log.action.includes('Labor Rate')
    )
    .slice(0, limit);

  return fallbackLogs.map((log) => ({
    id: log.id,
    changedBy: null,
    userName: log.user,
    oldRetailMarkup: 35,
    newRetailMarkup: 35,
    oldWholesaleMarkup: 18,
    newWholesaleMarkup: 18,
    oldAftermarketMarkup: 40,
    newAftermarketMarkup: 40,
    oldHourlyLaborRate: 450,
    newHourlyLaborRate: 450,
    reason: log.action,
    createdAt: log.timestamp
  }));
}
