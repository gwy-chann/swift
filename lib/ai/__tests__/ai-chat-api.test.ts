import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateAiChatAccess,
  resolveAiAssistantVisibility,
  resolveAiChatAuthFromSession,
} from "../auth-guard.ts";
import { validateAiChatRequest } from "../validation.ts";
import { handleAiChatPost } from "../chat-service.ts";
import { AiConfigurationError } from "../gemini-client.ts";

function buildPostRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("SIAA-128: AI Chat Auth & RBAC Guard", () => {
  it("returns 401 when user is unauthenticated", () => {
    const result = evaluateAiChatAccess(null, null);
    assert.equal(result.allowed, false);
    if (!result.allowed) {
      assert.equal(result.status, 401);
      assert.equal(result.code, "UNAUTHENTICATED");
    }
  });

  it("returns 403 when profile is missing", () => {
    const result = evaluateAiChatAccess("user-1", null);
    assert.equal(result.allowed, false);
    if (!result.allowed) {
      assert.equal(result.status, 403);
      assert.equal(result.code, "FORBIDDEN_ROLE");
    }
  });

  it("returns 403 when account status is Inactive or Suspended", () => {
    for (const status of ["Inactive", "Suspended", ""]) {
      const result = evaluateAiChatAccess("user-2", { role: "admin", status });
      assert.equal(result.allowed, false);
      if (!result.allowed) {
        assert.equal(result.status, 403);
        assert.equal(result.code, "INACTIVE_ACCOUNT");
      }
    }
  });

  it("returns 403 for disallowed active roles (mechanic, inventory_clerk, staff)", () => {
    for (const role of ["mechanic", "inventory_clerk", "staff", "guest"]) {
      const result = evaluateAiChatAccess("user-3", { role, status: "Active" });
      assert.equal(result.allowed, false);
      if (!result.allowed) {
        assert.equal(result.status, 403);
        assert.equal(result.code, "FORBIDDEN_ROLE");
      }
    }
  });

  it("allows active admin with roleScope='admin'", () => {
    const result = evaluateAiChatAccess("admin-1", { role: "admin", status: "Active" });
    assert.equal(result.allowed, true);
    if (result.allowed) {
      assert.equal(result.roleScope, "admin");
      assert.equal(result.userId, "admin-1");
    }
  });

  it("allows active cashier with roleScope='cashier'", () => {
    const result = evaluateAiChatAccess("cashier-1", { role: "cashier", status: "Active" });
    assert.equal(result.allowed, true);
    if (result.allowed) {
      assert.equal(result.roleScope, "cashier");
      assert.equal(result.userId, "cashier-1");
    }
  });
});

describe("SIAA-128: AI Assistant Layout Visibility Guard", () => {
  it("hides FAB for unauthenticated or inactive sessions", () => {
    assert.equal(
      resolveAiAssistantVisibility({ isAuthenticated: false, role: "admin" }).visible,
      false
    );
    assert.equal(
      resolveAiAssistantVisibility({
        isAuthenticated: true,
        isInactive: true,
        role: "admin",
      }).visible,
      false
    );
  });

  it("hides FAB for non-admin/cashier staff roles", () => {
    for (const staffRole of ["mechanic", "inventory_clerk", "staff"]) {
      const res = resolveAiAssistantVisibility({
        isAuthenticated: true,
        role: "staff",
        staffRole,
      });
      assert.equal(res.visible, false);
      assert.equal(res.roleScope, null);
    }
  });

  it("shows FAB for active admin and cashier roles", () => {
    const adminRes = resolveAiAssistantVisibility({
      isAuthenticated: true,
      role: "admin",
    });
    assert.deepEqual(adminRes, { visible: true, roleScope: "admin" });

    const cashierRes = resolveAiAssistantVisibility({
      isAuthenticated: true,
      role: "staff",
      staffRole: "cashier",
    });
    assert.deepEqual(cashierRes, { visible: true, roleScope: "cashier" });
  });
});

