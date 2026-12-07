# Data Model & Security Domain Specification

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)

---

## 1. Security Principal & Role Matrix

### `SwiftUserPrincipal` Authorities
| Normalized Role | Spring GrantedAuthority | Analytics & Admin (`/api/v1/analytics/**`, `/api/v1/admin/**`) | POS (`/api/v1/pos/**`) | Shifts & Attendance (`/api/v1/shifts/**`, `/api/v1/staff/attendance-history`) | Actuator Non-Health (`/actuator/metrics`, `/actuator/prometheus`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `admin` | `ROLE_ADMIN`, `ROLE_STAFF` | **ALLOW** | **ALLOW** | **ALLOW (Any Staff)** | **ALLOW** |
| `cashier` | `ROLE_CASHIER` | **403 DENY** | **ALLOW** | **ALLOW (Own Only)** | **403 DENY** |
| `mechanic` | `ROLE_MECHANIC` | **403 DENY** | **403 DENY** | **ALLOW (Own Only)** | **403 DENY** |
| `inventory_clerk` | `ROLE_INVENTORY_CLERK` | **403 DENY** | **403 DENY** | **ALLOW (Own Only)** | **403 DENY** |
| `staff` | `ROLE_STAFF` | **403 DENY** | **403 DENY** | **ALLOW (Own Only)** | **403 DENY** |
| Unauthenticated | None | **401 UNAUTH** | **401 UNAUTH** | **401 UNAUTH** | **401 UNAUTH** |

---

## 2. Sanitized Error Response DTO (`ErrorDetails`)

```java
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorDetails(
    Instant timestamp,
    int status,
    String error,
    String message,
    String path,
    List<String> validationErrors
) {}
```

- **401 Unauthorized**: `status=401`, `error="Unauthorized"`, `message="Full authentication is required to access this resource"`, `path=<requestURI>`
- **403 Forbidden**: `status=403`, `error="Forbidden"`, `message="Access is denied. Insufficient privileges for this resource."`, `path=<requestURI>`
- **404 Not Found**: `status=404`, `error="Not Found"`, `message="Resource not found"`, `path=<requestURI>`

---

## 3. Authorization Denial Audit Log Event Schema

Logged synchronously via SLF4J `WARN` in `SecurityConfig` `AccessDeniedHandler`:
```
[SECURITY_DENIAL] principal={} roles={} method={} uri={} remoteAddr={} reason={}
```

---

## 4. Configuration Properties Model

| Property Key | Environment Variable | Base Default (`application.yml`) | Prod Default (`application-prod.yml`) |
| :--- | :--- | :--- | :--- |
| `swift.cors.allowed-origins` | `SWIFT_CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | `${SWIFT_CORS_ALLOWED_ORIGINS:}` (fail-closed if unset) |
| `management.endpoint.health.show-details` | `ACTUATOR_HEALTH_SHOW_DETAILS` | `when_authorized` | `when_authorized` |
| `management.endpoint.health.roles` | — | `ADMIN` | `ADMIN` |
| `springdoc.api-docs.enabled` | `SPRINGDOC_API_DOCS_ENABLED` | `true` | `false` |
| `springdoc.swagger-ui.enabled` | `SPRINGDOC_SWAGGER_UI_ENABLED` | `true` | `false` |
