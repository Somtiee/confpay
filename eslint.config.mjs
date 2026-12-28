import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypescript,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  {
    // Environment variables are read once, validated, in src/env.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/env/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "process", property: "env", message: "Import from @/env instead." },
      ],
    },
  },
  {
    // UI primitives stay free of product, server and blockchain code.
    files: ["src/components/ui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/features/*", "@/server/*", "@/blockchain/*"] },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "contracts/**",
    "coverage/**",
    "video-production/**",
  ]),
]);