describe("SIAA-128: AI Chat Payload Validation", () => {
  it("rejects empty, malformed, or assistant-ending payloads", () => {
    assert.equal(validateAiChatRequest(null).valid, false);
    assert.equal(validateAiChatRequest({ messages: [] }).valid, false);
    assert.equal(
      validateAiChatRequest({ messages: [{ role: "user", content: "   " }] }).valid,
      false
    );
    assert.equal(
      validateAiChatRequest({ messages: [{ role: "system", content: "hi" }] }).valid,
      false
    );
    assert.equal(
      validateAiChatRequest({
        messages: [{ role: "assistant", content: "hi" }],
      }).valid,
      false
    );
  });

  it("accepts valid multi-turn conversation ending in user message", () => {
    const result = validateAiChatRequest({
      messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi there!" },
        { role: "user", content: "  What brake pads are low stock?  " },
      ],
    });
    assert.equal(result.valid, true);
    if (result.valid) {
      assert.equal(result.data.messages.length, 3);
      assert.equal(result.data.messages[2].content, "What brake pads are low stock?");
    }
  });
});

describe("SIAA-128: POST /api/ai/chat Route Handler", () => {
  it("enforces HTTP 401 for unauthenticated requests", async () => {
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Hi" }] }),
      {
        resolveAuth: async () => evaluateAiChatAccess(null, null),
      }
    );
    assert.equal(response.status, 401);
    const json = (await response.json()) as { code: string };
    assert.equal(json.code, "UNAUTHENTICATED");
  });

  it("enforces HTTP 403 for inactive accounts and disallowed roles", async () => {
    const inactiveRes = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Hi" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("u1", { role: "admin", status: "Inactive" }),
      }
    );
    assert.equal(inactiveRes.status, 403);
    assert.equal(((await inactiveRes.json()) as { code: string }).code, "INACTIVE_ACCOUNT");

    const mechanicRes = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Hi" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("u2", { role: "mechanic", status: "Active" }),
      }
    );
    assert.equal(mechanicRes.status, 403);
    assert.equal(((await mechanicRes.json()) as { code: string }).code, "FORBIDDEN_ROLE");
  });

  it("returns HTTP 400 for invalid JSON or invalid messages payload", async () => {
    const badJsonRes = await handleAiChatPost(buildPostRequest("{bad-json"), {
      resolveAuth: async () =>
        evaluateAiChatAccess("admin-1", { role: "admin", status: "Active" }),
    });
    assert.equal(badJsonRes.status, 400);

    const emptyMsgRes = await handleAiChatPost(buildPostRequest({ messages: [] }), {
      resolveAuth: async () =>
        evaluateAiChatAccess("admin-1", { role: "admin", status: "Active" }),
    });
    assert.equal(emptyMsgRes.status, 400);
  });

  it("returns HTTP 503 when GEMINI_API_KEY is missing on server", async () => {
    const response = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Check inventory" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("admin-1", { role: "admin", status: "Active" }),
        generateReply: async () => {
          throw new AiConfigurationError("Missing GEMINI_API_KEY");
        },
      }
    );
    assert.equal(response.status, 503);
    const json = (await response.json()) as { code: string };
    assert.equal(json.code, "AI_NOT_CONFIGURED");
  });

  it("returns HTTP 200 with reply and roleScope for active admin and cashier", async () => {
    const adminRes = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Summarize low stock" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("admin-1", { role: "admin", status: "Active" }),
        generateReply: async ({ roleScope }) => `Admin reply for ${roleScope}`,
      }
    );
    assert.equal(adminRes.status, 200);
    assert.deepEqual(await adminRes.json(), {
      reply: "Admin reply for admin",
      roleScope: "admin",
    });

    const cashierRes = await handleAiChatPost(
      buildPostRequest({ messages: [{ role: "user", content: "Check brake pad SKU" }] }),
      {
        resolveAuth: async () =>
          evaluateAiChatAccess("cashier-1", { role: "cashier", status: "Active" }),
        generateReply: async ({ roleScope }) => `Cashier reply for ${roleScope}`,
      }
    );
    assert.equal(cashierRes.status, 200);
    assert.deepEqual(await cashierRes.json(), {
      reply: "Cashier reply for cashier",
      roleScope: "cashier",
    });
  });
});

