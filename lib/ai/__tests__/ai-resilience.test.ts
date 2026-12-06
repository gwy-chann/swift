import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAiChatAccess } from "../auth-guard.ts";
import {
  AI_USER_FACING_ERRORS,
  handleAiChatPost,
  type AiStructuredErrorLog,
} from "../chat-service.ts";
import {
  capToolPayload,
  truncateConversationHistory,
} from "../context-bounds.ts";
import {
  AiConfigurationError,
  AiTimeoutError,
  AiUpstreamBusyError,
  classifyGeminiError,
  withRequestTimeout,
} from "../gemini-client.ts";
import { createSlidingWindowRateLimiter } from "../rate-limiter.ts";
import {
  AI_CHAT_LIMITS,
  type AiChatErrorResponse,
  type AiChatMessage,
} from "../types.ts";
import { validateAiChatRequest } from "../validation.ts";

function buildPostRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function buildActiveAdminAuth(userId = "admin-resilience-1") {
  return async () =>
    evaluateAiChatAccess(userId, { role: "admin", status: "Active" });
}

describe("SIAA-135 Scenario 1: Input Length & Empty Message Validation", () => {
  it("rejects empty or whitespace-only user message with HTTP 400 without calling Gemini", async () => {
    let geminiCalled = false;
    const rateLimiter = createSlidingWindowRateLimiter();

    for (const content of ["", "   \n\t  "]) {
      const response = await handleAiChatPost(
        buildPostRequest({ messages: [{ role: "user", content }] }),
        {
          resolveAuth: buildActiveAdminAuth(),
          rateLimiter,
          generateReply: async () => {
            geminiCalled = true;
            return "should not run";
          },
        }
      );

      assert.equal(response.status, 400);
      const body = (await response.json()) as AiChatErrorResponse;
      assert.equal(body.code, "INVALID_REQUEST");
      assert.ok(body.error.length > 0);
    }

    assert.equal(geminiCalled, false);
  });

  it("rejects a 1,200-character user message with HTTP 400 without calling Gemini", async () => {
    let geminiCalled = false;
    const oversized = "a".repeat(1200);

    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: oversized }] }),
      {
        resolveAuth: buildActiveAdminAuth(),
        rateLimiter: createSlidingWindowRateLimiter(),
        generateReply: async () => {
          geminiCalled = true;
          return "should not run";
        },
      }
    );

    assert.equal(response.status, 400);
    const body = (await response.json()) as AiChatErrorResponse;
    assert.equal(body.code, "INVALID_REQUEST");
    assert.match(body.error, /1,000/);
    assert.equal(geminiCalled, false);
  });

  it("accepts a 1,000-character user message and longer historical assistant replies", () => {
    const validResult = validateAiChatRequest({
      messages: [
        { role: "user", content: "List all low-stock brake pads" },
        { role: "assistant", content: "x".repeat(2200) },
        { role: "user", content: "b".repeat(AI_CHAT_LIMITS.MAX_USER_MESSAGE_LENGTH) },
      ],
    });
    assert.equal(validResult.valid, true);
  });
});

