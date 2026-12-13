import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { prettier, typescript } from '../eslint.shared.mjs';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  ...typescript(import.meta.dirname),
  {
    rules: {
      // images come from the API's /files (already resized on upload) or are tiny SVGs; next/image adds nothing there
      '@next/next/no-img-element': 'off',
    },
  },
  globalIgnores(['src/lib/api-contract.gen.ts', 'src/lib/api-responses.gen.ts', '.next/**', '.next-*/**', 'out/**', 'build/**', 'next-env.d.ts']),
  prettier,
]);