describe("Unified Session Resolution (resolveAiChatAuthFromSession)", () => {
  it("allows cookie/demo admin and cashier sessions when no Supabase JWT is present", async () => {
    const adminAuth = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "admin",
        userId: "demo-admin-1",
        source: "demo",
      },
      async () => null
    );
    assert.deepEqual(adminAuth, {
      allowed: true,
      userId: "demo-admin-1",
      roleScope: "admin",
    });

    const cashierAuth = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "staff",
        staffRole: "cashier",
        userId: "demo-cashier-1",
        source: "demo",
      },
      async () => null
    );
    assert.deepEqual(cashierAuth, {
      allowed: true,
      userId: "demo-cashier-1",
      roleScope: "cashier",
    });
  });

  it("rejects cookie/demo non-allowed roles (mechanic, inventory_clerk) with 403", async () => {
    const mechanicAuth = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "staff",
        staffRole: "mechanic",
        userId: "demo-mech-1",
        source: "demo",
      },
      async () => null
    );
    assert.equal(mechanicAuth.allowed, false);
    if (!mechanicAuth.allowed) {
      assert.equal(mechanicAuth.status, 403);
      assert.equal(mechanicAuth.code, "FORBIDDEN_ROLE");
    }
  });

  it("enforces DB profile status when a DB profile exists for a cookie/demo userId", async () => {
    const suspendedAuth = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "admin",
        userId: "user-suspended-1",
        source: "demo",
      },
      async () => ({ role: "admin", status: "Suspended" })
    );
    assert.equal(suspendedAuth.allowed, false);
    if (!suspendedAuth.allowed) {
      assert.equal(suspendedAuth.status, 403);
      assert.equal(suspendedAuth.code, "INACTIVE_ACCOUNT");
    }
  });

  it("returns 403 for inactive sessions and 401 for unauthenticated sessions", async () => {
    const inactiveAuth = await resolveAiChatAuthFromSession({
      isAuthenticated: false,
      role: null,
      userId: "user-inactive-1",
      source: "none",
      isInactive: true,
    });
    assert.equal(inactiveAuth.allowed, false);
    if (!inactiveAuth.allowed) {
      assert.equal(inactiveAuth.status, 403);
      assert.equal(inactiveAuth.code, "INACTIVE_ACCOUNT");
    }

    const unauth = await resolveAiChatAuthFromSession({
      isAuthenticated: false,
      role: null,
      source: "none",
    });
    assert.equal(unauth.allowed, false);
    if (!unauth.allowed) {
      assert.equal(unauth.status, 401);
      assert.equal(unauth.code, "UNAUTHENTICATED");
    }
  });

  it("requires an active DB profile for Supabase-authenticated sessions", async () => {
    const missingProfile = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "admin",
        userId: "sb-user-1",
        source: "supabase",
      },
      async () => null
    );
    assert.equal(missingProfile.allowed, false);
    if (!missingProfile.allowed) {
      assert.equal(missingProfile.status, 403);
      assert.equal(missingProfile.code, "FORBIDDEN_ROLE");
    }

    const validProfile = await resolveAiChatAuthFromSession(
      {
        isAuthenticated: true,
        role: "admin",
        userId: "sb-user-2",
        source: "supabase",
      },
      async () => ({ role: "admin", status: "Active" })
    );
    assert.deepEqual(validProfile, {
      allowed: true,
      userId: "sb-user-2",
      roleScope: "admin",
    });
  });
});
