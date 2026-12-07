import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  resolveAllowedDevOrigins,
  resolveServerActionAllowedOrigins,
} from '../origin-config.ts';
import {
  createScannerPairingToken,
  ScannerTokenConfigError,
  verifyScannerPairingToken,
} from '../scanner-token.ts';
import { ScannerChannelRegistry } from '../../pos/scanner-channel-registry.ts';
import {
  handleScannerEventPost,
  handleScannerSessionPost,
  handleScannerStreamGet,
  type BroadcastChannelLike,
  type ScannerHubLike,
} from '../../pos/scanner-route-handlers.ts';
import { handleWorkOrderStatusPatch } from '../../workshop/work-order-status-route.ts';
import {
  sanitizeActionError,
  setActionSessionResolverForTesting,
  type StructuredErrorLogEntry,
} from '../api-guard.ts';
import {
  getFitmentMatrixAction,
  getMotorcycleModelsAction,
} from '../../actions/motomatcher-actions.ts';
import { getCategoryPnlBreakdownAction } from '../../admin/pnl-actions.ts';
import { updatePricingRulesAction } from '../../admin/pricing-actions.ts';
import type { ResolvedSession } from '../../auth/session-guards.ts';

const TEST_ENV = {
  NODE_ENV: 'test',
  SCANNER_TOKEN_SECRET: 'test-hmac-scanner-secret-key-at-least-32-chars',
};

const ADMIN_SESSION: ResolvedSession = {
  isAuthenticated: true,
  role: 'admin',
  staffRole: 'admin',
  userId: 'admin-1',
  userName: 'Carlos Rodriguez',
  source: 'supabase',
};

const CASHIER_SESSION: ResolvedSession = {
  isAuthenticated: true,
  role: 'staff',
  staffRole: 'cashier',
  userId: 'cashier-1',
  userName: 'Maria Santos',
  source: 'supabase',
};

const MECHANIC_SESSION: ResolvedSession = {
  isAuthenticated: true,
  role: 'staff',
  staffRole: 'mechanic',
  userId: 'mech-1',
  userName: 'Juan Dela Cruz',
  source: 'supabase',
};

const UNAUTH_SESSION: ResolvedSession = {
  isAuthenticated: false,
  role: null,
  source: 'none',
};

afterEach(() => {
  setActionSessionResolverForTesting(null);
});

