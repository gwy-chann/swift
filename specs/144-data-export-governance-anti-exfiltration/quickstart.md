# Quickstart & Verification Guide: SIAA-144 Data Export Governance

## 1. Run Backend Security & Export Governance Tests
```bash
cd swift-backend
mvn test -Dtest=ExportGovernanceHardeningTests,AnalyticsControllerTests,SecurityAuditControllerTests,CsvStreamingMemoryBenchmarkTests,ApiSecurityHardeningTests
```

## 2. Run Frontend Unit & Security Tests
```bash
npm test
npm run typecheck
npm run lint
```

## 3. Manual Verification Scenarios
1. **Non-Admin Denial**: Call `GET /api/v1/analytics/accounting-csv` as a `CASHIER` or unauthenticated user -> expect `403` / `401`, empty CSV body, and a `DATA_EXPORT_DENIED` row in `security_audit_logs`.
2. **Formula Sanitization**: Include a category or stock adjustment reason starting with `=SUM(A1)` or `@cmd|' /C calc'!A0` -> downloaded CSV cell starts with `'=` or `'@`.
3. **Rate Quota**: Trigger 10 exports as the same `ADMIN` within 1 hour -> 11th request returns `429 Too Many Requests` with `Retry-After` header and `DATA_EXPORT_DENIED` audit log.
4. **Date Range Bound**: Request `startDate=2024-01-01&endDate=2026-12-01` -> expect `400 Bad Request` (`EXPORT_DATE_RANGE_EXCEEDED`).
