package com.swift.common.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Externalized anti-exfiltration bounds and rate quota settings for data exports (SIAA-144 / [SEC-08]).
 */
@Component
@ConfigurationProperties(prefix = "swift.export")
public class ExportGovernanceProperties {

    private int maxRows = 10_000;
    private int maxDateRangeDays = 366;
    private int maxExportsPerHour = 10;

    public int getMaxRows() {
        return maxRows;
    }

    public void setMaxRows(int maxRows) {
        this.maxRows = maxRows;
    }

    public int getMaxDateRangeDays() {
        return maxDateRangeDays;
    }

    public void setMaxDateRangeDays(int maxDateRangeDays) {
        this.maxDateRangeDays = maxDateRangeDays;
    }

    public int getMaxExportsPerHour() {
        return maxExportsPerHour;
    }

    public void setMaxExportsPerHour(int maxExportsPerHour) {
        this.maxExportsPerHour = maxExportsPerHour;
    }
}