describe('SIAA-142 Scenario 1: POS Scanner Pairing Token & Endpoint Authorization', () => {
  it('mints and verifies valid HMAC-SHA256 pairing tokens bound to sessionKey', () => {
    const now = 1_700_000_000_000;
    const sessionKey = 'pos-T1-a1b2c3d4-m9abc';
    const { token, payload } = createScannerPairingToken({
      sessionKey,
      terminalId: 'T1',
      ttlMs: 60_000,
      now,
      env: TEST_ENV,
    });

    assert.equal(payload.sk, sessionKey);
    assert.equal(payload.exp, now + 60_000);

    const validResult = verifyScannerPairingToken(token, sessionKey, {
      now: now + 30_000,
      env: TEST_ENV,
    });
    assert.equal(validResult.valid, true);
    assert.equal(validResult.payload?.sk, sessionKey);

    // Tampered signature must fail
    const tampered = `${token.slice(0, -4)}XXXX`;
    const tamperedResult = verifyScannerPairingToken(tampered, sessionKey, {
      now: now + 30_000,
      env: TEST_ENV,
    });
    assert.equal(tamperedResult.valid, false);
    assert.equal(tamperedResult.reason, 'INVALID_SIGNATURE');

    // Wrong sessionKey must fail
    const mismatchResult = verifyScannerPairingToken(
      token,
      'pos-T2-ffffffff-m9abc',
      { now: now + 30_000, env: TEST_ENV }
    );
    assert.equal(mismatchResult.valid, false);
    assert.equal(mismatchResult.reason, 'SESSION_MISMATCH');

    // Expired token must fail
    const expiredResult = verifyScannerPairingToken(token, sessionKey, {
      now: now + 60_001,
      env: TEST_ENV,
    });
    assert.equal(expiredResult.valid, false);
    assert.equal(expiredResult.reason, 'EXPIRED_TOKEN');
  });

  it('fails closed in production when no scanner signing secret is configured', () => {
    assert.throws(
      () =>
        createScannerPairingToken({
          sessionKey: 'pos-T1-a1b2c3d4-m9abc',
          env: { NODE_ENV: 'production' },
        }),
      ScannerTokenConfigError
    );
  });

  it('rejects unauthenticated POST /api/pos/scanner/event with 401 without emitting or allocating channels', async () => {
    let emitCount = 0;
    let channelCreateCount = 0;

    const hub: ScannerHubLike = {
      emit: () => {
        emitCount += 1;
      },
      subscribe: () => () => {},
    };

    const registry = new ScannerChannelRegistry<BroadcastChannelLike>();
    const request = new Request('http://localhost:3000/api/pos/scanner/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionKey: 'pos-T1-deadbeef-m1abc',
        event: 'BARCODE_SCANNED',
        payload: { code: 'SKU-FAKE-001' },
      }),
    });

    const response = await handleScannerEventPost(request, {
      hub,
      channelRegistry: registry,
      createChannel: async () => {
        channelCreateCount += 1;
        return { send: async () => ({}) };
      },
      env: TEST_ENV,
    });

    assert.equal(response.status, 401);
    const body = (await response.json()) as { success: boolean; code: string };
    assert.equal(body.success, false);
    assert.equal(body.code, 'UNAUTHORIZED');
    assert.equal(emitCount, 0);
    assert.equal(channelCreateCount, 0);
    assert.equal(registry.size, 0);
  });

  it('rejects unauthenticated GET /api/pos/scanner/stream with 401 without subscribing to hub', async () => {
    let subscribeCount = 0;
    const hub: ScannerHubLike = {
      emit: () => {},
      subscribe: () => {
        subscribeCount += 1;
        return () => {};
      },
    };

    const request = new Request(
      'http://localhost:3000/api/pos/scanner/stream?sessionKey=pos-T1-deadbeef-m1abc',
      { method: 'GET' }
    );

    const response = await handleScannerStreamGet(request, {
      hub,
      env: TEST_ENV,
    });

    assert.equal(response.status, 401);
    const body = (await response.json()) as { success: boolean; code: string };
    assert.equal(body.success, false);
    assert.equal(body.code, 'UNAUTHORIZED');
    assert.equal(subscribeCount, 0);
  });

  it('mints signed pairing session only for authenticated users and allows valid event/stream requests', async () => {
    // 1. Unauthenticated mint rejected with 401
    const unauthMintRes = await handleScannerSessionPost(
      new Request('http://localhost:3000/api/pos/scanner/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ terminalId: 'T1' }),
      }),
      {
        resolveSession: async () => UNAUTH_SESSION,
        env: TEST_ENV,
      }
    );
    assert.equal(unauthMintRes.status, 401);

    // 2. Authenticated cashier mint succeeds
    const now = 1_700_000_000_000;
    const mintRes = await handleScannerSessionPost(
      new Request('http://localhost:3000/api/pos/scanner/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ terminalId: 'T1', origin: 'https://pos.swift.ph' }),
      }),
      {
        resolveSession: async () => CASHIER_SESSION,
        now: () => now,
        env: TEST_ENV,
      }
    );
    assert.equal(mintRes.status, 200);
    const session = (await mintRes.json()) as {
      sessionKey: string;
      pairingToken: string;
      pairingUrl: string;
    };
    assert.ok(session.sessionKey.startsWith('pos-T1-'));
    assert.ok(session.pairingToken.includes('.'));
    assert.ok(session.pairingUrl.includes('token='));

    // 3. Valid token allows POST /api/pos/scanner/event
    const emitted: Array<{ sessionKey: string; event: string }> = [];
    const broadcasts: Array<{ event: string }> = [];
    const hub: ScannerHubLike = {
      emit: (sk, ev) => emitted.push({ sessionKey: sk, event: ev }),
      subscribe: () => () => {},
    };
    const registry = new ScannerChannelRegistry<BroadcastChannelLike>({
      now: () => now,
    });

    const eventRes = await handleScannerEventPost(
      new Request('http://localhost:3000/api/pos/scanner/event', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-scanner-token': session.pairingToken,
        },
        body: JSON.stringify({
          sessionKey: session.sessionKey,
          event: 'BARCODE_SCANNED',
          payload: { code: 'SKU-123' },
        }),
      }),
      {
        hub,
        channelRegistry: registry,
        createChannel: async () => ({
          send: async (msg) => {
            broadcasts.push({ event: msg.event });
          },
        }),
        now: () => now + 1000,
        env: TEST_ENV,
      }
    );
    assert.equal(eventRes.status, 200);
    assert.equal(emitted.length, 1);
    assert.equal(broadcasts.length, 1);
    assert.equal(registry.size, 1);

    // 4. Valid token allows GET /api/pos/scanner/stream
    const controller = new AbortController();
    const streamRes = await handleScannerStreamGet(
      new Request(
        `http://localhost:3000/api/pos/scanner/stream?sessionKey=${encodeURIComponent(
          session.sessionKey
        )}&token=${encodeURIComponent(session.pairingToken)}`,
        { method: 'GET', signal: controller.signal }
      ),
      {
        hub,
        now: () => now + 1000,
        env: TEST_ENV,
        keepAliveIntervalMs: 60_000,
      }
    );
    assert.equal(streamRes.status, 200);
    assert.ok(
      streamRes.headers.get('content-type')?.includes('text/event-stream')
    );
    controller.abort();
  });

  it('sanitizes unexpected errors in POST /api/pos/scanner/event without leaking raw err.message', async () => {
    const now = 1_700_000_000_000;
    const sessionKey = 'pos-T1-cafebabe-m2abc';
    const { token } = createScannerPairingToken({
      sessionKey,
      now,
      env: TEST_ENV,
    });
    const logs: StructuredErrorLogEntry[] = [];

    const res = await handleScannerEventPost(
      new Request('http://localhost:3000/api/pos/scanner/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionKey,
          token,
          event: 'HEARTBEAT',
          payload: {},
        }),
      }),
      {
        hub: { emit: () => {}, subscribe: () => () => {} },
        channelRegistry: new ScannerChannelRegistry<BroadcastChannelLike>(),
        createChannel: async () => {
          throw new Error('SECRET_INTERNAL_SUPABASE_SOCKET_FAILURE_XYZ');
        },
        now: () => now + 500,
        env: TEST_ENV,
        logError: (entry) => logs.push(entry),
      }
    );

    assert.equal(res.status, 500);
    const body = (await res.json()) as {
      success: boolean;
      code: string;
      error: string;
    };
    assert.equal(body.success, false);
    assert.equal(body.code, 'SCANNER_EVENT_DISPATCH_FAILED');
    assert.ok(!body.error.includes('SECRET_INTERNAL_SUPABASE_SOCKET_FAILURE_XYZ'));
    assert.equal(logs.length, 1);
    assert.ok(logs[0].reason.includes('SECRET_INTERNAL_SUPABASE_SOCKET_FAILURE_XYZ'));
  });
});

