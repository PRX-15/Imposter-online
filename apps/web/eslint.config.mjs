import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
  recommendedConfig: js.configs.recommended,
});

const config = [{ ignores: [".next/**", "next-env.d.ts"] }, ...compat.extends("next/core-web-vitals", "next/typescript")];
export default config;
