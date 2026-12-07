/**
 * Role-Tailored Suggested Prompts & Welcome Configuration (SIAA-129)
 *
 * Indexed strictly by AiRoleScope ('admin' | 'cashier') so each role sees
 * only prompts aligned with its authorized SWIFT data boundaries.
 */

import type { AiRoleScope } from "./types";

export type SuggestedPromptDomain =
  | "fitment"
  | "workshop"
  | "inventory"
  | "sales"
  | "pricing"
  | "shifts";

export interface SuggestedPrompt {
  readonly id: string;
  readonly prompt: string;
  readonly domain: SuggestedPromptDomain;
}

export type SuggestedPromptsByRole = Readonly<
  Record<AiRoleScope, readonly SuggestedPrompt[]>
>;

export const AI_WELCOME_MESSAGE =
  "Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:";

export const AI_SUGGESTED_PROMPTS_HEADING = "Suggested questions";

export const SUGGESTED_PROMPTS_BY_ROLE: SuggestedPromptsByRole = {
  cashier: [
    {
      id: "cashier-fitment-brake-pads",
      prompt: "Which brake pads fit a Honda Click 125i?",
      domain: "fitment",
    },
    {
      id: "cashier-workshop-bays",
      prompt: "Which service bays are currently available?",
      domain: "workshop",
    },
    {
      id: "cashier-workshop-labor-rates",
      prompt: "What are the active labor services and rates?",
      domain: "workshop",
    },
    {
      id: "cashier-inventory-low-stock",
      prompt: "Which products are currently low in stock or out of stock?",
      domain: "inventory",
    },
  ],
  admin: [
    {
      id: "admin-inventory-min-threshold",
      prompt: "Which products are currently below their minimum stock threshold?",
      domain: "inventory",
    },
    {
      id: "admin-sales-today-payment",
      prompt: "Summarize today's sales transactions by payment method.",
      domain: "sales",
    },
    {
      id: "admin-pricing-markup-rules",
      prompt: "What are the current retail, wholesale, and aftermarket markup rules?",
      domain: "pricing",
    },
    {
      id: "admin-shifts-clocked-in",
      prompt: "Which staff members are currently clocked in on shift?",
      domain: "shifts",
    },
  ],
} as const;

export function getSuggestedPrompts(
  roleScope: AiRoleScope
): readonly SuggestedPrompt[] {
  return SUGGESTED_PROMPTS_BY_ROLE[roleScope];
}

/**
 * Returns up to `count` follow-up suggested prompts for an active conversation,
 * prioritizing questions not yet asked and avoiding repeating the latest prompt.
 */
export function getFollowUpSuggestedPrompts(
  roleScope: AiRoleScope,
  askedPrompts: readonly string[],
  count = 2
): readonly SuggestedPrompt[] {
  const pool = SUGGESTED_PROMPTS_BY_ROLE[roleScope];
  const askedSet = new Set(askedPrompts.map((p) => p.trim().toLowerCase()));
  const latestAsked = askedPrompts[askedPrompts.length - 1]?.trim().toLowerCase();

  const unseen = pool.filter((item) => !askedSet.has(item.prompt.trim().toLowerCase()));
  if (unseen.length >= count) {
    return unseen.slice(0, count);
  }

  const remaining = pool.filter(
    (item) =>
      !unseen.some((u) => u.id === item.id) &&
      item.prompt.trim().toLowerCase() !== latestAsked
  );
  return [...unseen, ...remaining].slice(0, count);
}

export interface ResolvePromptSubmissionParams {
  readonly draftInput: string;
  readonly overridePrompt?: string;
  readonly isLoading: boolean;
  readonly isInFlight: boolean;
}

/**
 * Resolves the exact trimmed text to submit while enforcing single-flight
 * submission safety (prevents duplicate requests on rapid chip clicks).
 */
export function resolvePromptSubmission({
  draftInput,
  overridePrompt,
  isLoading,
  isInFlight,
}: ResolvePromptSubmissionParams): string | null {
  if (isLoading || isInFlight) {
    return null;
  }

  const rawText = typeof overridePrompt === "string" ? overridePrompt : draftInput;
  const trimmed = rawText.trim();
  return trimmed.length > 0 ? trimmed : null;
}
