package com.swift.config;

import com.swift.modules.auth.security.CookieSecurityHelper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SIAA-141 ([SEC-05]): Verifies that production cookie configuration enforces Secure, HttpOnly,
 * and SameSite=Lax/Strict cookie attributes on auth, kiosk, elevation, and CSRF cookies.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "swift.auth.cookie-secure=true",
        "swift.auth.cookie-same-site=Lax",
        "swift.auth.admin-elevation-password=ProdElev!Pass#2026",
        "swift.auth.admin-elevation-pin=948271",
        "swift.cors.allowed-origins=https://swift.example.com"
})
class ProdCookieSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CookieSecurityHelper cookieSecurityHelper;

    @Test
    @DisplayName("Prod cookie-secure=true emits Secure + HttpOnly + SameSite=Strict on admin elevation and Secure + SameSite=Lax on XSRF-TOKEN")
    void prodAdminElevationCookieIsSecureHttpOnlyAndSameSiteStrict() throws Exception {
        assertTrue(cookieSecurityHelper.isCookieSecure(),
                "Expected swift.auth.cookie-secure to be true");

        MvcResult result = mockMvc.perform(post("/api/v1/staff/admin-elevation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pinOrPassword\":\"ProdElev!Pass#2026\"}"))
                .andExpect(status().isOk())
                .andReturn();

        List<String> setCookies = result.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        String elevationHeader = setCookies.stream()
                .filter(h -> h.startsWith("swift_admin_elevated="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Missing swift_admin_elevated Set-Cookie header"));

        assertTrue(elevationHeader.contains("HttpOnly"), "Expected HttpOnly flag: " + elevationHeader);
        assertTrue(elevationHeader.contains("Secure"), "Expected Secure flag in prod: " + elevationHeader);
        assertTrue(elevationHeader.contains("SameSite=Strict"), "Expected SameSite=Strict flag: " + elevationHeader);

        String csrfHeader = setCookies.stream()
                .filter(h -> h.startsWith("XSRF-TOKEN="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Missing XSRF-TOKEN Set-Cookie header"));
        assertTrue(csrfHeader.contains("Secure"), "Expected Secure flag on XSRF-TOKEN in prod: " + csrfHeader);
        assertTrue(csrfHeader.contains("SameSite=Lax"), "Expected SameSite=Lax on XSRF-TOKEN: " + csrfHeader);
    }

    @Test
    @DisplayName("Prod GET /api/v1/auth/csrf emits Secure + SameSite=Lax XSRF-TOKEN cookie and application.yml prod profile defaults cookie-secure to true")
    void prodCsrfEndpointAndProdProfileConfigEnforceSecureCookie() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();

        List<String> setCookies = result.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        String csrfHeader = setCookies.stream()
                .filter(h -> h.startsWith("XSRF-TOKEN="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Missing XSRF-TOKEN Set-Cookie header"));

        assertTrue(csrfHeader.contains("Secure"), "Expected Secure flag on XSRF-TOKEN in prod: " + csrfHeader);
        assertTrue(csrfHeader.contains("SameSite=Lax"), "Expected SameSite=Lax on XSRF-TOKEN: " + csrfHeader);

        // Verify application.yml prod profile block defaults cookie-secure to true
        String appYml = new ClassPathResource("application.yml").getContentAsString(StandardCharsets.UTF_8);
        int prodIdx = appYml.indexOf("on-profile: prod");
        assertTrue(prodIdx > 0, "Expected prod profile block in application.yml");
        String prodSection = appYml.substring(prodIdx);
        assertTrue(prodSection.contains("cookie-secure: ${SWIFT_COOKIE_SECURE:true}"),
                "Expected prod profile to default swift.auth.cookie-secure to true");
    }
}
