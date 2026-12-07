# Data Model & Verification Domain Models: SIAA-146

## 1. Security Context & Role Matrix Model

```ts
export type SecurityRoleContext =
  | 'anon'
  | 'cashier'
  | 'mechanic'
  | 'inventory_clerk'
  | 'admin';
```

### Table Access Expectation (`TableRoleAccessExpectation`)
- `table`: `string` — PostgreSQL `public` schema table name.
- `role`: `SecurityRoleContext` — One of the 5 evaluated security contexts.
- `canSelect`: `boolean` — Whether `SELECT` is permitted (always `false` for `anon`).
- `canWrite`: `boolean` — Whether `INSERT`/`UPDATE`/`DELETE` is permitted (always `false` for `anon`).
- `ownershipScoped`: `boolean` — Whether non-admin reads/writes are restricted to own rows.
- `appendOnly`: `boolean` — Whether `UPDATE`/`DELETE`/`TRUNCATE` are revoked for authenticated users.

### RPC Execution Expectation (`RpcRoleAccessExpectation`)
- `rpcName`: `string` — Function name in `public` schema.
- `signature`: `string` — Canonical PostgreSQL signature.
- `role`: `SecurityRoleContext`
- `canExecute`: `boolean` — Always `false` for `anon`; `false` for `authenticated` on `service_role`-only RPCs (`verify_profile_pin_hash`).

## 2. Migration Ledger Audit Model (`MigrationAuditViolation`)

- `file`: `string` — Relative path under `supabase/migrations/`.
- `rule`: `'UNMANIFESTED_TABLE' | 'MISSING_RLS_ENABLE' | 'ANON_GRANT' | 'PUBLIC_GRANT' | 'PERMISSIVE_POLICY' | 'ANON_OR_PUBLIC_POLICY' | 'RLS_DISABLED'`
- `detail`: `string` — Human-readable violation description.
- `remediation`: `string` — Concrete fix instruction for PR author.

## 3. Live PostgREST Zero-Exfiltration Probe Result (`LivePostgrestProbeResult`)

- `target`: `string` — Table or RPC name.
- `kind`: `'table' | 'rpc'`
- `status`: `number` — HTTP status code returned by PostgREST.
- `rowCount`: `number | null` — Number of rows returned if JSON array, else `null`.
- `passed`: `boolean` — `true` iff status is `401`/`403` OR (`status === 200` and `rowCount === 0`) for tables, or `401`/`403`/`404` for RPCs.

## 4. HTTP Security Header Assertion Model (`HeaderAssertionReport`)

- `source`: `'nextjs-policy' | 'nginx-gateway' | 'live-http'`
- `passed`: `boolean`
- `checkedHeaders`: `readonly string[]`
- `violations`: `readonly HeaderViolation[]` (`header`, `expected`, `actual`, `remediation`)

## 5. Spring Boot Security Matrix Entry (`SecurityMatrixCase`)

- `controller`: `string` — Controller class name or subsystem (`Actuator`, `Swagger`).
- `method`: `HttpMethod` — `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- `path`: `string` — Concrete request URI.
- `anonStatus`: `int` — Expected status (`401`, `200`, `404`, etc.).
- `cashierAllowed`: `boolean` — Whether `CASHIER` is authorized (non-`401`/`403`).
- `mechanicAllowed`: `boolean` — Whether `MECHANIC` is authorized.
- `inventoryClerkAllowed`: `boolean` — Whether `INVENTORY_CLERK` is authorized.
- `adminAllowed`: `boolean` — Whether `ADMIN` is authorized.
