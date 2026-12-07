package com.swift.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;

/**
 * Fail-fast {@link EnvironmentPostProcessor} that validates required secrets before
 * HikariCP, JPA, or Spring Security beans initialize.
 *
 * <p>Ordered at {@link Ordered#LOWEST_PRECEDENCE} so all YAML/profile property sources
 * have already been loaded into the {@link ConfigurableEnvironment}.
 */
public class SecretManagementEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        SecretPolicyValidator.validate(environment);
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }
}
