# Data Model & Validation Policy: Fail-Fast Secret Management (`SIAA-139`)

## 1. Secret Policy Domain Model

No relational database tables or migrations are required for `SIAA-139`. The domain model consists of runtime configuration validation structures in Spring Boot (`com.swift.config`) and Next.js (`lib/security/secret-guard.ts`).

### 1.1 Managed Secret Definitions

| Secret Identifier | Env Var | Spring Property | Required in Non-Local | Min Length | Entropy Rule | Banned Defaults Checked |
|---|---|---|---|---|---|---|
| Database URL | `DATABASE_URL` | `spring.datasource.url` | Yes | 10 | Non-blank JDBC URL | N/A |
| Database Username | `DATABASE_USER` | `spring.datasource.username` | Yes | 1 | Non-blank | N/A |
| Database Password | `DATABASE_PASSWORD` | `spring.datasource.password` | Yes | 12 | >= 2 char classes (upper/lower/digit/symbol) | Yes |
| Admin Elevation Password | `ADMIN_ELEVATION_PASSWORD` | `swift.auth.admin-elevation-password` | Yes | 12 | >= 2 char classes (upper/lower/digit/symbol) | Yes |
| Admin Elevation PIN | `ADMIN_ELEVATION_PIN` | `swift.auth.admin-elevation-pin` | Yes | 6 | >= 2 distinct characters | Yes |
| Supabase Service Role Key (Next.js) | `SUPABASE_SERVICE_ROLE_KEY` | N/A (Next.js server-only) | Yes (`NODE_ENV=production`) | 20 | Non-blank, non-mock | Yes |

### 1.2 Banned Default Secrets Set (Case-Insensitive)

```text
postgres
password
admin
admin123
root
secret
changeme
default
8888
1234
0000
1111
9999
mock-service-key
mock-anon-key
```

### 1.3 Validation Result & Exception Structure

- **Java (`com.swift.config.SecretValidationException`)**:
  - Extends `IllegalStateException`.
  - Contains `List<String> violations` — each entry is formatted strictly as `<ENV_VAR> (<spring.property>): <reason>` (e.g., `DATABASE_PASSWORD (spring.datasource.password): matches a banned weak default secret`).
  - **Invariant**: Raw secret values are NEVER interpolated into `violations` or `getMessage()`.

- **TypeScript (`SecretConfigurationError` in `lib/security/secret-guard.ts`)**:
  - Extends `Error` with `name = 'SecretConfigurationError'` and `readonly violations: readonly string[]`.
  - **Invariant**: Raw secret values are NEVER included in `message` or `violations`.

---

## 2. Profile Resolution State Machine

```mermaid
stateDiagram-v2
    [*] --> InspectActiveProfiles
    InspectActiveProfiles --> RelaxedLocalOrTest : Active profiles non-empty AND all in {local, test}
    InspectActiveProfiles --> StrictEnforcement : Active profiles empty (default) OR any profile outside {local, test}
    StrictEnforcement --> BootAllowed : All required secrets present, strong, and not banned
    StrictEnforcement --> FailFastAbort : Any missing, weak, or banned secret (throws SecretValidationException)
    RelaxedLocalOrTest --> BootAllowed : Local/test defaults loaded from application-local.yml or application-test.yml
```
