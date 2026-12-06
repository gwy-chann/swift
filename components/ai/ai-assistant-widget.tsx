"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Sparkles,
  X,
  RotateCcw,
  SendHorizontal,
  ShieldCheck,
  AlertCircle,
  Bot,
} from "lucide-react";
import { ChatMarkdown } from "./chat-markdown";
import { AiSuggestedPrompts } from "./suggested-prompts";
import { resolvePromptSubmission } from "@/lib/ai/suggested-prompts";
import type {
  AiChatErrorResponse,
  AiChatResponse,
  AiRoleScope,
  ClientChatMessage,
} from "@/lib/ai/types";

interface AiAssistantWidgetProps {
  readonly roleScope: AiRoleScope;
}

let fallbackMessageCounter = 0;

function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  fallbackMessageCounter += 1;
  return `msg-${Date.now()}-${fallbackMessageCounter}`;
}

/**
 * Persistent lower-right circular AI Assistant FAB & non-blocking Chat Panel (SIAA-128).
 * Mounted exclusively in Admin (admin) and Staff (cashier/admin) layouts.
 * Uses z-40 so SWIFT modals (z-50) always appear cleanly above it, and print:hidden
 * so thermal receipts remain completely clean.
 */
export function AiAssistantWidget({ roleScope }: AiAssistantWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  // Auto-scroll to latest message or typing indicator
  useEffect(() => {
    if (isOpen) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isOpen]);

  // Focus composer when panel opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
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
    setErrorMessage(null);
    setIsLoading(false);
    textareaRef.current?.focus();
  }, []);

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      const trimmed = resolvePromptSubmission({
        draftInput: input,
        overridePrompt,
        isLoading,
        isInFlight: inFlightRef.current,
      });
      if (!trimmed) return;

      inFlightRef.current = true;

      const userMessage: ClientChatMessage = {
        id: createMessageId(),
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...messages, userMessage];
      setMessages(nextMessages);
      setInput("");
      setErrorMessage(null);
      setIsLoading(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: nextMessages.map((msg) => ({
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
          const fallbackError =
            payload && "error" in payload && payload.error
              ? payload.error
              : `Request failed with status ${response.status}.`;
          setErrorMessage(fallbackError);
          return;
        }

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
        setErrorMessage("Network error while contacting SWIFT AI Assistant. Please try again.");
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        inFlightRef.current = false;
        setIsLoading(false);
      }
    },
    [input, isLoading, messages]
  );

  const handleComposerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void handleSend();
      }
    },
    [handleSend]
  );

  const isSendDisabled = isLoading || input.trim().length === 0;
  const roleLabel = roleScope === "admin" ? "Admin Scope" : "Cashier Scope";

  return (
    <div className="print:hidden">
      {/* Non-Blocking Floating Chat Panel */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="SWIFT AI Assistant"
          aria-modal="false"
          data-testid="swift-ai-chat-panel"
          className="fixed bottom-21 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-[400px] max-h-[70vh] h-[520px] z-40 flex flex-col rounded-xl border border-border bg-bg-surface text-text-primary shadow-lg overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border bg-bg-card shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-light text-primary border border-primary-border shrink-0">
                <Bot className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-xs font-bold text-text-primary truncate">
                    SWIFT AI Assistant
                  </h2>
                  <span
                    data-testid="swift-ai-readonly-badge"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-info-light text-info border border-info/30 shrink-0"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    Read-Only
                  </span>
                </div>
                <p className="text-[10px] text-text-muted truncate">{roleLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                title="Start a new chat"
                aria-label="New Chat"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-text-secondary hover:text-text-primary hover:bg-bg-hover border border-transparent hover:border-border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close (Esc)"
                aria-label="Close AI Assistant panel"
                className="p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Auto-Scrolling Message Thread */}
          <div
            aria-live="polite"
            aria-label="Conversation messages"
            className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-bg-base/40"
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
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3 py-2 shadow-xs ${
                        isUser
                          ? "bg-primary text-text-light rounded-br-sm"
                          : "bg-bg-muted text-text-primary border border-border rounded-bl-sm"
                      }`}
                    >
                      {isUser ? (
                        <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      ) : (
                        <ChatMarkdown content={msg.content} />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Typing / Loading Indicator */}
            {isLoading && (
              <div className="flex justify-start" data-testid="swift-ai-typing-indicator">
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl rounded-bl-sm bg-bg-muted border border-border text-text-secondary text-xs">
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
                  </span>
                  <span>Thinking...</span>
                </div>
              </div>
            )}

            {/* Inline Error Banner */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 p-2.5 rounded-lg bg-danger-light text-danger border border-danger/30 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSend();
            }}
            className="p-2.5 border-t border-border bg-bg-card shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={isLoading}
                rows={1}
                placeholder="Ask SWIFT AI... (Enter to send)"
                aria-label="Message SWIFT AI Assistant"
                className="flex-1 resize-none rounded-lg border border-border bg-bg-input px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 disabled:opacity-60 max-h-24 overflow-y-auto"
              />
              <button
                type="submit"
                disabled={isSendDisabled}
                aria-label="Send message"
                title="Send (Enter)"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-text-light hover:bg-primary-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-text-muted flex items-center justify-between">
              <span>Shift+Enter for new line</span>
              <span>Esc to close</span>
            </p>
          </form>
        </section>
      )}

      {/* Persistent Lower-Right Circular FAB (56px diameter) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close SWIFT AI Assistant" : "Open SWIFT AI Assistant"}
        aria-expanded={isOpen}
        title="Ask SWIFT AI"
        data-testid="swift-ai-launcher-fab"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-text-light shadow-lg hover:bg-primary-hover active:scale-95 transition-all cursor-pointer border border-primary-border/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
      >
        {isOpen ? (
          <X className="w-5 h-5" aria-hidden="true" />
        ) : (
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
