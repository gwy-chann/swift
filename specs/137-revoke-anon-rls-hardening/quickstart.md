# Quickstart & Verification Guide: SIAA-137 (`[SEC-01]`)

**Jira Ticket**: `SIAA-137` — Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies

---

## 1. Automated Verification (CI / Local)

Run from the repository root (or `.worktrees/SIAA-137`):

```bash
# 1. Run the RLS hardening verification suite
node --env-file=.env.test --experimental-strip-types --test "lib/security/__tests__/rls-policy-hardening.test.ts"

# 2. Run the full test suite (all existing + new tests)
npm test

# 3. Type-check and lint
npx tsc --noEmit
npm run lint
```

---

## 2. Live Supabase / PostgREST Verification Scenarios

After applying `supabase/migrations/20261208000000_revoke_anon_enforce_role_scoped_rls.sql` via `supabase db reset` or `supabase db push`:

### Scenario 1: Verify Anonymous Access Is Completely Blocked
```bash
# Table dump attempt (JSON) -> Expect HTTP 401/403 (42501 permission denied for schema public / table transactions)
curl -i "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/transactions?select=*" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY"

# Table dump attempt (CSV) -> Expect HTTP 401/403
curl -i "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/profiles?select=*" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Accept: text/csv"

# Mutating / Analytics RPC attempt -> Expect HTTP 401/403
curl -i -X POST "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/get_executive_kpis" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'

# Anonymous OpenAPI introspection -> Expect empty paths/definitions or 401/403
curl -i "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"
```

### Scenario 2: Verify Role-Scoped RLS for Authenticated Staff
Sign in as `cashier@swift.local` (obtaining `$CASHIER_JWT`):
```bash
# Admin-only audit tables -> Expect HTTP 200 with [] (0 rows)
curl -s "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/security_audit_logs?select=*" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $CASHIER_JWT"

curl -s "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/pricing_rules_audit_logs?select=*" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $CASHIER_JWT"

# Other staff profiles -> Expect only the cashier's own 1 profile row
curl -s "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/profiles?select=id,email,role" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $CASHIER_JWT"

# Admin-only analytics RPC -> Expect HTTP 403 / 42501 UNAUTHORIZED
curl -i -X POST "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/get_executive_kpis" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $CASHIER_JWT" \
  -H "Content-Type: application/json" \
  -d '{}'
```
