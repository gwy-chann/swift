# Requirements Quality Checklist: Fail-Fast Secret Management (`SIAA-139`)

## Completeness & Traceability
- [x] User story follows Mike Cohn format and maps directly to Jira `SIAA-139` (`[SEC-03]`) under Epic `SIAA-136`.
- [x] All Gherkin scenarios from `SIAA-139` (fail-fast Spring Boot prod startup, strictly server-only Supabase service-role key & Prisma client) are captured with testable assertions.
- [x] All 4 technical scope items from `SIAA-139` are explicitly traced to functional requirements (`FR-01` through `FR-10`).

## Security & Fail-Closed Invariants
- [x] Zero hardcoded fallback credentials (`postgres`, `admin123`, `8888`) remain in `application.yml`, `docker-compose.yml`, or Spring `@Value` annotations.
- [x] Default (empty) Spring profile is treated as non-local (fail-closed).
- [x] If `prod` is active alongside any other profile, strict validation still enforces fail-fast rejection.
- [x] Secret validation errors and logs NEVER include raw or partial secret values.
- [x] Constant-time comparison is used for elevation secret verification in both Java and TypeScript.
- [x] `import 'server-only'` guards both `lib/supabase/server.ts` and `lib/prisma.ts`.
- [x] `.next/static` production bundle scan verifies zero occurrences of `SUPABASE_SERVICE_ROLE_KEY` or database credentials.

## Compatibility & Non-Regression
- [x] Local development workflow preserved via `application-local.yml` (`SPRING_PROFILES_ACTIVE=local`) and `.env.example`.
- [x] Spring Boot JUnit tests (`@ActiveProfiles("test")`) continue using `application-test.yml` with zero regressions.
- [x] Next.js unit test suite (`npm test`) runs cleanly with `--conditions=react-server` and `.env.test`.
- [x] No UI/visual changes required; SWIFT design tokens and WCAG 2.1 AA compliance remain unaffected.
