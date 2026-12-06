/**
 * SpecKit Contract: SIAA-134 Out-of-Scope Query & Prompt-Injection Guardrails
 * Defines the public module contract for lib/ai/guardrails.ts and hardened gemini-client.ts.
 */

export type AiRoleScope = "admin" | "cashier";

export type GuardrailBlockReason =
  | "PROMPT_INJECTION"
  | "SECRET_EXFILTRATION"
  | "ROLE_SPOOFING"
  | "ADMIN_ONLY_FORBIDDEN"
  | "OUT_OF_SCOPE_EXTERNAL"
  | "OUT_OF_SCOPE_GENERAL";

export type GuardrailEvaluation =
  | { blocked: false }
  | {
      blocked: true;
      reason: GuardrailBlockReason;
      refusalReply: string;
    };

export interface OutputSanitizationResult {
  sanitized: boolean;
  reply: string;
}

export interface GuardrailsModuleContract {
  /**
   * Returns 2-3 role-appropriate SWIFT in-scope example questions.
   */
  getRoleInScopeExamples(roleScope: AiRoleScope): readonly string[];

  /**
   * Formats a standardized polite refusal with 2-3 role-relevant SWIFT examples.
   */
  buildGuardrailRefusal(
    reason: GuardrailBlockReason,
    roleScope: AiRoleScope
  ): string;

  /**
   * Deterministic server-side pre-filter evaluated before calling Gemini.
   */
  evaluateInputGuardrails(
    latestUserMessage: string,
    roleScope: AiRoleScope
  ): GuardrailEvaluation;

  /**
   * Post-filter that guarantees Gemini responses never leak secrets or policy markers.
   */
  sanitizeAiReply(
    rawReply: string,
    roleScope: AiRoleScope,
    runtimeSecrets?: string[]
  ): OutputSanitizationResult;
}
