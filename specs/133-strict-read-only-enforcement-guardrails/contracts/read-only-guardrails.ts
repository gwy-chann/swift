/**
 * SIAA-133: Read-Only Tool Registry & Action-Refusal Guardrails Contracts
 * Reference specification for lib/ai/tools.ts and lib/ai/action-refusal.ts
 */

import type { FunctionDeclaration } from "@google/genai";
import type { AiRoleScope } from "../../../lib/ai/types";

export type PrismaReadMethod =
  | "findMany"
  | "findFirst"
  | "findUnique"
  | "count"
  | "aggregate"
  | "groupBy";

export interface ReadOnlyPrismaDelegate {
  findMany?: (...args: unknown[]) => Promise<unknown>;
  findFirst?: (...args: unknown[]) => Promise<unknown>;
  findUnique?: (...args: unknown[]) => Promise<unknown>;
  count?: (...args: unknown[]) => Promise<unknown>;
  aggregate?: (...args: unknown[]) => Promise<unknown>;
  groupBy?: (...args: unknown[]) => Promise<unknown>;
}

export type ReadOnlyPrismaClient = Record<string, ReadOnlyPrismaDelegate>;

export interface ReadOnlyToolContext {
  prisma: ReadOnlyPrismaClient | null;
  roleScope: AiRoleScope;
  userId: string;
}

export interface ReadOnlyAiTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TResult = unknown,
> {
  readonly name: string;
  readonly description: string;
  readonly accessMode: "read-only";
  readonly allowedRoles: readonly AiRoleScope[];
  readonly declaration: FunctionDeclaration;
  execute: (args: TArgs, context: ReadOnlyToolContext) => Promise<TResult>;
}

export type SwiftMutationDomain =
  | "inventory"
  | "rates"
  | "pos"
  | "attendance"
  | "users"
  | "motomatcher"
  | "workshop"
  | "generic";

export type ActionRefusalDecision =
  | { refused: false }
  | {
      refused: true;
      domain: SwiftMutationDomain;
      recommendedRoutes: string[];
      reply: string;
    };
