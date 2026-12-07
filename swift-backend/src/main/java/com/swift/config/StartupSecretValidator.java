package com.swift.config;

import jakarta.annotation.PostConstruct;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Defense-in-depth {@code @PostConstruct} validator ensuring secret policies are enforced
 * even if properties are dynamically injected after {@link SecretManagementEnvironmentPostProcessor}.
 */
@Component
public class StartupSecretValidator {

    private final Environment environment;

    public StartupSecretValidator(Environment environment) {
        this.environment = environment;
    }

    @PostConstruct
    public void validateOnStartup() {
        SecretPolicyValidator.validate(environment);
    }
}
