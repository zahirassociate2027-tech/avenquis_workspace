import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next";

export default defineConfig([
  ...next,
  globalIgnores([
    ".next/**",
    ".next-dev/**",
    "out/**",
    "build/**",
    "desktop/dist/**",
    "desktop/next-bundle/**",
    "desktop/node_modules/**",
    "dist-electron/**",
    "ui/**",
    "supabase/**",
  ]),
]);
