"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Sparkles,
  Minus,
  RotateCcw,
  RefreshCw,
  Send,
  AlertCircle,
  Clock,
  Bot,
  User,
} from "lucide-react";
import { ChatMarkdown } from "./chat-markdown";
import { AiFollowUpPrompts, AiSuggestedPrompts } from "./suggested-prompts";
import { resolvePromptSubmission } from "@/lib/ai/suggested-prompts";
import {
  AI_CHAT_LIMITS,
  type AiChatErrorCode,
  type AiChatErrorResponse,
  type AiChatResponse,
  type AiRoleScope,
  type ClientChatMessage,
} from "@/lib/ai/types";

interface AiAssistantWidgetProps {
  readonly roleScope: AiRoleScope;
}

interface ClientChatErrorState {
  message: string;
  code?: AiChatErrorCode;
  retryable: boolean;
}

const MAX_USER_MESSAGE_LENGTH = AI_CHAT_LIMITS.MAX_USER_MESSAGE_LENGTH;
const CHAR_COUNTER_SHOW_THRESHOLD = 750;
const CHAR_COUNTER_WARN_THRESHOLD = 900;

let fallbackMessageCounter = 0;

function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  fallbackMessageCounter += 1;
  return `msg-${Date.now()}-${fallbackMessageCounter}`;
}

