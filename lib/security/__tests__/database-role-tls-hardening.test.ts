import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  ALLOWED_PRODUCTION_SSL_MODES,
  BANNED_PRODUCTION_DB_USERS,
  DATABASE_HARDENING_MANIFEST,
  DatabaseConfigurationError,
  assertProductionDatabaseConfig,
  validateDatabaseConnectionUrl,
} from '../database-guard.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

function readRepoFile(relPath: string): string {
  const fullPath = join(REPO_ROOT, relPath);
  assert.equal(existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  return readFileSync(fullPath, 'utf8');
}

function stripSqlComments(sql: string): string {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
}

describe('SIAA-138 ([SEC-02]): Least-Privilege PG Roles, Mandatory TLS & Dump Prevention', () => {
  describe('Section 1: PostgreSQL Least-Privilege Roles Migration', () => {
    const migrationSql = readRepoFile(DATABASE_HARDENING_MANIFEST.migrationFile);
    const executableSql = stripSqlComments(migrationSql);

    it('provisions swift_app, swift_migrator, and swift_backup with strict non-superuser attributes', () => {
      for (const role of [
        DATABASE_HARDENING_MANIFEST.appRole,
        DATABASE_HARDENING_MANIFEST.migratorRole,
        DATABASE_HARDENING_MANIFEST.backupRole,
      ]) {
        const loginKeyword = role.canLogin ? 'LOGIN' : 'NOLOGIN';
        const alterRegex = new RegExp(
          `ALTER\\s+ROLE\\s+${role.roleName}\\s+WITH\\s+${loginKeyword}\\s+NOSUPERUSER\\s+NOCREATEDB\\s+NOCREATEROLE\\s+NOINHERIT\\s+NOREPLICATION\\s+NOBYPASSRLS;`,
          'i'
        );
        assert.match(executableSql, alterRegex, `Missing strict ALTER ROLE for ${role.roleName}`);
      }
    });

    it('contains zero hardcoded PASSWORD literals in SQL migration', () => {
      assert.doesNotMatch(executableSql, /\bPASSWORD\s+'[^']*'/i);
    });

    it('revokes all dangerous predefined PostgreSQL file/dump/program roles', () => {
      for (const predefinedRole of DATABASE_HARDENING_MANIFEST.revokedPredefinedRoles) {
        assert.match(
          executableSql,
          new RegExp(`'${predefinedRole}'`, 'i'),
          `Migration must explicitly revoke ${predefinedRole}`
        );
      }
      assert.match(executableSql, /REVOKE\s+CREATE\s+ON\s+SCHEMA\s+public\s+FROM\s+PUBLIC,\s*swift_app,\s*swift_backup;/i);
      assert.match(executableSql, /REVOKE\s+ALL\s+ON\s+SCHEMA\s+private\s+FROM\s+PUBLIC,\s*swift_app,\s*swift_backup/i);
    });

    it('grants SELECT/INSERT/UPDATE on mutable tables and SELECT/INSERT only on append-only tables', () => {
      const mutableTables = DATABASE_HARDENING_MANIFEST.tableGrants
        .filter((g) => g.tier === 'mutable')
        .map((g) => g.table);
      const appendOnlyTables = DATABASE_HARDENING_MANIFEST.tableGrants
        .filter((g) => g.tier === 'append_only')
        .map((g) => g.table);

      assert.equal(mutableTables.length + appendOnlyTables.length, 16);

      for (const table of mutableTables) {
        assert.match(
          executableSql,
          new RegExp(`GRANT\\s+SELECT,\\s*INSERT,\\s*UPDATE\\s+ON\\s+TABLE[\\s\\S]*?public\\.${table}[\\s\\S]*?TO\\s+swift_app;`, 'i'),
          `Mutable table ${table} must be granted SELECT, INSERT, UPDATE to swift_app`
        );
      }

      for (const table of appendOnlyTables) {
        assert.match(
          executableSql,
          new RegExp(`GRANT\\s+SELECT,\\s*INSERT\\s+ON\\s+TABLE[\\s\\S]*?public\\.${table}[\\s\\S]*?TO\\s+swift_app;`, 'i'),
          `Append-only table ${table} must be granted SELECT, INSERT only to swift_app`
        );
      }

      // Never grant DELETE, TRUNCATE, or GRANT ALL to swift_app
      const sqlStatements = executableSql.split(';').map((s) => s.trim());
      const swiftAppGrants = sqlStatements.filter(
        (s) => /^GRANT\b/i.test(s) && /\bTO\s+swift_app\b/i.test(s)
      );
      assert.ok(swiftAppGrants.length > 0, 'Expected explicit GRANT statements for swift_app');
      for (const stmt of swiftAppGrants) {
        assert.doesNotMatch(stmt, /^GRANT\s+ALL\b/i);
        assert.doesNotMatch(stmt, /\bDELETE\b/i);
        assert.doesNotMatch(stmt, /\bTRUNCATE\b/i);
      }
    });

    it('grants EXECUTE only on approved RPCs and explicitly denies verify_profile_pin_hash', () => {
      for (const rpc of DATABASE_HARDENING_MANIFEST.approvedAppRpcs) {
        const escaped = rpc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.match(
          executableSql,
          new RegExp(`GRANT\\s+EXECUTE\\s+ON\\s+FUNCTION\\s+${escaped}\\s+TO\\s+swift_app;`, 'i'),
          `Missing GRANT EXECUTE for ${rpc}`
        );
      }

      for (const deniedRpc of DATABASE_HARDENING_MANIFEST.deniedAppRpcs) {
        const escaped = deniedRpc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.match(
          executableSql,
          new RegExp(`REVOKE\\s+ALL\\s+ON\\s+FUNCTION\\s+${escaped}\\s+FROM\\s+PUBLIC,\\s*swift_app`, 'i'),
          `Missing explicit REVOKE for ${deniedRpc}`
        );
      }
    });

    it('enforces bounded session timeouts and locked search_path on swift_app', () => {
      assert.match(executableSql, /ALTER\s+ROLE\s+swift_app\s+SET\s+statement_timeout\s*=\s*'15s';/i);
      assert.match(
        executableSql,
        /ALTER\s+ROLE\s+swift_app\s+SET\s+idle_in_transaction_session_timeout\s*=\s*'30s';/i
      );
      assert.match(executableSql, /ALTER\s+ROLE\s+swift_app\s+SET\s+lock_timeout\s*=\s*'5s';/i);
      assert.match(executableSql, /ALTER\s+ROLE\s+swift_app\s+SET\s+search_path\s*=\s*'public';/i);
    });
  });

  describe('Section 2: Hardened PostgreSQL TLS & HBA Server Configuration', () => {
    it('postgresql.prod.conf enforces TLS 1.2+ and scram-sha-256', () => {
      const pgConf = readRepoFile(DATABASE_HARDENING_MANIFEST.postgresProdConfFile);
      assert.match(pgConf, /^ssl\s*=\s*on$/m);
      assert.match(pgConf, /^ssl_min_protocol_version\s*=\s*'TLSv1\.2'$/m);
      assert.match(pgConf, /^password_encryption\s*=\s*'scram-sha-256'$/m);
    });

    it('pg_hba.prod.conf rejects all hostnossl connections and remote postgres superuser logins', () => {
      const pgHba = readRepoFile(DATABASE_HARDENING_MANIFEST.pgHbaProdConfFile);
      assert.match(pgHba, /^hostnossl\s+all\s+all\s+0\.0\.0\.0\/0\s+reject$/m);
      assert.match(pgHba, /^hostnossl\s+all\s+all\s+::\/0\s+reject$/m);
      assert.match(pgHba, /^hostssl\s+all\s+postgres\s+0\.0\.0\.0\/0\s+reject$/m);
      assert.match(pgHba, /^hostssl\s+all\s+swift_app\s+10\.0\.0\.0\/8\s+scram-sha-256$/m);
      assert.match(pgHba, /^hostssl\s+all\s+swift_app\s+172\.16\.0\.0\/12\s+scram-sha-256$/m);
    });
  });

  describe('Section 3: Production Docker Network Isolation & .env.example', () => {
    it('docker-compose.prod.yml removes host ports on swift-backend and isolates backend/DB on internal network', () => {
      const prodCompose = readRepoFile(DATABASE_HARDENING_MANIFEST.prodComposeFile);

      const backendBlock =
        prodCompose.split(/\r?\n {2}swift-backend:/)[1]?.split(/\r?\n {2}swift-postgres:/)[0] ?? '';
      const postgresBlock =
        prodCompose.split(/\r?\n {2}swift-postgres:/)[1]?.split(/\r?\nnetworks:/)[0] ?? '';

      assert.match(backendBlock, /ports:\s*!reset\s*\[\]/);
      assert.match(backendBlock, /SPRING_PROFILES_ACTIVE=prod/);
      assert.match(postgresBlock, /expose:\r?\n\s*-\s*"5432"/);
      // Ensure swift-postgres has zero host ports publishing
      const hasPostgresPorts = postgresBlock
        .split(/\r?\n/)
        .some((line) => line.trimStart().startsWith('ports:'));
      assert.equal(hasPostgresPorts, false, 'swift-postgres must not publish host ports');
      // Ensure swift-internal network is marked internal: true
      assert.match(prodCompose, /swift-internal:\r?\n\s*driver:\s*bridge\r?\n\s*internal:\s*true/);
    });

    it('.env.example specifies swift_app and sslmode=require for production without real secrets', () => {
      const envExample = readRepoFile('.env.example');
      assert.match(envExample, /DATABASE_USER=swift_app/);
      assert.match(envExample, /sslmode=require/);
      assert.doesNotMatch(envExample, /sslmode=disable/);
    });
  });

  describe('Section 4: Spring Boot Policy Integration', () => {
    it('wires DatabaseSecurityPolicyValidator into SecretPolicyValidator and hardens application.yml', () => {
      const secretPolicy = readRepoFile(
        'swift-backend/src/main/java/com/swift/config/SecretPolicyValidator.java'
      );
      const dbPolicy = readRepoFile(
        'swift-backend/src/main/java/com/swift/config/DatabaseSecurityPolicyValidator.java'
      );
      const appYml = readRepoFile('swift-backend/src/main/resources/application.yml');
      const dbTests = readRepoFile(
        'swift-backend/src/test/java/com/swift/config/DatabaseSecurityPolicyTests.java'
      );

      assert.match(secretPolicy, /DatabaseSecurityPolicyValidator\.validate\(/);
      assert.match(dbPolicy, /BANNED_SUPERUSER_ROLES/);
      assert.match(dbPolicy, /ALLOWED_PRODUCTION_SSL_MODES/);
      assert.match(
        appYml,
        /show-details:\s*\$\{ACTUATOR_HEALTH_SHOW_DETAILS:(?:never|when_authorized)\}/
      );
      assert.match(appYml, /roles:\s*ADMIN/);
      assert.match(appYml, /statement_timeout/);
      assert.match(dbTests, /prodRejectsSuperuserDatabaseUser/);
      assert.match(dbTests, /prodRejectsWeakOrMissingSslModeWithoutLeakingCredentials/);
    });
  });

  describe('Section 5: Next.js & Prisma Runtime Database Security Guard', () => {
    it('accepts least-privilege swift_app URLs with require, verify-ca, and verify-full', () => {
      for (const mode of ALLOWED_PRODUCTION_SSL_MODES) {
        const url = `postgresql://swift_app:VeryStrong!Pass2026@swift-postgres:5432/postgres?sslmode=${mode}`;
        const result = validateDatabaseConnectionUrl(url);
        assert.equal(result.valid, true, `Expected sslmode=${mode} to be accepted`);
        assert.equal(result.resolvedUser, 'swift_app');
        assert.equal(result.resolvedSslMode, mode);
      }

      const jdbcResult = validateDatabaseConnectionUrl(
        'jdbc:postgresql://swift-postgres:5432/postgres?sslmode=require',
        { explicitUser: 'swift_app' }
      );
      assert.equal(jdbcResult.valid, true);
    });

    it('rejects all banned superuser roles without echoing raw passwords', () => {
      const secretPassword = 'UltraSecret!Password9876';
      for (const bannedUser of BANNED_PRODUCTION_DB_USERS) {
        const url = `postgresql://${bannedUser}:${secretPassword}@swift-postgres:5432/postgres?sslmode=require`;
        assert.throws(
          () => assertProductionDatabaseConfig({ DATABASE_URL: url }),
          (err: unknown) => {
            assert.ok(err instanceof DatabaseConfigurationError);
            assert.match(err.message, /superuser\/admin database role is forbidden/i);
            assert.equal(
              err.message.includes(secretPassword),
              false,
              'Error message must NEVER leak raw password'
            );
            return true;
          }
        );
      }
    });

    it('rejects missing sslmode and weak sslmodes (disable, allow, prefer) without leaking passwords', () => {
      const secretPassword = 'AnotherSecret!Password4321';
      const insecureUrls = [
        `postgresql://swift_app:${secretPassword}@swift-postgres:5432/postgres`,
        `postgresql://swift_app:${secretPassword}@swift-postgres:5432/postgres?sslmode=disable`,
        `postgresql://swift_app:${secretPassword}@swift-postgres:5432/postgres?sslmode=allow`,
        `postgresql://swift_app:${secretPassword}@swift-postgres:5432/postgres?sslmode=prefer`,
      ];

      for (const url of insecureUrls) {
        assert.throws(
          () => assertProductionDatabaseConfig({ DATABASE_URL: url }),
          (err: unknown) => {
            assert.ok(err instanceof DatabaseConfigurationError);
            assert.match(err.message, /TLS|sslmode/i);
            assert.equal(
              err.message.includes(secretPassword),
              false,
              'Error message must NEVER leak raw password'
            );
            return true;
          }
        );
      }
    });

    it('lib/prisma.ts enforces assertProductionDatabaseConfig in production', () => {
      const prismaTs = readRepoFile('lib/prisma.ts');
      assert.match(prismaTs, /import ['"]server-only['"];?/);
      assert.match(prismaTs, /assertProductionDatabaseConfig/);
      assert.match(prismaTs, /NODE_ENV === ['"]production['"]/);
    });
  });

  describe('Section 6: Encrypted Admin-Only Backup Runbook', () => {
    it('documents role separation, encrypted backups, and ad-hoc pg_dump prohibition', () => {
      const runbook = readRepoFile(DATABASE_HARDENING_MANIFEST.backupRunbookFile);
      assert.match(runbook, /swift_app/);
      assert.match(runbook, /swift_migrator/);
      assert.match(runbook, /swift_backup/);
      assert.match(runbook, /No Ad-Hoc Local `pg_dump`/i);
      assert.match(runbook, /PGSSLMODE=verify-full/);
      assert.match(runbook, /age|KMS/i);
    });
  });
});
