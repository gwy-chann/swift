package com.swift.common.security;

/**
 * OWASP CSV Formula-Injection (DDE) neutralization and RFC 4180 cell escaping utility (SIAA-144).
 */
public final class CsvFormulaSanitizer {

    private CsvFormulaSanitizer() {
    }

    /**
     * Neutralizes spreadsheet formula triggers (=, +, -, @, TAB, CR) by prefixing a single quote.
     * Also checks trimmed content so leading spaces cannot bypass spreadsheet formula evaluation.
     */
    public static String neutralize(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }

        char first = value.charAt(0);
        if (isDangerousLeadingChar(first)) {
            return "'" + value;
        }

        String trimmed = value.stripLeading();
        if (!trimmed.isEmpty() && isFormulaTrigger(trimmed.charAt(0))) {
            return "'" + value;
        }

        return value;
    }

    /**
     * Applies formula-injection neutralization followed by RFC 4180 quoting/escaping.
     */
    public static String sanitizeCell(String value) {
        if (value == null) {
            return "";
        }
        String safe = neutralize(value);
        if (safe.contains(",") || safe.contains("\"") || safe.contains("\n") || safe.contains("\r")) {
            return "\"" + safe.replace("\"", "\"\"") + "\"";
        }
        return safe;
    }

    private static boolean isDangerousLeadingChar(char c) {
        return isFormulaTrigger(c) || c == '\t' || c == '\r';
    }

    private static boolean isFormulaTrigger(char c) {
        return c == '=' || c == '+' || c == '-' || c == '@';
    }
}