describe('SIAA-142: Bounded ScannerChannelRegistry TTL & Cap Eviction', () => {
  it('evicts expired idle channels and caps activeChannels with LRU eviction', () => {
    let currentTime = 1_000_000;
    const evicted: string[] = [];

    const registry = new ScannerChannelRegistry<{ id: string }>({
      maxChannels: 2,
      idleTtlMs: 10_000,
      now: () => currentTime,
      onEvict: (_ch, name) => evicted.push(name),
    });

    registry.set('ch-1', { id: '1' });
    currentTime += 1000;
    registry.set('ch-2', { id: '2' });
    assert.equal(registry.size, 2);

    // Touch ch-1 so ch-2 becomes LRU
    currentTime += 1000;
    assert.deepEqual(registry.get('ch-1'), { id: '1' });

    // Adding ch-3 must evict ch-2 (LRU) and cap size at 2
    currentTime += 1000;
    registry.set('ch-3', { id: '3' });
    assert.equal(registry.size, 2);
    assert.deepEqual(evicted, ['ch-2']);
    assert.equal(registry.has('ch-2'), false);
    assert.equal(registry.has('ch-1'), true);
    assert.equal(registry.has('ch-3'), true);

    // Advance past idleTtlMs -> all remaining channels expire and evict
    currentTime += 15_000;
    const expiredCount = registry.evictExpired();
    assert.equal(expiredCount, 2);
    assert.equal(registry.size, 0);
    assert.deepEqual(evicted, ['ch-2', 'ch-1', 'ch-3']);
  });
});

describe('SIAA-142 Scenario 2: next.config.ts Wildcard Tunnel Origin Hardening', () => {
  it('disables wildcard tunnel origins outside local development', () => {
    const prodDefault = resolveServerActionAllowedOrigins({
      NODE_ENV: 'production',
    });
    assert.deepEqual(prodDefault, []);
    assert.deepEqual(resolveAllowedDevOrigins({ NODE_ENV: 'production' }), []);

    const prodWithEnv = resolveServerActionAllowedOrigins({
      NODE_ENV: 'production',
      SWIFT_SERVER_ACTION_ALLOWED_ORIGINS:
        'https://pos.swift.ph, *.ngrok-free.dev, *.ngrok-free.app, *.trycloudflare.com, *, admin.swift.ph',
    });
    assert.deepEqual(prodWithEnv, ['pos.swift.ph', 'admin.swift.ph']);
  });

  it('allows local and tunnel origins only in NODE_ENV=development', () => {
    const devOrigins = resolveServerActionAllowedOrigins({
      NODE_ENV: 'development',
    });
    assert.ok(devOrigins.includes('localhost:3000'));
    assert.ok(devOrigins.includes('*.ngrok-free.dev'));
    assert.ok(devOrigins.includes('*.trycloudflare.com'));
  });

  it('does not hardcode wildcard tunnel origins in next.config.ts', () => {
    const nextConfigSource = readFileSync(
      join(process.cwd(), 'next.config.ts'),
      'utf8'
    );
    assert.ok(!nextConfigSource.includes('*.ngrok-free.dev'));
    assert.ok(!nextConfigSource.includes('*.ngrok-free.app'));
    assert.ok(!nextConfigSource.includes('*.trycloudflare.com'));
    assert.ok(!nextConfigSource.includes('sprint-bagged-quickly.ngrok-free.dev'));
    assert.ok(nextConfigSource.includes('resolveServerActionAllowedOrigins'));
  });
});

