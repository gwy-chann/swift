/**
 * TypeScript Contracts for Role-Tailored Suggested Prompts (SIAA-129)
 */

import type { AiRoleScope } from "@/lib/ai/types";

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

export interface AiSuggestedPromptsProps {
  readonly roleScope: AiRoleScope;
  readonly isLoading: boolean;
  readonly onSelectPrompt: (prompt: string) => void;
}
