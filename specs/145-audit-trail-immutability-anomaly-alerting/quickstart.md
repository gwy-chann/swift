# Quickstart & Verification Guide: SIAA-145

## 1. Run TypeScript Unit & Security Tests
```bash
npm run typecheck
node --test lib/security/__tests__/audit-trail-immutability-and-anomalies.test.ts
node --test lib/admin/__tests__/audit-actions.test.ts
node --test lib/security/__tests__/export-governance.test.ts
node --test lib/security/__tests__/rls-policy-hardening.test.ts
node --test lib/security/__tests__/database-role-tls-hardening.test.ts
```

## 2. Run Spring Boot Backend Tests
```bash
cd swift-backend
./mvnw test -Dtest=SecurityAuditImmutabilityAndTaxonomyTests,SecurityAuditControllerTests,ExportGovernanceHardeningTests,BruteForceAndCsrfHardeningTests
```

## 3. Manual Walkthrough Scenarios

### Scenario 1: Database Append-Only Immutability
1. Apply `supabase/migrations/20261208020000_security_audit_immutability_and_taxonomy.sql`.
2. Attempt `UPDATE public.security_audit_logs SET action = 'tampered'` or `DELETE FROM public.security_audit_logs` as `swift_app`, `authenticated`, or `anon`.
3. Confirm PostgreSQL rejects the statement via revoked privileges / `integrity_constraint_violation` trigger exception.

### Scenario 2: Admin Security Audit Log & Anomaly Alerting
1. Trigger repeated `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, or `DATA_EXPORT_DENIED` events.
2. Sign in as an `ADMIN` and navigate to `/admin/logs` -> click **Security Audit & Anomalies**.
3. Verify the Anomaly Alert Banner surfaces repeated high-severity events with counts, actors, IPs, and target resources.
4. Filter by Event Type (`BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `DATA_EXPORT_DENIED`) or toggle **Anomalies Only**.
5. Attempt to call `getSecurityAuditLogsAction` or `GET /api/v1/admin/audit/security` as a non-admin (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK`) or unauthenticated user; verify `401`/`403` with zero rows returned and an `RBAC_DENIED` audit log recorded.