function parseRetryAfterSeconds(
  response: Response,
  payload: AiChatErrorResponse | null
): number {
  const headerVal = response.headers.get("Retry-After");
  if (headerVal) {
    const parsed = Number.parseInt(headerVal, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (
    payload &&
    typeof payload.retryAfterSeconds === "number" &&
    payload.retryAfterSeconds > 0
  ) {
    return Math.ceil(payload.retryAfterSeconds);
  }
  return 0;
}

function getCharCounterClassName(
  isOverLimit: boolean,
  isNearLimit: boolean
): string {
  if (isOverLimit) return "text-danger font-semibold";
  if (isNearLimit) return "text-warning font-medium";
  return "text-text-muted";
}

function resolveErrorFromResponse(
  response: Response,
  payload: AiChatResponse | AiChatErrorResponse | null
): { errorState: ClientChatErrorState; retryAfter: number } {
  const errorPayload = payload && "error" in payload ? payload : null;
  const retryAfter =
    response.status === 429
      ? parseRetryAfterSeconds(response, errorPayload)
      : 0;
  const message =
    errorPayload?.error ||
    "The AI assistant is temporarily unavailable. Please try again in a moment.";
  const retryable =
    errorPayload?.retryable ??
    (response.status === 429 || response.status >= 500);

  return {
    errorState: { message, code: errorPayload?.code, retryable },
    retryAfter,
  };
}

interface AiErrorBannerProps {
  readonly errorState: ClientChatErrorState;
  readonly canRetry: boolean;
  readonly cooldownSeconds: number;
  readonly isLoading: boolean;
  readonly onRetry: () => void;
}

function AiErrorBanner({
  errorState,
  canRetry,
  cooldownSeconds,
  isLoading,
  onRetry,
}: AiErrorBannerProps) {
  const isRateLimitedError = errorState.code === "RATE_LIMITED";
  const bannerClasses = isRateLimitedError
    ? "bg-warning-light text-warning border-warning/30"
    : "bg-danger-light text-danger border-danger/30";
  const buttonClasses = isRateLimitedError
    ? "bg-bg-surface text-warning border-warning/40 hover:bg-warning/10"
    : "bg-bg-surface text-danger border-danger/40 hover:bg-danger/10";

  return (
    <div
      role="alert"
      data-testid="swift-ai-error-banner"
      className={`flex flex-col gap-2.5 p-3 rounded-2xl border text-[12.5px] ${bannerClasses}`}
    >
      <div className="flex items-start gap-2">
        {isRateLimitedError ? (
          <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <span className="leading-snug flex-1">{errorState.message}</span>
      </div>

      {canRetry && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onRetry}
            disabled={cooldownSeconds > 0 || isLoading}
            data-testid="swift-ai-retry-button"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${buttonClasses}`}
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>
              {cooldownSeconds > 0 ? `Retry in ${cooldownSeconds}s` : "Retry"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Persistent lower-right circular AI Assistant FAB & non-blocking Chat Panel (SIAA-128, SIAA-135).
 * Mounted exclusively in Admin (admin) and Staff (cashier/admin) layouts.
 * Uses z-40 so SWIFT modals (z-50) always appear cleanly above it, and print:hidden
 * so thermal receipts remain completely clean.
 */
export function AiAssistantWidget({ roleScope }: AiAssistantWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorState, setErrorState] = useState<ClientChatErrorState | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const threadContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  // Auto-scroll ONLY the message thread container (never scrollIntoView, which can scroll outer panel)
  useEffect(() => {
    if (!isOpen) return;
    const container = threadContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isLoading, errorState, isOpen]);

  // Focus composer when panel opens
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Close panel on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Live 1-second cooldown countdown for HTTP 429 rate-limit responses
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldownSeconds]);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    inFlightRef.current = false;
    setMessages([]);
    setInput("");
    setErrorState(null);
    setCooldownSeconds(0);
    setIsLoading(false);
    textareaRef.current?.focus();
  }, []);

  const submitConversation = useCallback(
    async (conversation: ClientChatMessage[]) => {
      if (conversation.length === 0 || inFlightRef.current) return;

      inFlightRef.current = true;
      setErrorState(null);
      setIsLoading(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: conversation.map((msg) => ({
              role: msg.role,
              content: msg.content,
            })),
          }),
        });

        const payload = (await response.json().catch(() => null)) as
          | AiChatResponse
          | AiChatErrorResponse
          | null;

        if (!response.ok || !payload || !("reply" in payload)) {
          const resolved = resolveErrorFromResponse(response, payload);
          if (resolved.retryAfter > 0) {
            setCooldownSeconds(resolved.retryAfter);
          }
          setErrorState(resolved.errorState);
          return;
        }

        setCooldownSeconds(0);
        const assistantMessage: ClientChatMessage = {
          id: createMessageId(),
          role: "assistant",
          content: payload.reply,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorState({
          message:
            "The AI assistant is temporarily busy. Please try again in a moment.",
          code: "AI_UPSTREAM_ERROR",
          retryable: true,
        });
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        inFlightRef.current = false;
        setIsLoading(false);
      }
    },
    []
  );

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      if (cooldownSeconds > 0) return;

      const trimmed = resolvePromptSubmission({
        draftInput: input,
        overridePrompt,
        isLoading,
        isInFlight: inFlightRef.current,
      });
      if (!trimmed || trimmed.length > MAX_USER_MESSAGE_LENGTH) {
        return;
      }

      const userMessage: ClientChatMessage = {
        id: createMessageId(),
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...messages, userMessage];
      setMessages(nextMessages);
      setInput("");
      await submitConversation(nextMessages);
    },
    [cooldownSeconds, input, isLoading, messages, submitConversation]
  );

  const handleRetry = useCallback(async () => {
    if (
      isLoading ||
      inFlightRef.current ||
      cooldownSeconds > 0 ||
      messages.length === 0
    ) {
      return;
    }
    const latest = messages[messages.length - 1];
    if (latest.role !== "user") return;
    await submitConversation(messages);
  }, [cooldownSeconds, isLoading, messages, submitConversation]);

  const handleComposerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void handleSend();
      }
    },
    [handleSend]
  );

  const trimmedLength = input.trim().length;
  const isOverLimit = trimmedLength > MAX_USER_MESSAGE_LENGTH;
  const isNearLimit =
    trimmedLength >= CHAR_COUNTER_WARN_THRESHOLD && !isOverLimit;
  const showCharCounter =
    input.length >= CHAR_COUNTER_SHOW_THRESHOLD || isOverLimit;
  const isSendDisabled =
    isLoading || trimmedLength === 0 || isOverLimit || cooldownSeconds > 0;
  const roleLabel = roleScope === "admin" ? "Admin Scope" : "Cashier Scope";
  const canRetry =
    Boolean(errorState?.retryable) &&
    !isLoading &&
    messages.length > 0 &&
    messages[messages.length - 1]?.role === "user";
  const charCounterClassName = getCharCounterClassName(isOverLimit, isNearLimit);

  return (
    <div className="print:hidden">
      {/* Non-Blocking Floating Chat Panel */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="SWIFT AI Assistant"
          aria-modal="false"
          data-testid="swift-ai-chat-panel"
          className="fixed bottom-5 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-105 max-h-[82vh] h-140 z-40 flex flex-col rounded-3xl border border-border/80 bg-bg-surface text-text-primary shadow-2xl overflow-clip animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border-subtle bg-bg-surface shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary-hover text-text-light shadow-sm ring-2 ring-primary-light shrink-0">
                <Bot className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold tracking-tight text-text-primary truncate leading-tight">
                  SWIFT AI
                </h2>
                <p className="text-xs text-text-muted truncate mt-0.5 flex items-center gap-1.5">
                  <span data-testid="swift-ai-readonly-badge">Read-Only</span>
                  <span aria-hidden="true">·</span>
                  <span>{roleLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                title="Start a new chat"
                aria-label="New Chat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize (Esc)"
                aria-label="Close AI Assistant panel"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Auto-Scrolling Message Thread */}
          <div
            ref={threadContainerRef}
            aria-live="polite"
            aria-label="Conversation messages"
            className="swift-ai-scrollbar flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4 bg-bg-surface"
          >
            {messages.length === 0 ? (
              <AiSuggestedPrompts
                roleScope={roleScope}
                isLoading={isLoading}
                onSelectPrompt={(prompt) => void handleSend(prompt)}
              />
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                if (isUser) {
                  return (
                    <div
                      key={msg.id}
                      className="flex items-start justify-end gap-2.5"
                    >
                      <div className="min-w-0 max-w-[78%] overflow-hidden rounded-3xl bg-primary px-4 py-2.5 text-text-light shadow-xs">
                        <p className="text-[13px] leading-relaxed whitespace-pre-wrap wrap-break-word">
                          {msg.content}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-primary border border-primary-border/70 shrink-0 mt-0.5"
                      >
                        <User className="w-4 h-4" />
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="flex items-start justify-start gap-2.5"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary-hover text-text-light shadow-2xs shrink-0 mt-0.5"
                    >
                      <Bot className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 max-w-[85%] overflow-hidden rounded-2xl rounded-tl-sm bg-bg-muted px-4 py-3 text-text-primary">
                      <ChatMarkdown content={msg.content} />
                    </div>
                  </div>
                );
              })
            )}

            {/* Typing / Loading Indicator */}
            {isLoading && (
              <div
                className="flex items-start justify-start gap-2.5"
                data-testid="swift-ai-typing-indicator"
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary-hover text-text-light shadow-2xs shrink-0 mt-0.5"
                >
                  <Bot className="w-4 h-4" />
                </span>
                <div className="inline-flex items-center px-4 py-3.5 rounded-2xl rounded-tl-sm bg-bg-muted">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
                  </span>
                  <span className="sr-only">SWIFT AI is responding</span>
                </div>
              </div>
            )}

            {/* Follow-Up Suggested Questions (2 pills after assistant reply) */}
            {messages.length > 0 &&
              !isLoading &&
              !errorState &&
              messages[messages.length - 1]?.role === "assistant" && (
                <AiFollowUpPrompts
                  roleScope={roleScope}
                  askedPrompts={messages
                    .filter((m) => m.role === "user")
                    .map((m) => m.content)}
                  isLoading={isLoading}
                  onSelectPrompt={(prompt) => void handleSend(prompt)}
                />
              )}

            {/* Inline Error / Rate-Limit Cooldown Banner with Retry */}
            {errorState && (
              <AiErrorBanner
                errorState={errorState}
                canRetry={canRetry}
                cooldownSeconds={cooldownSeconds}
                isLoading={isLoading}
                onRetry={() => void handleRetry()}
              />
            )}
          </div>

          {/* Pill Composer Footer */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSend();
            }}
            className="px-5 pt-3.5 pb-4 border-t border-border-subtle bg-bg-surface shrink-0"
          >
            <div
              className={`flex items-center gap-2 rounded-full border bg-bg-input pl-4 pr-1.5 py-1.5 transition-all ${
                isOverLimit
                  ? "border-danger ring-2 ring-danger/15"
                  : "border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"
              }`}
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={isLoading}
                rows={1}
                placeholder="Ask anything..."
                aria-label="Message SWIFT AI Assistant"
                aria-invalid={isOverLimit}
                aria-describedby={showCharCounter ? "swift-ai-char-hint" : undefined}
                className="flex-1 resize-none bg-transparent py-1.5 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none disabled:opacity-60 max-h-24 overflow-y-auto leading-snug"
              />
              <button
                type="submit"
                disabled={isSendDisabled}
                aria-label="Send message"
                title="Send (Enter)"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                  isSendDisabled
                    ? "bg-bg-muted text-text-muted cursor-not-allowed"
                    : "bg-primary text-text-light hover:bg-primary-hover cursor-pointer shadow-xs"
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {isOverLimit && (
              <p
                id="swift-ai-char-hint"
                aria-live="polite"
                data-testid="swift-ai-length-error"
                className="mt-1.5 text-center text-[11px] font-medium text-danger"
              >
                Message exceeds the {MAX_USER_MESSAGE_LENGTH.toLocaleString("en-US")}-character limit. Please shorten your question.
              </p>
            )}

            <div className="mt-2.5 flex items-center justify-center gap-2 text-[11px] text-text-muted text-center">
              {showCharCounter ? (
                <span
                  id={isOverLimit ? undefined : "swift-ai-char-hint"}
                  aria-live="polite"
                  data-testid="swift-ai-char-counter"
                  className={charCounterClassName}
                >
                  {trimmedLength.toLocaleString("en-US")} /{" "}
                  {MAX_USER_MESSAGE_LENGTH.toLocaleString("en-US")}
                </span>
              ) : (
                <span>SWIFT AI is read-only and may make mistakes. Verify critical figures.</span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Persistent Lower-Right Circular FAB (hidden while chat panel is open) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open SWIFT AI Assistant"
          aria-expanded={false}
          title="Ask SWIFT AI"
          data-testid="swift-ai-launcher-fab"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-text-light shadow-lg hover:bg-primary-hover active:scale-95 transition-all cursor-pointer border border-primary-border/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
        >
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
