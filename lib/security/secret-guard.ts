import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const BANNED_DEFAULT_SECRETS: readonly string[] = [
  'postgres',
  'password',
  'admin',
  'admin123',
  'root',
  'secret',
  'changeme',
  'default',
  '8888',
  '1234',
  '0000',
  '1111',
  '9999',
  'mock-service-key',
  'mock-anon-key',
] as const;

const BANNED_SET = new Set(BANNED_DEFAULT_SECRETS.map((s) => s.toLowerCase()));

export class SecretConfigurationError extends Error {
  public readonly violations: readonly string[];

  constructor(violations: readonly string[]) {
    super(
      [
        'SWIFT Fail-Fast Secret Validation failed:',
        ...violations.map((v) => `  - ${v}`),
      ].join('\n')
    );
    this.name = 'SecretConfigurationError';
    this.violations = Object.freeze([...violations]);
  }
}

export interface SecretValidationOptions {
  minLength?: number;
  requireCharClasses?: number;
  requireDistinctChars?: number;
  checkBannedDefaults?: boolean;
}

export function isBannedDefaultSecret(value: string | undefined | null): boolean {
  if (!value) {
    return false;
  }
  return BANNED_SET.has(value.trim().toLowerCase());
}

function countCharacterClasses(value: string): number {
  let classes = 0;
  if (/[a-z]/.test(value)) classes += 1;
  if (/[A-Z]/.test(value)) classes += 1;
  if (/\d/.test(value)) classes += 1;
  if (/[^a-zA-Z0-9]/.test(value)) classes += 1;
  return classes;
}

/**
 * Validates a secret value and returns human-readable violation reasons.
 * Invariant: NEVER includes the raw or partial secret value in any message.
 */
export function validateSecretValue(
  envVarName: string,
  value: string | undefined | null,
  options: SecretValidationOptions = {}
): string[] {
  const {
    minLength = 12,
    requireCharClasses = 0,
    requireDistinctChars = 0,
    checkBannedDefaults = true,
  } = options;

  const violations: string[] = [];

  if (!value || !value.trim()) {
    violations.push(`${envVarName}: missing or blank in production`);
    return violations;
  }

  const trimmed = value.trim();

  if (checkBannedDefaults && isBannedDefaultSecret(trimmed)) {
    violations.push(`${envVarName}: matches a banned weak default secret`);
    return violations;
  }

  if (trimmed.length < minLength) {
    violations.push(`${envVarName}: must be at least ${minLength} characters long`);
  }

  if (requireCharClasses > 0 && countCharacterClasses(trimmed) < requireCharClasses) {
    violations.push(
      `${envVarName}: insufficient entropy (must contain at least ${requireCharClasses} character classes)`
    );
  }

  if (requireDistinctChars > 0) {
    const distinct = new Set(trimmed).size;
    if (distinct < requireDistinctChars) {
      violations.push(
        `${envVarName}: insufficient entropy (cannot consist of fewer than ${requireDistinctChars} distinct characters)`
      );
    }
  }

  return violations;
}

/**
 * Constant-time secret equality comparison using SHA-256 normalization so length
 * differences do not leak timing information.
 */
export function timingSafeSecretEqual(
  provided: string | undefined | null,
  expected: string | undefined | null
): boolean {
  if (!provided || !expected) {
    return false;
  }
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

/**
 * Asserts that SUPABASE_SERVICE_ROLE_KEY is properly configured in production
 * environments. Throws SecretConfigurationError without leaking the value.
 */
export function assertProductionServiceRoleKey(
  env: Record<string, string | undefined> = process.env
): string {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const violations = validateSecretValue('SUPABASE_SERVICE_ROLE_KEY', key, {
    minLength: 20,
    checkBannedDefaults: true,
  });
  if (violations.length > 0) {
    throw new SecretConfigurationError(violations);
  }
  return key!.trim();
}

export interface BundleSecretFinding {
  file: string;
  pattern: string;
}

export interface BundleSecretScanResult {
  scannedFiles: number;
  findings: BundleSecretFinding[];
}

const DEFAULT_LEAK_PATTERNS: readonly { name: string; regex: RegExp }[] = [
  { name: 'SUPABASE_SERVICE_ROLE_KEY_IDENTIFIER', regex: /\bSUPABASE_SERVICE_ROLE_KEY\b/ },
  { name: 'POSTGRES_CONNECTION_URI', regex: /postgres(?:ql)?:\/\/[^:/\s"']+:[^@\s"']+@/i },
  { name: 'JDBC_POSTGRES_URI', regex: /jdbc:postgresql:\/\/[^\s"']+/i },
  { name: 'PRIVATE_KEY_HEADER', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

function scanFileContent(
  fullPath: string,
  content: string,
  nonEmptyLiterals: readonly string[],
  findings: BundleSecretFinding[]
): void {
  for (const { name, regex } of DEFAULT_LEAK_PATTERNS) {
    if (regex.test(content)) {
      findings.push({ file: fullPath, pattern: name });
    }
  }
  for (let idx = 0; idx < nonEmptyLiterals.length; idx += 1) {
    if (content.includes(nonEmptyLiterals[idx])) {
      findings.push({ file: fullPath, pattern: `LITERAL_SECRET_${idx + 1}` });
    }
  }
}

/**
 * Recursively scans a built static asset directory (e.g. `.next/static`) for leaked
 * server-only secrets, connection strings, or specific literal secret values.
 */
export function scanDirectoryForLeakedSecrets(
  rootDir: string,
  literalSecrets: readonly string[] = []
): BundleSecretScanResult {
  const findings: BundleSecretFinding[] = [];
  let scannedFiles = 0;

  const nonEmptyLiterals = literalSecrets
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  function walk(currentDir: string): void {
    const entries = readdirSync(currentDir);
    for (const entry of entries) {
      const fullPath = join(currentDir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile() && /\.(js|mjs|cjs|css|json|map|txt)$/i.test(entry)) {
        scannedFiles += 1;
        const content = readFileSync(fullPath, 'utf8');
        scanFileContent(fullPath, content, nonEmptyLiterals, findings);
      }
    }
  }

  walk(rootDir);
  return { scannedFiles, findings };
}
