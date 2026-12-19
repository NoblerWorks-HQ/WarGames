// ESLint flat config. `npm run lint` runs it; CI runs it on every push and PR.
// Recommended rules from ESLint and typescript-eslint, with browser globals for
// the client (src/) and Node globals for the server (server/).
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // scripts/check-ci-local.mjs is the local gate, stamped byte-for-byte from engineering-standards.
  { ignores: ["dist/**", "node_modules/**", "site/play/**", "scripts/check-ci-local.mjs"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["server/**/*.ts", "*.config.{js,ts}", "scripts/**/*.{mjs,js}"],
    languageOptions: { globals: globals.node },
  },
  {
    // site/site-analytics.js is stamped from engineering-standards and runs in the browser.
    files: ["site/**/*.js"],
    languageOptions: { globals: globals.browser, sourceType: "script" },
  },
  {
    rules: {
      // Unused args/vars are allowed when deliberately prefixed with `_`.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // Last, so it overrides the shared rule above: the stamped file keeps `catch (e) {}`.
    files: ["site/**/*.js"],
    rules: { "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none" }] },
  },
);
