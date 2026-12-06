import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import sonarjs from "eslint-plugin-sonarjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  sonarjs.configs.recommended,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "supabase/**",
    "graphify-out/**",
    "mockup/**",
    ".worktrees/**",
  ]),
  // SIAA-133: Static Read-Only Enforcement for the AI execution path
  {
    files: ["lib/ai/**/*.ts", "app/api/ai/**/*.ts"],
    ignores: ["lib/ai/__tests__/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany|insert)$/][callee.object.type!='Identifier']",
          message:
            "SIAA-133 Read-Only Violation: Database write/mutation methods are strictly forbidden in the AI execution path. Only Prisma read methods (findMany, findFirst, findUnique, count, aggregate, groupBy) are permitted.",
        },
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(\\$executeRaw|\\$executeRawUnsafe|\\$transaction)$/]",
          message:
            "SIAA-133 Read-Only Violation: Raw SQL execution and transactions are strictly forbidden in the AI execution path.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/actions",
                "**/actions.ts",
                "**/*-actions",
                "**/*-actions.ts",
                "@/lib/*/actions*",
              ],
              message:
                "SIAA-133 Read-Only Violation: Importing mutating Server Actions into the AI layer is strictly forbidden.",
            },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