describe("SIAA-135 Scenario 2: Per-User Sliding-Window Rate Limiter", () => {
  it("allows 15 requests within 60 seconds and rejects the 16th with HTTP 429 and Retry-After", async () => {
    let currentTime = 1_700_000_000_000;
    const rateLimiter = createSlidingWindowRateLimiter({
      maxPerMinute: 15,
      maxPerDay: 150,
      now: () => currentTime,
    });
    const logs: AiStructuredErrorLog[] = [];
    let geminiCalls = 0;

    for (let i = 0; i < 15; i += 1) {
      currentTime += 1000; // 1 second apart
      const res = await handleAiChatPost(
        buildPostRequest({ messages: [{ role: "user", content: `Ping ${i}` }] }),
        {
          resolveAuth: buildActiveAdminAuth("user-burst-1"),
          rateLimiter,
          logError: (entry) => logs.push(entry),
          now: () => currentTime,
          generateReply: async () => {
            geminiCalls += 1;
            return `Pong ${i}`;
          },
        }
      );
      assert.equal(res.status, 200);
    }

    // 16th request within 60 seconds -> HTTP 429 without hitting Gemini
    currentTime += 1000;
    const blocked = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Ping 16" }] }),
      {
        resolveAuth: buildActiveAdminAuth("user-burst-1"),
        rateLimiter,
        logError: (entry) => logs.push(entry),
        now: () => currentTime,
        generateReply: async () => {
          geminiCalls += 1;
          return "Should not invoke Gemini";
        },
      }
    );

    assert.equal(blocked.status, 429);
    assert.equal(geminiCalls, 15);

    const retryAfterHeader = blocked.headers.get("Retry-After");
    assert.ok(retryAfterHeader !== null);
    const retryAfterNum = Number(retryAfterHeader);
    assert.ok(Number.isInteger(retryAfterNum) && retryAfterNum >= 1);

    const body = (await blocked.json()) as AiChatErrorResponse;
    assert.equal(body.code, "RATE_LIMITED");
    assert.equal(body.retryable, true);
    assert.equal(body.retryAfterSeconds, retryAfterNum);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].event, "ai_chat_rate_limited");

    // Different user is completely unaffected (per-user isolation)
    const otherUserRes = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Hello from cashier" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("cashier-isolated-2", {
            role: "cashier",
            status: "Active",
          }),
        rateLimiter,
        now: () => currentTime,
        generateReply: async () => "Allowed for other user",
      }
    );
    assert.equal(otherUserRes.status, 200);

    // After sliding window advances past the oldest request, user-burst-1 is allowed again
    currentTime += 61_000;
    const recovered = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Ping after cooldown" }] }),
      {
        resolveAuth: buildActiveAdminAuth("user-burst-1"),
        rateLimiter,
        now: () => currentTime,
        generateReply: async () => "Recovered",
      }
    );
    assert.equal(recovered.status, 200);
  });

  it("enforces the rolling 150 requests/day per-user cap", () => {
    let currentTime = 1_700_000_000_000;
    const limiter = createSlidingWindowRateLimiter({
      maxPerMinute: 15,
      maxPerDay: 150,
      now: () => currentTime,
    });

    for (let i = 0; i < 150; i += 1) {
      // Space requests 2 minutes apart so per-minute limit is never hit
      currentTime += 120_000;
      const decision = limiter.consume("daily-user");
      assert.equal(decision.allowed, true);
    }

    currentTime += 120_000;
    const blocked = limiter.consume("daily-user");
    assert.equal(blocked.allowed, false);
    if (!blocked.allowed) {
      assert.equal(blocked.window, "day");
      assert.ok(blocked.retryAfterSeconds >= 1);
    }
  });
});

