import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import { prettier, typescript } from '../eslint.shared.mjs';

export default defineConfig([
  globalIgnores(['test-results/**', 'playwright-report/**', '.auth/**', '.run/**']),
  ...typescript(import.meta.dirname),
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'off',
      // tests read the API's JSON without generated types; a typo there fails the test anyway
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  prettier,
]);
