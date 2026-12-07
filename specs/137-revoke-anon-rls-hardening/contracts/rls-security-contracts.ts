/**
 * SpecKit Contract: SIAA-137 ([SEC-01])
 * Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies
 *
 * Canonical TypeScript contracts describing the enforced table RLS matrix,
 * hardened RPC authorization rules, and PostgREST configuration bounds.
 */

export type SwiftDbRole = 'admin' | 'staff' | 'cashier' | 'mechanic' | 'inventory_clerk';

export type SwiftPermissionFlag =
  | 'can_adjust_stock'
  | 'can_override_discount'
  | 'can_manage_pricing'
  | 'can_view_reports';

export type PublicTableName =
  | 'profiles'
  | 'products'
  | 'motorcycle_models'
  | 'product_fitments'
  | 'stock_adjustment_logs'
  | 'labor_services'
  | 'pricing_rules'
  | 'pricing_rules_audit_logs'
  | 'security_audit_logs'
  | 'service_rate_audit_logs'
  | 'transactions'
  | 'transaction_items'
  | 'staff_shifts'
  | 'staff_shift_audit_logs'
  | 'service_bays'
  | 'work_orders';

export type HardenedRpcName =
  | 'is_admin'
  | 'adjust_product_stock'
  | 'process_pos_checkout'
  | 'get_moto_matcher_matrix'
  | 'get_executive_kpis'
  | 'get_revenue_trend_7d'
  | 'get_category_pnl'
  | 'log_security_event'
  | 'clock_in_shift'
  | 'clock_out_shift'
  | 'toggle_shift_break'
  | 'verify_profile_pin_hash';

export interface TableRlsContract {
  table: PublicTableName;
  anonAllowed: false;
  rlsEnabled: true;
  appendOnlyForAuthenticated: boolean;
  selectRoles: readonly SwiftDbRole[];
  selectPermissionOverrides?: readonly SwiftPermissionFlag[];
  ownershipScopedSelect?: boolean;
  writeRoles: readonly SwiftDbRole[];
  writePermissionOverrides?: readonly SwiftPermissionFlag[];
  legacyPoliciesDropped: readonly string[];
  requiredPolicies: readonly string[];
}

export interface RpcSecurityContract {
  name: HardenedRpcName;
  signature: string;
  anonExecuteAllowed: false;
  publicExecuteAllowed: false;
  authenticatedExecuteAllowed: boolean;
  serviceRoleExecuteAllowed: true;
  allowedRoles?: readonly SwiftDbRole[];
  allowedPermissions?: readonly SwiftPermissionFlag[];
  requiresActiveProfileCheck: boolean;
}

export interface PostgrestHardeningConfig {
  minAllowedMaxRows: 100;
  maxAllowedMaxRows: 500;
  configuredMaxRows: number;
  exposedSchemas: readonly string[];
  anonOpenApiIntrospectionDisabled: true;
}