describe('SIAA-142: Work Order Status API Route Auth, Validation & Sanitized Errors', () => {
  it('returns 401 for unauthenticated callers and 403 for non-admin/non-mechanic staff', async () => {
    const req = () =>
      new Request('http://localhost:3000/api/v1/analytics/work-orders/wo-1/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN PROGRESS' }),
      });

    const unauthRes = await handleWorkOrderStatusPatch(req(), 'wo-1', {
      resolveSession: async () => UNAUTH_SESSION,
    });
    assert.equal(unauthRes.status, 401);

    const cashierRes = await handleWorkOrderStatusPatch(req(), 'wo-1', {
      resolveSession: async () => CASHIER_SESSION,
    });
    assert.equal(cashierRes.status, 403);
  });

  it('allows admin and mechanic with valid Zod payload and sanitizes 500 errors', async () => {
    const okRes = await handleWorkOrderStatusPatch(
      new Request('http://localhost:3000/api/v1/analytics/work-orders/wo-1/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN PROGRESS', notes: 'Started repair' }),
      }),
      'wo-1',
      {
        resolveSession: async () => MECHANIC_SESSION,
        updateStatus: async () => ({
          success: true,
          data: { updatedAt: '2026-12-08T00:00:00.000Z' },
        }),
      }
    );
    assert.equal(okRes.status, 200);

    // Invalid status -> 400 without reflecting attacker string
    const badRes = await handleWorkOrderStatusPatch(
      new Request('http://localhost:3000/api/v1/analytics/work-orders/wo-1/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: '<script>alert(1)</script>' }),
      }),
      'wo-1',
      { resolveSession: async () => ADMIN_SESSION }
    );
    assert.equal(badRes.status, 400);
    const badBody = (await badRes.json()) as { error: string };
    assert.ok(!badBody.error.includes('<script>'));

    // Internal exception -> 500 without leaking raw err.message
    const logs: StructuredErrorLogEntry[] = [];
    const errRes = await handleWorkOrderStatusPatch(
      new Request('http://localhost:3000/api/v1/analytics/work-orders/wo-1/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      }),
      'wo-1',
      {
        resolveSession: async () => ADMIN_SESSION,
        updateStatus: async () => {
          throw new Error('PG_INTERNAL_CONN_REFUSED_10.0.0.5:5432');
        },
        logError: (entry) => logs.push(entry),
      }
    );
    assert.equal(errRes.status, 500);
    const errBody = (await errRes.json()) as {
      success: boolean;
      code: string;
      error: string;
    };
    assert.equal(errBody.success, false);
    assert.equal(errBody.code, 'WORK_ORDER_STATUS_UPDATE_FAILED');
    assert.ok(!errBody.error.includes('PG_INTERNAL_CONN_REFUSED'));
    assert.equal(logs.length, 1);
  });
});

describe('SIAA-142: Server Actions RBAC, Validation & Error Sanitization', () => {
  it('enforces session and role checks on hardened Server Actions', async () => {
    setActionSessionResolverForTesting(async () => UNAUTH_SESSION);
    await assert.rejects(() => getMotorcycleModelsAction(), /UNAUTHORIZED/);

    // Non-admin cashier blocked from admin-only actions
    setActionSessionResolverForTesting(async () => CASHIER_SESSION);
    const pnlRes = await getCategoryPnlBreakdownAction('daily');
    assert.equal(pnlRes.success, false);

    const pricingRes = await updatePricingRulesAction({ retailMarkup: 40 });
    assert.equal(pricingRes.success, false);
    assert.equal(pricingRes.code, 'UNAUTHORIZED');

    // Authenticated cashier with invalid Zod input for motomatcher
    await assert.rejects(() => getFitmentMatrixAction(''), /VALIDATION_ERROR/);
  });

  it('sanitizes Server Action errors without exposing raw exception text', () => {
    const logs: StructuredErrorLogEntry[] = [];
    const result = sanitizeActionError(
      new Error('relation "secret_table" does not exist'),
      {
        action: 'testAction',
        code: 'TEST_FAILED',
        userMessage: 'Unable to complete operation.',
        log: (entry) => logs.push(entry),
      }
    );

    assert.equal(result.code, 'TEST_FAILED');
    assert.equal(result.error, 'Unable to complete operation.');
    assert.ok(!result.error.includes('secret_table'));
    assert.equal(logs.length, 1);
    assert.ok(logs[0].reason.includes('secret_table'));
  });
});
