package com.swift.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DatabaseSecurityPolicyTests {

    private static final String VALID_PROD_URL = "jdbc:postgresql://swift-postgres:5432/postgres?sslmode=require";
    private static final String VALID_PROD_USER = "swift_app";
    private static final String VALID_PROD_PASSWORD = "ProdDb!Secure#2026Long";
    private static final String VALID_ADMIN_PASSWORD = "AdminElev!Strong#2026Pass";
    private static final String VALID_ADMIN_PIN = "948271";

    private MockEnvironment createProdEnv(String dbUrl, String dbUser) {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");
        env.setProperty("spring.datasource.url", dbUrl);
        env.setProperty("spring.datasource.username", dbUser);
        env.setProperty("spring.datasource.password", VALID_PROD_PASSWORD);
        env.setProperty("swift.auth.admin-elevation-password", VALID_ADMIN_PASSWORD);
        env.setProperty("swift.auth.admin-elevation-pin", VALID_ADMIN_PIN);
        return env;
    }

    @Test
    @DisplayName("prod profile accepts dedicated swift_app role with sslmode=require and verify-full")
    void prodAcceptsLeastPrivilegeRoleWithMandatoryTls() {
        assertThatCode(() -> SecretPolicyValidator.validate(createProdEnv(VALID_PROD_URL, VALID_PROD_USER)))
                .doesNotThrowAnyException();

        String verifyFullUrl = "jdbc:postgresql://swift-postgres:5432/postgres?sslmode=verify-full";
        assertThatCode(() -> SecretPolicyValidator.validate(createProdEnv(verifyFullUrl, VALID_PROD_USER)))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("prod profile rejects superuser DATABASE_USER (postgres, supabase_admin, root)")
    void prodRejectsSuperuserDatabaseUser() {
        for (String bannedRole : new String[]{"postgres", "supabase_admin", "root"}) {
            MockEnvironment env = createProdEnv(VALID_PROD_URL, bannedRole);
            assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                    .isInstanceOf(SecretValidationException.class)
                    .hasMessageContaining("DATABASE_USER")
                    .hasMessageContaining("superuser/admin database role is forbidden");
        }
    }

    @Test
    @DisplayName("prod profile rejects sslmode=disable, sslmode=prefer, and missing sslmode without leaking credentials")
    void prodRejectsWeakOrMissingSslModeWithoutLeakingCredentials() {
        String[] insecureUrls = new String[]{
                "jdbc:postgresql://swift-postgres:5432/postgres?sslmode=disable",
                "jdbc:postgresql://swift-postgres:5432/postgres?sslmode=prefer",
                "jdbc:postgresql://swift-postgres:5432/postgres?sslmode=allow",
                "jdbc:postgresql://swift-postgres:5432/postgres"
        };

        for (String insecureUrl : insecureUrls) {
            MockEnvironment env = createProdEnv(insecureUrl, VALID_PROD_USER);
            assertThatThrownBy(() -> SecretPolicyValidator.validate(env))
                    .isInstanceOf(SecretValidationException.class)
                    .hasMessageContaining("DATABASE_URL")
                    .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(VALID_PROD_PASSWORD));
        }
    }

    @Test
    @DisplayName("local profile remains relaxed for developer workstations")
    void localProfileAllowsLocalPostgresDefaults() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("local");
        env.setProperty("spring.datasource.url", "jdbc:postgresql://localhost:54422/postgres?sslmode=prefer");
        env.setProperty("spring.datasource.username", "postgres");
        env.setProperty("spring.datasource.password", "postgres");

        assertThatCode(() -> SecretPolicyValidator.validate(env)).doesNotThrowAnyException();
    }
}
