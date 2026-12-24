import next from "eslint-config-next";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", ".data/**", "node_modules/**", "websites/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  ...next,
  ...ts,
];
export default config;
