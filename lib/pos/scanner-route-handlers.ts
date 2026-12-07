import 'server-only';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ResolvedSession } from '../auth/session-guards.ts';
import {
  buildApiErrorResponse,
  createSanitizedErrorResponse,
  requireApiSession,
  type StructuredErrorLogEntry,
} from '../security/api-guard.ts';
import {
  createScannerPairingToken,
  extractScannerToken,
  verifyScannerPairingToken,
} from '../security/scanner-token.ts';
import {
  createScannerSessionRequestSchema,
  scannerEventBodySchema,
  scannerSessionKeySchema,
} from '../../specs/142-harden-api-routes-server-actions-scanner/contracts/api-hardening.ts';
import {
  buildCompanionPairingUrl,
  DEFAULT_SESSION_TTL_MS,
  generateScannerSessionKey,
  getScannerChannelName,
} from './scanner-session.ts';
import { scannerHub } from './scanner-hub.ts';
import {
  DEFAULT_CHANNEL_IDLE_TTL_MS,
  DEFAULT_MAX_ACTIVE_CHANNELS,
  ScannerChannelRegistry,
} from './scanner-channel-registry.ts';

export interface BroadcastChannelLike {
  send: (message: {
    type: 'broadcast';
    event: string;
    payload: Record<string, unknown>;
  }) => Promise<unknown>;
  unsubscribe?: () => unknown;
}

export interface ScannerHubLike {
  emit: (sessionKey: string, event: string, payload: unknown) => void;
  subscribe: (
    sessionKey: string,
    cb: (event: string, payload: unknown) => void
  ) => () => void;
}

export interface ScannerSessionPostDeps {
  resolveSession?: () => Promise<ResolvedSession>;
  now?: () => number;
  env?: Record<string, string | undefined>;
  logError?: (entry: StructuredErrorLogEntry) => void;
}

export interface ScannerEventPostDeps {
  hub?: ScannerHubLike;
  channelRegistry?: ScannerChannelRegistry<BroadcastChannelLike>;
  createChannel?: (channelName: string) => Promise<BroadcastChannelLike>;
  now?: () => number;
  env?: Record<string, string | undefined>;
  logError?: (entry: StructuredErrorLogEntry) => void;
}

export interface ScannerStreamGetDeps {
  hub?: ScannerHubLike;
  now?: () => number;
  env?: Record<string, string | undefined>;
  keepAliveIntervalMs?: number;
}

const NO_STORE_JSON_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Content-Type': 'application/json',
};

const defaultChannelRegistry = new ScannerChannelRegistry<BroadcastChannelLike>({
  maxChannels: DEFAULT_MAX_ACTIVE_CHANNELS,
  idleTtlMs: DEFAULT_CHANNEL_IDLE_TTL_MS,
  onEvict: (channel) => {
    try {
      void channel.unsubscribe?.();
    } catch {
      // Non-blocking cleanup
    }
  },
});

async function defaultCreateSupabaseChannel(
  channelName: string
): Promise<BroadcastChannelLike> {
  const { createAdminClient } = await import('../supabase/server.ts');
  const supabase = createAdminClient();
  const channel: RealtimeChannel = supabase.channel(channelName, {
    config: { broadcast: { ack: true } },
  });

  await new Promise<void>((resolve) => {
    channel.subscribe((status) => {
      if (
        status === 'SUBSCRIBED' ||
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT'
      ) {
        resolve();
      }
    });
  });

  return channel as unknown as BroadcastChannelLike;
}

/**
 * POST /api/pos/scanner/session
 * Requires an authenticated active Admin/Staff session to mint a signed
 * short-lived HMAC pairing token bound to a new scanner sessionKey.
 */
export async function handleScannerSessionPost(
  request: Request,
  deps: ScannerSessionPostDeps = {}
): Promise<Response> {
  const auth = await requireApiSession({
    allowedRoles: ['admin', 'staff'],
    resolveSession: deps.resolveSession,
  });

  if (!auth.authorized) {
    return buildApiErrorResponse(auth.status, auth.code, auth.error);
  }

  try {
    let rawBody: unknown = {};
    const contentLength = request.headers.get('content-length');
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json') && contentLength !== '0') {
      try {
        rawBody = await request.json();
      } catch {
        return buildApiErrorResponse(
          400,
          'INVALID_JSON',
          'Request body must be valid JSON.'
        );
      }
    }

    const parsed = createScannerSessionRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return buildApiErrorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid scanner session parameters.'
      );
    }

    const now = deps.now ? deps.now() : Date.now();
    const terminalId = parsed.data.terminalId;
    const sessionKey = generateScannerSessionKey(terminalId);
    const { token, payload } = createScannerPairingToken({
      sessionKey,
      terminalId,
      ttlMs: DEFAULT_SESSION_TTL_MS,
      now,
      env: deps.env,
    });
    const pairingUrl = buildCompanionPairingUrl(
      sessionKey,
      parsed.data.origin,
      token
    );

    return new Response(
      JSON.stringify({
        sessionKey,
        terminalId,
        createdAt: payload.iat,
        expiresAt: payload.exp,
        pairingToken: token,
        pairingUrl,
      }),
      {
        status: 200,
        headers: NO_STORE_JSON_HEADERS,
      }
    );
  } catch (err) {
    return createSanitizedErrorResponse(err, {
      route: 'POST /api/pos/scanner/session',
      code: 'SCANNER_SESSION_CREATE_FAILED',
      userMessage: 'Failed to create scanner pairing session.',
      log: deps.logError,
    });
  }
}

