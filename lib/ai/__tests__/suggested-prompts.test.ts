import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AI_SUGGESTED_PROMPTS_HEADING,
  AI_WELCOME_MESSAGE,
  SUGGESTED_PROMPTS_BY_ROLE,
  getSuggestedPrompts,
  resolvePromptSubmission,
} from "../suggested-prompts.ts";
import { validateAiChatRequest } from "../validation.ts";

describe("SIAA-129: Role-Tailored Suggested Prompts Configuration", () => {
  it("exports the exact read-only welcome message and section heading", () => {
    assert.equal(
      AI_WELCOME_MESSAGE,
      "Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:"
    );
    assert.equal(AI_SUGGESTED_PROMPTS_HEADING, "Suggested questions");
  });

  it("provides exactly 4 curated Cashier prompts matching SIAA-129", () => {
    const prompts = getSuggestedPrompts("cashier");
    assert.equal(prompts.length, 4);
    assert.deepEqual(
      prompts.map((item) => item.prompt),
      [
        "Which brake pads fit a Honda Click 125i?",
        "Which service bays are currently available?",
        "What are the active labor services and rates?",
        "Which products are currently low in stock or out of stock?",
      ]
    );
  });

  it("provides exactly 4 curated Admin prompts matching SIAA-129", () => {
    const prompts = getSuggestedPrompts("admin");
    assert.equal(prompts.length, 4);
    assert.deepEqual(
      prompts.map((item) => item.prompt),
      [
        "Which products are currently below their minimum stock threshold?",
        "Summarize today's sales transactions by payment method.",
        "What are the current retail, wholesale, and aftermarket markup rules?",
        "Which staff members are currently clocked in on shift?",
      ]
    );
  });

  it("ensures Cashier prompts never ask for Admin-only financial, markup, or staff shift data", () => {
    const forbiddenAdminPatterns = [
      /\bsales\b/i,
      /\brevenue\b/i,
      /\bmargin\b/i,
      /\bcost\b/i,
      /\bmarkup\b/i,
      /\bprofit\b/i,
      /\bshift\b/i,
      /\bclocked in\b/i,
      /\bpayment method\b/i,
    ];

    for (const item of getSuggestedPrompts("cashier")) {
      for (const pattern of forbiddenAdminPatterns) {
        assert.equal(
          pattern.test(item.prompt),
          false,
          `Cashier prompt "${item.prompt}" should not match Admin-only pattern ${pattern}`
        );
      }
    }
  });

  it("assigns unique IDs and produces valid POST /api/ai/chat payloads for every prompt", () => {
    const allPrompts = [
      ...SUGGESTED_PROMPTS_BY_ROLE.cashier,
      ...SUGGESTED_PROMPTS_BY_ROLE.admin,
    ];
    const uniqueIds = new Set(allPrompts.map((item) => item.id));
    assert.equal(uniqueIds.size, allPrompts.length);

    for (const item of allPrompts) {
      const validation = validateAiChatRequest({
        messages: [{ role: "user", content: item.prompt }],
      });
      assert.equal(
        validation.valid,
        true,
        `Suggested prompt "${item.prompt}" must pass validateAiChatRequest`
      );
    }
  });
});

describe("SIAA-129: Single-Flight Prompt Submission Resolution", () => {
  it("dispatches override prompt immediately when idle, ignoring draft composer text", () => {
    const result = resolvePromptSubmission({
      draftInput: "unfinished draft",
      overridePrompt: "Which service bays are currently available?",
      isLoading: false,
      isInFlight: false,
    });
    assert.equal(result, "Which service bays are currently available?");
  });

  it("blocks duplicate submission when request is loading or in-flight", () => {
    assert.equal(
      resolvePromptSubmission({
        draftInput: "",
        overridePrompt: "Which service bays are currently available?",
        isLoading: true,
        isInFlight: false,
      }),
      null
    );
    assert.equal(
      resolvePromptSubmission({
        draftInput: "",
        overridePrompt: "Which service bays are currently available?",
        isLoading: false,
        isInFlight: true,
      }),
      null
    );
  });

  it("rejects blank or whitespace-only prompts and falls back to trimmed draft input", () => {
    assert.equal(
      resolvePromptSubmission({
        draftInput: "   ",
        isLoading: false,
        isInFlight: false,
      }),
      null
    );
    assert.equal(
      resolvePromptSubmission({
        draftInput: "  Check Honda Click brake pads  ",
        isLoading: false,
        isInFlight: false,
      }),
      "Check Honda Click brake pads"
    );
  });
});
