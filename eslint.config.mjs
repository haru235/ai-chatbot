import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

// Next.js's own rules, the React Hooks rules, and checks for names that are
// undefined or unused. (eslint-config-next also adds the react, jsx-a11y and
// import plugins, which don't support ESLint 10 yet.)
export default [
  { ignores: [".next/**", ".next-browser-tests/**", "test-results/**", "node_modules/**"] },
  {
    files: ["**/*.{js,jsx,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: { "no-undef": "error", "no-unused-vars": "error" },
  },
  nextPlugin.configs["core-web-vitals"],
  reactHooks.configs.flat["recommended-latest"] ?? reactHooks.configs["recommended-latest"],
];
