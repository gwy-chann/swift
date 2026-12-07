package com.swift.config;

import com.swift.modules.auth.dto.ElevationRequest;
import com.swift.modules.auth.dto.ElevationResponse;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import com.swift.modules.auth.repository.StaffProfileRepository;
import com.swift.modules.auth.service.StaffAuthService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class SecretManagementValidatorTests {

    private static final String STRONG_DB_URL = "jdbc:postgresql://db.swift.internal:5432/swift?sslmode=require";
    private static final String STRONG_DB_USER = "swift_prod_app";
    private static final String STRONG_DB_PASSWORD = "ProdDb!Secure#2026Long";
    private static final String STRONG_ADMIN_PASSWORD = "AdminElev!Strong#2026Pass";
    private static final String STRONG_ADMIN_PIN = "948271";

    private MockEnvironment createValidProdEnv() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");
        env.setProperty("spring.datasource.url", STRONG_DB_URL);
        env.setProperty("spring.datasource.username", STRONG_DB_USER);
        env.setProperty("spring.datasource.password", STRONG_DB_PASSWORD);
        env.setProperty("swift.auth.admin-elevation-password", STRONG_ADMIN_PASSWORD);
        env.setProperty("swift.auth.admin-elevation-pin", STRONG_ADMIN_PIN);
        return env;
    }

    @Test
    @DisplayName("prod profile fails fast when DATABASE_PASSWORD is unset")
    void prodFailsWhenDatabasePasswordMissing() {
        MockEnvironment env = createValidProdEnv();
        env.setProperty("spring.datasource.password", "");

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class)
                .hasMessageContaining("DATABASE_PASSWORD")
                .hasMessageContaining("missing or blank");
    }

    @Test
    @DisplayName("prod profile fails fast when DATABASE_PASSWORD is banned default 'postgres' without printing secret value")
    void prodFailsWhenDatabasePasswordIsBannedDefaultWithoutLeakingValue() {
        MockEnvironment env = createValidProdEnv();
        env.setProperty("spring.datasource.password", "postgres");

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class)
                .hasMessageContaining("DATABASE_PASSWORD")
                .hasMessageContaining("banned weak default")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("postgres"));
    }

    @Test
    @DisplayName("prod profile fails fast when ADMIN_ELEVATION_PASSWORD is 'admin123' or PIN is '8888' without leaking values")
    void prodFailsWhenElevationSecretsAreBannedDefaultsWithoutLeakingValues() {
        MockEnvironment env = createValidProdEnv();
        env.setProperty("swift.auth.admin-elevation-password", "admin123");
        env.setProperty("swift.auth.admin-elevation-pin", "8888");

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class)
                .hasMessageContaining("ADMIN_ELEVATION_PASSWORD")
                .hasMessageContaining("ADMIN_ELEVATION_PIN")
                .satisfies(ex -> {
                    assertThat(ex.getMessage()).doesNotContain("admin123");
                    assertThat(ex.getMessage()).doesNotContain("8888");
                });
    }

    @Test
    @DisplayName("prod profile fails fast when secrets fail length or entropy requirements without leaking secret value")
    void prodFailsWhenSecretsAreTooShortOrLowEntropy() {
        MockEnvironment env = createValidProdEnv();
        String weakSecret = "onlylowercaseletters";
        String shortPin = "777777";
        env.setProperty("spring.datasource.password", weakSecret);
        env.setProperty("swift.auth.admin-elevation-pin", shortPin);

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class)
                .hasMessageContaining("DATABASE_PASSWORD")
                .hasMessageContaining("insufficient entropy")
                .hasMessageContaining("ADMIN_ELEVATION_PIN")
                .satisfies(ex -> {
                    assertThat(ex.getMessage()).doesNotContain(weakSecret);
                    assertThat(ex.getMessage()).doesNotContain(shortPin);
                });
    }

    @Test
    @DisplayName("default (empty) profile is fail-closed and rejects missing/weak secrets")
    void defaultEmptyProfileIsFailClosed() {
        MockEnvironment env = new MockEnvironment();
        env.setProperty("spring.datasource.password", "postgres");

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class)
                .hasMessageContaining("DATABASE_PASSWORD");
    }

    @Test
    @DisplayName("prod profile passes validation when all required secrets are strong and non-default")
    void prodPassesWithStrongSecrets() {
        MockEnvironment env = createValidProdEnv();
        SecretManagementEnvironmentPostProcessor postProcessor = new SecretManagementEnvironmentPostProcessor();

        assertThatCode(() -> postProcessor.postProcessEnvironment(env, new SpringApplication()))
                .doesNotThrowAnyException();

        StartupSecretValidator startupValidator = new StartupSecretValidator(env);
        assertThatCode(startupValidator::validateOnStartup).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("local and test profiles are exempt from production fail-fast rejection")
    void localAndTestProfilesAreExempt() {
        MockEnvironment localEnv = new MockEnvironment();
        localEnv.setActiveProfiles("local");
        localEnv.setProperty("spring.datasource.password", "postgres");
        localEnv.setProperty("swift.auth.admin-elevation-password", "admin123");
        localEnv.setProperty("swift.auth.admin-elevation-pin", "8888");

        MockEnvironment testEnv = new MockEnvironment();
        testEnv.setActiveProfiles("test");
        testEnv.setProperty("spring.datasource.password", "");

        assertThatCode(() -> SecretPolicyValidator.validate(localEnv)).doesNotThrowAnyException();
        assertThatCode(() -> SecretPolicyValidator.validate(testEnv)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("local+prod combined profile enforces strict prod validation (fail-closed)")
    void mixedLocalAndProdEnforcesStrictMode() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("local", "prod");
        env.setProperty("spring.datasource.password", "postgres");

        assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                .isInstanceOf(SecretValidationException.class);
    }

    @Test
    @DisplayName("StaffAuthService rejects hardcoded admin123 and 8888 in prod profile and accepts configured strong secret")
    void staffAuthServiceRejectsHardcodedDefaultsInProd() {
        MockEnvironment prodEnv = createValidProdEnv();
        SecurityAuditLogRepository auditRepo = mock(SecurityAuditLogRepository.class);
        StaffAuthService service = new StaffAuthService(
                mock(StaffProfileRepository.class),
                auditRepo,
                new com.swift.modules.auth.service.AuthRateLimitService(auditRepo, 5, 900, 900),
                new com.swift.modules.auth.security.CookieSecurityHelper(true, "Lax"),
                new BCryptPasswordEncoder(),
                prodEnv
        );
        ReflectionTestUtils.setField(service, "adminElevationPassword", STRONG_ADMIN_PASSWORD);
        ReflectionTestUtils.setField(service, "adminElevationPin", STRONG_ADMIN_PIN);

        ElevationResponse rejectedDefaultPass = service.verifyAdminElevation(
                new ElevationRequest("admin123"), "10.0.0.1", new MockHttpServletResponse()
        );
        ElevationResponse rejectedDefaultPin = service.verifyAdminElevation(
                new ElevationRequest("8888"), "10.0.0.1", new MockHttpServletResponse()
        );
        ElevationResponse acceptedStrongPass = service.verifyAdminElevation(
                new ElevationRequest(STRONG_ADMIN_PASSWORD), "10.0.0.1", new MockHttpServletResponse()
        );

        assertThat(rejectedDefaultPass.success()).isFalse();
        assertThat(rejectedDefaultPin.success()).isFalse();
        assertThat(acceptedStrongPass.success()).isTrue();
    }
}
