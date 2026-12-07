/**
 * SpecKit Contract: Fail-Fast Secret Management & Server-Only Guardrails (SIAA-139)
 */

export type SecretViolationCode =
  | 'MISSING_OR_BLANK'
  | 'BANNED_DEFAULT'
  | 'BELOW_MIN_LENGTH'
  | 'LOW_ENTROPY';

export interface SecretPolicyRule {
  readonly envVar: string;
  readonly springProperty?: string;
  readonly minLength: number;
  readonly requireCharClasses?: number;
  readonly requireDistinctChars?: number;
  readonly checkBannedDefaults: boolean;
}

export interface SecretValidationViolation {
  readonly envVar: string;
  readonly code: SecretViolationCode;
  /** Human-readable reason. MUST NEVER contain the raw secret value. */
  readonly reason: string;
}

export interface SecretValidationReport {
  readonly valid: boolean;
  readonly violations: readonly SecretValidationViolation[];
}

export interface BundleScanResult {
  readonly scannedFiles: number;
  readonly findings: readonly {
    readonly file: string;
    readonly pattern: string;
  }[];
}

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

export const SPRING_BOOT_SECRET_RULES: readonly SecretPolicyRule[] = [
  {
    envVar: 'DATABASE_URL',
    springProperty: 'spring.datasource.url',
    minLength: 10,
    checkBannedDefaults: false,
  },
  {
    envVar: 'DATABASE_USER',
    springProperty: 'spring.datasource.username',
    minLength: 1,
    checkBannedDefaults: false,
  },
  {
    envVar: 'DATABASE_PASSWORD',
    springProperty: 'spring.datasource.password',
    minLength: 12,
    requireCharClasses: 2,
    checkBannedDefaults: true,
  },
  {
    envVar: 'ADMIN_ELEVATION_PASSWORD',
    springProperty: 'swift.auth.admin-elevation-password',
    minLength: 12,
    requireCharClasses: 2,
    checkBannedDefaults: true,
  },
  {
    envVar: 'ADMIN_ELEVATION_PIN',
    springProperty: 'swift.auth.admin-elevation-pin',
    minLength: 6,
    requireDistinctChars: 2,
    checkBannedDefaults: true,
  },
] as const;
