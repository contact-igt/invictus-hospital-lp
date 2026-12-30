import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

export default defineConfig([
  ...next, ...ts,
  globalIgnores([".next/**", "next-env.d.ts", "reports/**", ".data/**"]),
  {
    rules: {
      // These matter once React Compiler is turned on. Until then they are advice: older parts of the app don't follow them yet.
      "react-hooks/refs": "warn", "react-hooks/set-state-in-effect": "warn", "react-hooks/purity": "warn", "react-hooks/static-components": "warn", "@next/next/no-html-link-for-pages": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  { files: ["test/**"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
]);
