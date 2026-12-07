package com.swift.modules.auth.controller;

import com.swift.modules.auth.dto.AuthResponse;
import com.swift.modules.auth.dto.LoginRequest;
import com.swift.modules.auth.service.AuthRateLimitService;
import com.swift.modules.auth.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Core user login, CSRF bootstrap, and session termination endpoints")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate user credentials and issue hardened session cookies")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request,
                                              HttpServletRequest servletRequest,
                                              HttpServletResponse response) {
        String clientIp = AuthRateLimitService.extractClientIp(servletRequest);
        AuthResponse result = authService.login(request, clientIp, response);
        if (result.success()) {
            return ResponseEntity.ok(result);
        } else {
            return ResponseEntity.badRequest().body(result);
        }
    }

    @GetMapping("/csrf")
    @Operation(summary = "Issue double-submit XSRF-TOKEN cookie and return CSRF token for browser clients")
    public ResponseEntity<Map<String, String>> csrfToken(HttpServletResponse response) {
        String token = authService.issueCsrfToken(response);
        return ResponseEntity.ok(Map.of("csrfToken", token));
    }

    @PostMapping("/logout")
    @Operation(summary = "Terminate session and clear all authentication cookies")
    public ResponseEntity<Map<String, Object>> logout(HttpServletResponse response) {
        return ResponseEntity.ok(authService.logout(response));
    }
}
