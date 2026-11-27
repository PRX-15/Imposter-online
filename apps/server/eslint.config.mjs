import js from "@eslint/js";

export default [
  {
    files: ["src/**/*.{js,mjs,cjs,ts,mts,cts}"],
    ...js.configs.recommended,
  },
];
