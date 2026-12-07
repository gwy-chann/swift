"use client";

import React from "react";
import { Bot } from "lucide-react";
import type { AiRoleScope } from "@/lib/ai/types";
import {
  AI_SUGGESTED_PROMPTS_HEADING,
  AI_WELCOME_MESSAGE,
  getFollowUpSuggestedPrompts,
  getSuggestedPrompts,
  type SuggestedPrompt,
} from "@/lib/ai/suggested-prompts";

interface PromptPillListProps {
  readonly prompts: readonly SuggestedPrompt[];
  readonly testIdPrefix: string;
  readonly isLoading: boolean;
  readonly onSelectPrompt: (prompt: string) => void;
}

function PromptPillList({
  prompts,
  testIdPrefix,
  isLoading,
  onSelectPrompt,
}: PromptPillListProps) {
  return (
    <div className="flex flex-col items-end gap-2 w-full">
      {prompts.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={isLoading}
          onClick={() => onSelectPrompt(item.prompt)}
          data-testid={`${testIdPrefix}-${item.id}`}
          className="max-w-[92%] text-right rounded-full border border-border bg-bg-surface px-4 py-2 text-[12.5px] font-medium text-text-primary leading-snug whitespace-normal wrap-break-word shadow-2xs transition-all hover:bg-primary-light/60 hover:border-primary-border hover:text-primary active:scale-99 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          {item.prompt}
        </button>
      ))}
    </div>
  );
}

interface AiSuggestedPromptsProps {
  readonly roleScope: AiRoleScope;
  readonly isLoading: boolean;
  readonly onSelectPrompt: (prompt: string) => void;
}

/**
 * Empty-state welcome bubble and right-aligned pill prompt chips (SIAA-129).
 * Displayed whenever messages.length === 0 inside the SWIFT AI Assistant panel.
 */
export function AiSuggestedPrompts({
  roleScope,
  isLoading,
  onSelectPrompt,
}: AiSuggestedPromptsProps) {
  const prompts = getSuggestedPrompts(roleScope);

  return (
    <div
      data-testid="swift-ai-empty-state"
      className="flex flex-col gap-5 py-1"
    >
      {/* Assistant Welcome Bubble */}
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary-hover text-text-light shadow-2xs shrink-0 mt-0.5"
        >
          <Bot className="w-4 h-4" />
        </span>
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-bg-muted px-4 py-3 text-[13px] text-text-primary leading-relaxed">
          <p data-testid="swift-ai-welcome-message">{AI_WELCOME_MESSAGE}</p>
        </div>
      </div>

      {/* Role-Tailored Suggested Prompts (Right-aligned Pill Chips) */}
      <div
        aria-label={AI_SUGGESTED_PROMPTS_HEADING}
        data-testid="swift-ai-suggested-prompts"
        className="flex flex-col items-end gap-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted pr-1">
          {AI_SUGGESTED_PROMPTS_HEADING}
        </p>

        <PromptPillList
          prompts={prompts}
          testIdPrefix="swift-ai-suggested-prompt"
          isLoading={isLoading}
          onSelectPrompt={onSelectPrompt}
        />
      </div>
    </div>
  );
}

interface AiFollowUpPromptsProps {
  readonly roleScope: AiRoleScope;
  readonly askedPrompts: readonly string[];
  readonly isLoading: boolean;
  readonly onSelectPrompt: (prompt: string) => void;
}

/**
 * Compact 2-chip follow-up suggestions rendered after assistant replies.
 */
export function AiFollowUpPrompts({
  roleScope,
  askedPrompts,
  isLoading,
  onSelectPrompt,
}: AiFollowUpPromptsProps) {
  const prompts = getFollowUpSuggestedPrompts(roleScope, askedPrompts, 2);
  if (prompts.length === 0) return null;

  return (
    <div
      aria-label="Follow-up suggested questions"
      data-testid="swift-ai-followup-prompts"
      className="flex flex-col items-end gap-2 pt-1"
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted pr-1">
        {AI_SUGGESTED_PROMPTS_HEADING}
      </p>

      <PromptPillList
        prompts={prompts}
        testIdPrefix="swift-ai-followup-prompt"
        isLoading={isLoading}
        onSelectPrompt={onSelectPrompt}
      />
    </div>
  );
}
