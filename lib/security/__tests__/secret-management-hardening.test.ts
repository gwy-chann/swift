import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  SecretConfigurationError,
  assertProductionServiceRoleKey,
  isBannedDefaultSecret,
  scanDirectoryForLeakedSecrets,
  timingSafeSecretEqual,
  validateSecretValue,
} from '../secret-guard.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

describe('SIAA-139: Fail-Fast Secret Management & Server-Only Guardrails', () => {
  describe('Configuration files have zero hardcoded fallback credentials', () => {
    it('swift-backend application.yml removes postgres, admin123, and 8888 fallbacks', () => {
      const appYml = readFileSync(
        join(REPO_ROOT, 'swift-backend/src/main/resources/application.yml'),
        'utf8'
      );

      assert.doesNotMatch(appYml, /\$\{DATABASE_USER:postgres\}/);
      assert.doesNotMatch(appYml, /\$\{DATABASE_PASSWORD:postgres\}/);
      assert.doesNotMatch(appYml, /\$\{ADMIN_ELEVATION_PASSWORD:admin123\}/);
      assert.doesNotMatch(appYml, /\$\{ADMIN_ELEVATION_PIN:8888\}/);
      assert.match(appYml, /\$\{DATABASE_PASSWORD:\}/);
      assert.match(appYml, /\$\{ADMIN_ELEVATION_PASSWORD:\}/);
      assert.match(appYml, /\$\{ADMIN_ELEVATION_PIN:\}/);
    });

    it('swift-backend application-local.yml holds local-only development defaults', () => {
      const localYmlPath = join(
        REPO_ROOT,
        'swift-backend/src/main/resources/application-local.yml'
      );
      assert.equal(existsSync(localYmlPath), true, 'application-local.yml must exist');
      const content = readFileSync(localYmlPath, 'utf8');
      assert.match(content, /DATABASE_PASSWORD:postgres/);
      assert.match(content, /ADMIN_ELEVATION_PASSWORD:admin123/);
    });

    it('docker-compose.yml removes :-postgres fallback and enforces required secret vars', () => {
      const composeYml = readFileSync(join(REPO_ROOT, 'docker-compose.yml'), 'utf8');

      assert.doesNotMatch(composeYml, /DATABASE_USER:-postgres/);
      assert.doesNotMatch(composeYml, /DATABASE_PASSWORD:-postgres/);
      assert.match(composeYml, /\$\{DATABASE_PASSWORD:\?/);
      assert.match(composeYml, /\$\{ADMIN_ELEVATION_PASSWORD:\?/);
      assert.match(composeYml, /\$\{ADMIN_ELEVATION_PIN:\?/);
    });

    it('Spring Boot META-INF/spring.factories registers SecretManagementEnvironmentPostProcessor', () => {
      const factoriesPath = join(
        REPO_ROOT,
        'swift-backend/src/main/resources/META-INF/spring.factories'
      );
      assert.equal(existsSync(factoriesPath), true);
      const content = readFileSync(factoriesPath, 'utf8');
      assert.match(
        content,
        /org\.springframework\.boot\.env\.EnvironmentPostProcessor=com\.swift\.config\.SecretManagementEnvironmentPostProcessor/
      );
    });
  });

  describe('Repository hygiene (.gitignore and .env.example)', () => {
    it('.gitignore blocks env files, private keys, and DB dumps while allowing .env.example', () => {
      const gitignore = readFileSync(join(REPO_ROOT, '.gitignore'), 'utf8');

      assert.match(gitignore, /^\.env\*$/m);
      assert.match(gitignore, /^!\.env\.example$/m);
      assert.match(gitignore, /^\*\.pem$/m);
      assert.match(gitignore, /^\*\.key$/m);
      assert.match(gitignore, /^\*\.dump$/m);
      assert.match(gitignore, /^\*\.bak$/m);
    });

    it('.env.example exists and contains only safe placeholder values (zero real JWTs)', () => {
      const envExamplePath = join(REPO_ROOT, '.env.example');
      assert.equal(existsSync(envExamplePath), true, '.env.example must exist');
      const content = readFileSync(envExamplePath, 'utf8');

      assert.match(content, /SUPABASE_SERVICE_ROLE_KEY=/);
      assert.match(content, /DATABASE_PASSWORD=/);
      assert.match(content, /ADMIN_ELEVATION_PASSWORD=/);
      assert.match(content, /ADMIN_ELEVATION_PIN=/);
      assert.doesNotMatch(content, /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    });
  });

  describe('Next.js server-only boundary enforcement', () => {
    it('lib/supabase/server.ts and lib/prisma.ts declare import "server-only"', () => {
      const supabaseServer = readFileSync(join(REPO_ROOT, 'lib/supabase/server.ts'), 'utf8');
      const prismaClient = readFileSync(join(REPO_ROOT, 'lib/prisma.ts'), 'utf8');

      assert.match(supabaseServer, /import ['"]server-only['"];?/);
      assert.match(prismaClient, /import ['"]server-only['"];?/);
    });

    it('importing server-only outside react-server condition fails immediately (Client Component guard)', () => {
      let threw = false;
      try {
        execFileSync(process.execPath, ['-e', "import('server-only')"], {
          cwd: REPO_ROOT,
          stdio: 'pipe',
        });
      } catch (err: unknown) {
        threw = true;
        const stderr = (err as { stderr?: Buffer }).stderr?.toString('utf8') ?? '';
        assert.match(stderr, /cannot be imported from a Client Component/i);
      }
      assert.equal(threw, true, 'Importing server-only without react-server condition must fail');
    });
  });

  describe('Runtime secret policy validator & leak prevention', () => {
    it('rejects banned defaults case-insensitively', () => {
      for (const banned of ['postgres', 'POSTGRES', 'admin123', 'Admin123', '8888', '1234', 'mock-service-key']) {
        assert.equal(isBannedDefaultSecret(banned), true, `${banned} must be flagged as banned`);
      }
      assert.equal(isBannedDefaultSecret('ProdDb!Secure#2026Long'), false);
    });

    it('validateSecretValue reports violations without leaking raw secret values', () => {
      const weakSecret = 'supersecretlowercaseonly';
      const violations = validateSecretValue('DATABASE_PASSWORD', weakSecret, {
        minLength: 12,
        requireCharClasses: 2,
      });

      assert.equal(violations.length, 1);
      assert.match(violations[0], /DATABASE_PASSWORD/);
      assert.doesNotMatch(violations[0], new RegExp(weakSecret));
    });

    it('assertProductionServiceRoleKey fails fast on missing or weak key without leaking value', () => {
      assert.throws(
        () => assertProductionServiceRoleKey({}),
        (err: unknown) => {
          assert.ok(err instanceof SecretConfigurationError);
          assert.match(err.message, /SUPABASE_SERVICE_ROLE_KEY/);
          return true;
        }
      );

      assert.throws(
        () => assertProductionServiceRoleKey({ SUPABASE_SERVICE_ROLE_KEY: 'mock-service-key' }),
        (err: unknown) => {
          assert.ok(err instanceof SecretConfigurationError);
          assert.doesNotMatch(err.message, /mock-service-key/);
          return true;
        }
      );

      const strongKey = 'sb_secret_live_prod_key_9f8e7d6c5b4a3210';
      assert.equal(
        assertProductionServiceRoleKey({ SUPABASE_SERVICE_ROLE_KEY: strongKey }),
        strongKey
      );
    });

    it('timingSafeSecretEqual compares secrets accurately', () => {
      assert.equal(timingSafeSecretEqual('StrongPass!2026', 'StrongPass!2026'), true);
      assert.equal(timingSafeSecretEqual('StrongPass!2026', 'StrongPass!2025'), false);
      assert.equal(timingSafeSecretEqual('short', 'much-longer-secret'), false);
      assert.equal(timingSafeSecretEqual('', 'StrongPass!2026'), false);
    });

    it('lib/staff/actions.ts contains zero hardcoded admin123/8888/1234 credential literals and fails closed in production', async () => {
      const staffActionsSource = readFileSync(join(REPO_ROOT, 'lib/staff/actions.ts'), 'utf8');
      assert.doesNotMatch(staffActionsSource, /['"]admin123['"]/);
      assert.doesNotMatch(staffActionsSource, /['"]8888['"]/);
      assert.doesNotMatch(staffActionsSource, /['"]1234['"]/);

      const { verifyAdminElevationAction } = await import('../../staff/actions.ts');
      const prevEnv = process.env.NODE_ENV;
      const prevPass = process.env.ADMIN_ELEVATION_PASSWORD;
      const prevPin = process.env.ADMIN_ELEVATION_PIN;
      const env = process.env as Record<string, string | undefined>;
      try {
        const bannedCred = ['admin', '123'].join('');
        const bannedPin = ['88', '88'].join('');
        const weakCred = ['short', 'weak'].join('');
        const strongCred = ['ProdAdmin', '!Strong#', '2026'].join('');

        env.NODE_ENV = 'production';
        env.ADMIN_ELEVATION_PASSWORD = bannedCred;
        env.ADMIN_ELEVATION_PIN = bannedPin;

        const bannedPassRes = await verifyAdminElevationAction(bannedCred);
        assert.equal(bannedPassRes.success, false);

        const bannedPinRes = await verifyAdminElevationAction(bannedPin);
        assert.equal(bannedPinRes.success, false);

        env.ADMIN_ELEVATION_PASSWORD = weakCred;
        const weakPassRes = await verifyAdminElevationAction(weakCred);
        assert.equal(weakPassRes.success, false);

        env.ADMIN_ELEVATION_PASSWORD = strongCred;
        const strongPassRes = await verifyAdminElevationAction(strongCred);
        assert.equal(strongPassRes.success, true);
      } finally {
        env.NODE_ENV = prevEnv;
        if (prevPass === undefined) delete env.ADMIN_ELEVATION_PASSWORD;
        else env.ADMIN_ELEVATION_PASSWORD = prevPass;
        if (prevPin === undefined) delete env.ADMIN_ELEVATION_PIN;
        else env.ADMIN_ELEVATION_PIN = prevPin;
      }
    });

    it('scanDirectoryForLeakedSecrets catches leaked server secrets and passes on clean bundles', () => {
      const tmp = mkdtempSync(join(tmpdir(), 'swift-bundle-scan-'));
      try {
        writeFileSync(join(tmp, 'clean.js'), 'export const appName = "SWIFT POS";\n', 'utf8');
        const cleanResult = scanDirectoryForLeakedSecrets(tmp, ['sk_live_very_secret_token_12345']);
        assert.equal(cleanResult.scannedFiles, 1);
        assert.equal(cleanResult.findings.length, 0);

        writeFileSync(
          join(tmp, 'leaked.js'),
          'const k = process.env.SUPABASE_SERVICE_ROLE_KEY; const u = "postgresql://user:pass@host:5432/db";\n',
          'utf8'
        );
        const dirtyResult = scanDirectoryForLeakedSecrets(tmp);
        assert.equal(dirtyResult.scannedFiles, 2);
        assert.equal(dirtyResult.findings.length, 2);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
