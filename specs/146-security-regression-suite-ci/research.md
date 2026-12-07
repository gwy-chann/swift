# Technical Research: Automated Security Regression Suite, Dependency Audits & CI Secret Scanning (SIAA-146)

## 1. Repository & Stack Inventory

| Component | Stack / Version | Existing Security Baseline |
| :--- | :--- | :--- |
| **Frontend / BFF** | Next.js `16.3.8`, React `19.2.8`, TypeScript `5`, Tailwind CSS `v4`, Node native test runner (`node --test`) | `lib/security/` (SIAA-137 through SIAA-145), `lib/security/__tests__/*.test.ts` (7 test suites) |
| **Backend Monolith** | Spring Boot `3.3.4`, Java `21`, Maven Wrapper (`mvnw`), H2 test DB, Spring Security + MockMvc | `SecurityConfig.java`, `ApiSecurityHardeningTests`, `ProdExposureHardeningTests`, `BruteForceAndCsrfHardeningTests`, `ExportGovernanceHardeningTests`, `SecurityAuditImmutabilityAndTaxonomyTests`, `SecretManagementValidatorTests`, `DatabaseSecurityPolicyTests` |
| **Database / Auth** | Supabase PostgreSQL (`supabase/migrations/*.sql`, `supabase/config.toml`) | 16 public tables + 12 RPCs hardened in `20261208000000_revoke_anon_enforce_role_scoped_rls.sql`, `20261208010000_least_privilege_app_roles.sql`, `20261208020000_security_audit_immutability_and_taxonomy.sql` |
| **Edge Gateway & Containers** | Nginx (`gateway/nginx-strangler-gateway.conf`), `docker-compose.prod.yml`, `swift-backend/Dockerfile` | TLS 1.2/1.3, 6 HTTP security headers, rate limits (`swift_strict`, `swift_api_standard`), internal CIDR ACLs |
| **CI/CD** | GitHub Actions (`.github/workflows/`) | Currently **none** — `.github/` only contains `pull_request_template.md` |

## 2. Key Architectural Decisions

### Decision 1: Hybrid Static Ledger + Role Matrix + Optional Live PostgREST RLS Verification
- **Context**: GitHub Actions runners on PRs may not always have live Supabase staging credentials (e.g., forked PRs or isolated builds), yet RLS regression detection must ALWAYS be deterministic and fail-closed.
- **Decision**:
  1. Parse all `supabase/migrations/*.sql` files in chronological order to discover every `CREATE TABLE [IF NOT EXISTS] public.<name>` and verify 100% coverage in `TABLE_RLS_MANIFEST`.
  2. Enforce a strict post-baseline guard: any migration timestamped `>= 20261208000000` (starting from SIAA-137) is audited for forbidden patterns (`GRANT ... TO anon`, `GRANT ... TO PUBLIC`, `TO anon`, `TO PUBLIC`, `USING (true)`, `WITH CHECK (true)`, `DISABLE ROW LEVEL SECURITY`).
  3. Evaluate the 5-context role matrix (`anon`, `cashier`, `mechanic`, `inventory_clerk`, `admin`) across all 16 public tables and 12 RPCs.
  4. When `SUPABASE_TEST_URL` and `SUPABASE_TEST_ANON_KEY` are configured in CI secrets/environment, also execute live HTTP `GET /rest/v1/<table>?select=*&limit=1` and `POST /rest/v1/rpc/<fn>` probes against PostgREST verifying `401`/`403` or `0` rows returned.

### Decision 2: Comprehensive Spring Boot MockMvc Security Matrix + Endpoint Discovery Guard
- **Context**: `ApiSecurityHardeningTests` covers a subset of routes, while 13 controllers exist in `swift-backend/src/main/java/com/swift/modules/*/controller/*.java`.
- **Decision**:
  1. Add `SecurityMatrixRegressionTests` using `@SpringBootTest` + `@AutoConfigureMockMvc` (`@ActiveProfiles("test")`) that tests representative endpoints from **all 13 controllers**, **Actuator** (`/actuator/health`, `/actuator/metrics`, `/actuator/prometheus`, `/actuator/info`), and **Swagger/OpenAPI** (`/swagger-ui/index.html`, `/v3/api-docs`) across `anon`, `cashier`, `mechanic`, `inventory_clerk`, and `admin`.
  2. Inject `RequestMappingHandlerMapping` (`requestMappingHandlerMapping`) to enumerate all registered `/api/v1/**` route patterns and assert every route prefix is explicitly accounted for in the security matrix, preventing new unguarded controllers from slipping through CI.
  3. Keep `SecurityConfig.java` untouched unless a gap is discovered during matrix testing. Note: `PricingRulesController` (`PUT /api/v1/pricing/rules`), `LaborServiceController` (`POST/PUT/PATCH/DELETE`), `InventoryStockController`, and `MotoMatcherController` (`POST /api/v1/motomatcher/rules`) all fall under `/api/v1/** -> authenticated()` and method-level security, so the matrix will assert exact `401` for unauthenticated and `403`/authorized status per role accurately.

### Decision 3: Multi-Layer Dependency & Secret Scanning (Gitleaks + npm audit + Trivy + Maven OWASP)
- **Context**: SIAA-146 requires Gitleaks secret scanning, `npm audit --audit-level=high`, and Maven OWASP Dependency-Check / Trivy container scan.
- **Decision**:
  - **Gitleaks**: Use `gitleaks/gitleaks-action@v2` with `.gitleaks.toml` (custom SWIFT secret patterns + scoped test-fixture allowlist).
  - **npm audit**: Run `npm audit --audit-level=high --omit=dev` (or full `npm audit --audit-level=high`) in CI with a clear remediation summary step on failure.
  - **Trivy**: Use `aquasecurity/trivy-action@0.28.0` for both:
    - Filesystem/dependency scan (`scan-type: fs`) covering `package-lock.json` and `swift-backend/pom.xml` (`severity: CRITICAL,HIGH`, `exit-code: 1`).
    - Container image build & scan (`swift-backend/Dockerfile`, `scan-type: image`, `severity: CRITICAL,HIGH`, `exit-code: 1`).
  - **Maven OWASP Dependency-Check**: Add `org.owasp:dependency-check-maven` inside a dedicated `<profile><id>owasp-dependency-check</id></profile>` in `swift-backend/pom.xml` (`failBuildOnCVSS=7`) so normal `mvnw test` remains fast/offline-friendly while CI and security engineers can invoke `./mvnw -Powasp-dependency-check dependency-check:check`.

### Decision 4: Reusable HTTP Security Header Assertion Engine
- **Context**: `lib/security/security-headers.ts` already defines the canonical production security header policy and `GATEWAY_SECURITY_MANIFEST`.
- **Decision**:
  - Add `lib/security/http-header-assertions.ts` providing pure validation functions (`assertSecurityHeadersMap`, `assertGatewaySecurityConfig`, `probeLiveSecurityHeaders`) and a standalone CLI script `scripts/verify-security-headers.mjs` executed by the CI `http-security-headers-gate` job.