/**
 * POST /api/pos/scanner/event
 * Requires a valid HMAC-SHA256 pairing token bound to `sessionKey`.
 * Rejects unauthenticated/tampered/expired requests with 401 BEFORE
 * emitting to scannerHub or allocating a Realtime channel.
 */
export async function handleScannerEventPost(
  request: Request,
  deps: ScannerEventPostDeps = {}
): Promise<Response> {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return buildApiErrorResponse(
        400,
        'INVALID_JSON',
        'Request body must be valid JSON.'
      );
    }

    const parsed = scannerEventBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return buildApiErrorResponse(
        400,
        'VALIDATION_ERROR',
        'Invalid scanner event payload.'
      );
    }

    const { sessionKey, event, payload, token: bodyToken } = parsed.data;
    const token = extractScannerToken(request, bodyToken);
    const verification = verifyScannerPairingToken(token, sessionKey, {
      now: deps.now ? deps.now() : Date.now(),
      env: deps.env,
    });

    if (!verification.valid) {
      return buildApiErrorResponse(
        401,
        'UNAUTHORIZED',
        'Valid scanner pairing token is required.'
      );
    }

    const hub = deps.hub ?? scannerHub;
    const registry = deps.channelRegistry ?? defaultChannelRegistry;
    const createChannel = deps.createChannel ?? defaultCreateSupabaseChannel;

    // 1. Dispatch to in-process SSE hub for desktop POS subscribers
    hub.emit(sessionKey, event, payload ?? {});

    // 2. Broadcast over bounded Supabase Realtime channel registry
    const channelName = getScannerChannelName(sessionKey);
    let channel = registry.get(channelName);

    if (!channel) {
      channel = await createChannel(channelName);
      registry.set(channelName, channel);
    }

    await channel.send({
      type: 'broadcast',
      event,
      payload: payload ?? {},
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: NO_STORE_JSON_HEADERS,
    });
  } catch (err) {
    return createSanitizedErrorResponse(err, {
      route: 'POST /api/pos/scanner/event',
      code: 'SCANNER_EVENT_DISPATCH_FAILED',
      userMessage: 'Failed to dispatch scanner event.',
      log: deps.logError,
    });
  }
}

/**
 * GET /api/pos/scanner/stream
 * Requires a valid HMAC-SHA256 pairing token bound to `sessionKey`.
 * Rejects unauthenticated/tampered/expired requests with 401 BEFORE
 * subscribing to scannerHub or opening an SSE stream.
 */
export async function handleScannerStreamGet(
  request: Request,
  deps: ScannerStreamGetDeps = {}
): Promise<Response> {
  const url = new URL(request.url);
  const rawSessionKey = url.searchParams.get('sessionKey');

  const keyParsed = scannerSessionKeySchema.safeParse(rawSessionKey);
  if (!keyParsed.success) {
    return buildApiErrorResponse(
      400,
      'VALIDATION_ERROR',
      'Missing or invalid sessionKey.'
    );
  }

  const sessionKey = keyParsed.data;
  const token = extractScannerToken(request);
  const verification = verifyScannerPairingToken(token, sessionKey, {
    now: deps.now ? deps.now() : Date.now(),
    env: deps.env,
  });

  if (!verification.valid) {
    return buildApiErrorResponse(
      401,
      'UNAUTHORIZED',
      'Valid scanner pairing token is required.'
    );
  }

  const hub = deps.hub ?? scannerHub;
  const keepAliveIntervalMs = deps.keepAliveIntervalMs ?? 20000;

  const responseStream = new TransformStream();
  const writer = responseStream.writable.getWriter();
  const encoder = new TextEncoder();
  let isClosed = false;

  const safeWrite = (chunk: string) => {
    if (isClosed) return;
    writer.write(encoder.encode(chunk)).catch(() => {
      // Ignore write error on dropped connection
    });
  };

  safeWrite(`event: READY\ndata: {"status":"READY"}\n\n`);

  const keepAliveTimer = setInterval(() => {
    safeWrite(`: keep-alive\n\n`);
  }, keepAliveIntervalMs);

  const unsubscribe = hub.subscribe(sessionKey, (event, payload) => {
    const data = JSON.stringify(payload || {});
    safeWrite(`event: ${event}\ndata: ${data}\n\n`);
  });

  request.signal.addEventListener('abort', () => {
    isClosed = true;
    clearInterval(keepAliveTimer);
    unsubscribe();
    try {
      void writer.close();
    } catch {
      // Ignore close error
    }
  });

  return new Response(responseStream.readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
