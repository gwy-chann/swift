"use client";

import React from "react";
import { Sparkles, ArrowUpRight } from "lucide-react";
import type { AiRoleScope } from "@/lib/ai/types";
import {
  AI_SUGGESTED_PROMPTS_HEADING,
  AI_WELCOME_MESSAGE,
  getSuggestedPrompts,
} from "@/lib/ai/suggested-prompts";

interface AiSuggestedPromptsProps {
  readonly roleScope: AiRoleScope;
  readonly isLoading: boolean;
  readonly onSelectPrompt: (prompt: string) => void;
}

/**
 * Empty-state welcome header and role-tailored clickable prompt chips (SIAA-129).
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
      className="flex flex-col gap-3.5 py-2"
    >
      {/* Welcome Header */}
      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-bg-card p-3 shadow-xs">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-primary border border-primary-border shrink-0 mt-0.5"
        >
          <Sparkles className="w-4 h-4" />
        </span>
        <p
          data-testid="swift-ai-welcome-message"
          className="text-xs text-text-primary leading-relaxed"
        >
          {AI_WELCOME_MESSAGE}
        </p>
      </div>

      {/* Role-Tailored Suggested Prompts */}
      <div
        aria-label={AI_SUGGESTED_PROMPTS_HEADING}
        data-testid="swift-ai-suggested-prompts"
        className="flex flex-col gap-2"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted px-0.5">
          {AI_SUGGESTED_PROMPTS_HEADING}
        </p>

        <div className="flex flex-col gap-1.5">
          {prompts.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isLoading}
              onClick={() => onSelectPrompt(item.prompt)}
              data-testid={`swift-ai-suggested-prompt-${item.id}`}
              className="group w-full flex items-start justify-between gap-2 text-left rounded-lg border border-border bg-bg-card px-3 py-2 text-xs text-text-primary leading-snug whitespace-normal break-words transition-colors hover:bg-bg-hover hover:border-primary-border active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <span className="flex-1">{item.prompt}</span>
              <ArrowUpRight
                aria-hidden="true"
                className="w-3.5 h-3.5 text-text-muted group-hover:text-primary transition-colors shrink-0 mt-0.5"
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
