/**
 * OWASP CSV Formula-Injection (DDE) neutralization & RFC 4180 cell escaping (SIAA-144 / [SEC-08]).
 */

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const TRIMMED_FORMULA_TRIGGER_REGEX = /^[=+\-@]/;

/**
 * Neutralizes spreadsheet formula-injection payloads (=, +, -, @, TAB, CR)
 * by prefixing a single quote (') so spreadsheet clients treat the cell as literal text.
 */
export function neutralizeCsvFormula(value: string): string {
  if (!value) {
    return '';
  }

  if (FORMULA_TRIGGER_REGEX.test(value)) {
    return `'${value}`;
  }

  const trimmed = value.trimStart();
  if (trimmed.length > 0 && TRIMMED_FORMULA_TRIGGER_REGEX.test(trimmed)) {
    return `'${value}`;
  }

  return value;
}

/**
 * Sanitizes a user-supplied text or object value for CSV output:
 * 1. Neutralizes formula triggers (=, +, -, @, TAB, CR)
 * 2. Applies RFC 4180 quoting and double-quote escaping
 */
export function sanitizeCsvTextCell(
  value: unknown,
  options: { alwaysQuote?: boolean } = {}
): string {
  const { alwaysQuote = false } = options;

  if (value === null || value === undefined) {
    return alwaysQuote ? '""' : '';
  }

  let raw: string;
  if (typeof value === 'object') {
    raw = JSON.stringify(value);
  } else if (typeof value === 'string') {
    raw = value;
  } else {
    raw = String(value as number | boolean | bigint);
  }

  const safe = neutralizeCsvFormula(raw);

  if (alwaysQuote || /[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}
