# Quickstart & Verification Guide: Spring Boot API Security Hardening

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)

---

## 1. Run the Full Spring Boot Test Suite

```powershell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\openjdk-23.0.2"
$env:PATH = "$env:USERPROFILE\.m2\apache-maven-3.9.9\bin;$env:JAVA_HOME\bin;$env:PATH"
cd swift-backend
mvn test
```

## 2. Run Targeted SIAA-140 Security Hardening Tests

```powershell
mvn test "-Dtest=ApiSecurityHardeningTests,ProdExposureHardeningTests,SecurityConfigTests,HealthActuatorTests"
```

## 3. Manual Production Profile Verification Walkthrough

1. Start `swift-backend` with `SPRING_PROFILES_ACTIVE=prod` and `SWIFT_CORS_ALLOWED_ORIGINS=https://swift.example.com`:
   - `curl -i http://localhost:8080/api/v1/analytics/kpis` → `401 Unauthorized` + `ErrorDetails` JSON
   - `curl -i http://localhost:8080/api/v1/pos/transactions` → `401 Unauthorized` + `ErrorDetails` JSON
   - `curl -i http://localhost:8080/api/v1/shifts/active/00000000-0000-0000-0000-000000000001` → `401 Unauthorized`
   - `curl -i http://localhost:8080/api/v1/staff/attendance-history` → `401 Unauthorized`
   - `curl -i http://localhost:8080/unknown-route` → `401 Unauthorized`
   - `curl -i http://localhost:8080/swagger-ui/index.html` → `404 Not Found`
   - `curl -i http://localhost:8080/v3/api-docs` → `404 Not Found`
   - `curl -i http://localhost:8080/actuator/metrics` → `401 Unauthorized`
   - `curl -i http://localhost:8080/actuator/prometheus` → `401 Unauthorized`
   - `curl -s http://localhost:8080/actuator/health` → `{"status":"UP"}` (no `components`)
2. Verify CORS preflight:
   - `Origin: https://evil.example.com` → rejected (no `Access-Control-Allow-Origin` header)
   - `Origin: https://swift.example.com` → allowed with explicit headers
