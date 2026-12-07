import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  const fullPath = path.join(REPO_ROOT, relPath);
  assert.equal(existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  return readFileSync(fullPath, 'utf8');
}

describe('SIAA-146 ([SEC-10]): CI Security Pipeline, Gitleaks & Maven OWASP Integrity', () => {
  it('enforces all mandatory fail-closed jobs in .github/workflows/security-regression.yml', () => {
    const workflow = readRepoFile('.github/workflows/security-regression.yml');

    // Triggers on PRs and pushes to main
    assert.match(workflow, /pull_request:/);
    assert.match(workflow, /push:/);
    assert.match(workflow, /-\s*main/);

    // Must never weaken security gates with continue-on-error: true
    assert.doesNotMatch(workflow, /continue-on-error:\s*true/i);

    // Mandatory scanners and regression suites
    assert.match(workflow, /gitleaks\/gitleaks-action@v2/);
    assert.match(workflow, /GITLEAKS_CONFIG:\s*\.gitleaks\.toml/);
    assert.match(workflow, /npm run test:security/);
    assert.match(workflow, /npm audit --audit-level=high/);
    assert.match(workflow, /aquasecurity\/trivy-action/);
    assert.match(workflow, /severity:\s*CRITICAL,HIGH/);
    assert.match(workflow, /exit-code:\s*"1"/);
    assert.match(workflow, /owasp-dependency-check/);
    assert.match(workflow, /SecurityMatrix|\*Security\*/);
    assert.match(workflow, /scripts\/verify-security-headers\.mjs/);
  });

  it('configures custom SWIFT secret detectors in .gitleaks.toml extending defaults', () => {
    const gitleaks = readRepoFile('.gitleaks.toml');

    assert.match(gitleaks, /useDefault\s*=\s*true/);
    assert.match(gitleaks, /id\s*=\s*"swift-supabase-service-role-key"/);
    assert.match(gitleaks, /id\s*=\s*"swift-jwt-secret-assignment"/);
    assert.match(gitleaks, /id\s*=\s*"swift-gemini-api-key"/);
    assert.match(gitleaks, /id\s*=\s*"swift-scanner-token-secret"/);
    assert.match(gitleaks, /id\s*=\s*"swift-postgres-credentials-uri"/);
  });

  it('configures Maven OWASP Dependency-Check profile with failBuildOnCVSS=7 in swift-backend/pom.xml', () => {
    const pom = readRepoFile('swift-backend/pom.xml');

    assert.match(pom, /<id>owasp-dependency-check<\/id>/);
    assert.match(pom, /<artifactId>dependency-check-maven<\/artifactId>/);
    assert.match(pom, /<failBuildOnCVSS>7<\/failBuildOnCVSS>/);
  });
});