describe("SIAA-135 Scenario 3: Upstream 429, 500, Timeout & Missing Key Recovery", () => {
  it("returns exact friendly busy message with retryable=true on upstream Gemini 429 (RESOURCE_EXHAUSTED)", async () => {
    const logs: AiStructuredErrorLog[] = [];
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Check sales today" }] }),
      {
        resolveAuth: buildActiveAdminAuth(),
        rateLimiter: createSlidingWindowRateLimiter(),
        logError: (entry) => logs.push(entry),
        generateReply: async () => {
          const err = Object.assign(
            new Error("429 RESOURCE_EXHAUSTED: API key AIzaSySecretKey123 quota exceeded"),
            { status: 429 }
          );
          throw err;
        },
      }
    );

    assert.equal(response.status, 503);
    const body = (await response.json()) as AiChatErrorResponse;
    assert.equal(body.code, "AI_UPSTREAM_BUSY");
    assert.equal(body.error, AI_USER_FACING_ERRORS.BUSY);
    assert.equal(body.retryable, true);
    assert.doesNotMatch(JSON.stringify(body), /AIzaSy|RESOURCE_EXHAUSTED|stack/i);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].code, "AI_UPSTREAM_BUSY");
  });

  it("returns exact friendly busy message with retryable=true on upstream timeout", async () => {
    const logs: AiStructuredErrorLog[] = [];
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Check inventory" }] }),
      {
        resolveAuth: buildActiveAdminAuth(),
        rateLimiter: createSlidingWindowRateLimiter(),
        logError: (entry) => logs.push(entry),
        generateReply: async () => {
          throw new AiTimeoutError("Gemini request timed out after 20000ms.");
        },
      }
    );

    assert.equal(response.status, 504);
    const body = (await response.json()) as AiChatErrorResponse;
    assert.equal(body.code, "AI_TIMEOUT");
    assert.equal(body.error, AI_USER_FACING_ERRORS.BUSY);
    assert.equal(body.retryable, true);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].code, "AI_TIMEOUT");
  });

  it("returns sanitized HTTP 502 with retryable=true on upstream 500 without leaking stack traces", async () => {
    const logs: AiStructuredErrorLog[] = [];
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Check workshop bays" }] }),
      {
        resolveAuth: buildActiveAdminAuth(),
        rateLimiter: createSlidingWindowRateLimiter(),
        logError: (entry) => logs.push(entry),
        generateReply: async () => {
          throw new Error("Internal 500 at /srv/secret/stack.ts:42 with GEMINI_API_KEY=xyz");
        },
      }
    );

    assert.equal(response.status, 502);
    const body = (await response.json()) as AiChatErrorResponse;
    assert.equal(body.code, "AI_UPSTREAM_ERROR");
    assert.equal(body.error, AI_USER_FACING_ERRORS.UNAVAILABLE);
    assert.equal(body.retryable, true);
    assert.doesNotMatch(JSON.stringify(body), /GEMINI_API_KEY|stack\.ts|xyz/i);
    assert.equal(logs.length, 1);
  });

  it("returns sanitized HTTP 503 without leaking GEMINI_API_KEY when server key is missing", async () => {
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Hello" }] }),
      {
        resolveAuth: buildActiveAdminAuth(),
        rateLimiter: createSlidingWindowRateLimiter(),
        logError: () => {},
        generateReply: async () => {
          throw new AiConfigurationError("Missing GEMINI_API_KEY");
        },
      }
    );

    assert.equal(response.status, 503);
    const body = (await response.json()) as AiChatErrorResponse;
    assert.equal(body.code, "AI_NOT_CONFIGURED");
    assert.equal(body.retryable, false);
    assert.doesNotMatch(body.error, /GEMINI_API_KEY/i);
  });

  it("aborts slow upstream promises via withRequestTimeout and classifies errors accurately", async () => {
    await assert.rejects(
      () =>
        withRequestTimeout(
          () => new Promise<string>(() => {}),
          25
        ),
      (err: unknown) => err instanceof AiTimeoutError
    );

    const busy = classifyGeminiError({ status: 429, message: "RESOURCE_EXHAUSTED" });
    assert.ok(busy instanceof AiUpstreamBusyError);

    const timedOut = classifyGeminiError({ name: "AbortError" });
    assert.ok(timedOut instanceof AiTimeoutError);
  });
});

describe("SIAA-135 Scenario 4: Conversation History Truncation & Tool Payload Bounds", () => {
  it("sends only the most recent 8 messages to Gemini when session has 15 messages", async () => {
    const messages: AiChatMessage[] = [];
    for (let i = 1; i <= 7; i += 1) {
      messages.push({ role: "user", content: `Question ${i}` });
      messages.push({ role: "assistant", content: `Answer ${i}` });
    }
    // Message 15 (latest user question)
    messages.push({ role: "user", content: "Question 8 (latest)" });
    assert.equal(messages.length, 15);

    let capturedMessages: AiChatMessage[] = [];

    const response = await handleAiChatPost(buildPostRequest({ messages }), {
      resolveAuth: buildActiveAdminAuth(),
      rateLimiter: createSlidingWindowRateLimiter(),
      generateReply: async ({ messages: forwarded }) => {
        capturedMessages = forwarded;
        return "Bounded reply";
      },
    });

    assert.equal(response.status, 200);
    assert.equal(capturedMessages.length, 8);
    assert.equal(capturedMessages[0].content, "Answer 4");
    assert.equal(capturedMessages[7].content, "Question 8 (latest)");
  });

  it("preserves short histories and caps oversized DB tool payloads safely", () => {
    const shortHistory: AiChatMessage[] = [
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
      { role: "user", content: "Brake pads?" },
    ];
    assert.equal(truncateConversationHistory(shortHistory).length, 3);

    const largeRows = Array.from({ length: 200 }, (_, idx) => ({
      sku: `SKU-${idx.toString().padStart(4, "0")}`,
      name: `Yamaha NMAX Brake Pad Assembly Variant ${idx}`,
      price: 450 + idx,
    }));

    const capped = capToolPayload(largeRows, 1024);
    assert.equal(capped.truncated, true);
    assert.ok(capped.byteLength <= 1024);
    const parsed = JSON.parse(capped.serialized) as {
      truncated: boolean;
      totalCount: number;
      returnedCount: number;
      items: unknown[];
    };
    assert.equal(parsed.truncated, true);
    assert.equal(parsed.totalCount, 200);
    assert.equal(parsed.items.length, parsed.returnedCount);
    assert.ok(parsed.returnedCount < 200);
  });
});
