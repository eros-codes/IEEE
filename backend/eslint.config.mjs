import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import { prettier, typescript } from '../eslint.shared.mjs';

export default defineConfig([
  globalIgnores(['dist/**', 'src/generated/**', 'coverage/**']),
  ...typescript(import.meta.dirname),
  { languageOptions: { globals: { ...globals.node } } },
  {
    files: ['src/**/*.ts'],
    rules: {
      // Nest's DI reads constructor parameter types at runtime: an `import type` there breaks injection
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
  {
    // these controllers were made HTTP-only; keep them that way (the other modules follow in the next phase)
    files: ['src/events/*.controller.ts', 'src/elections/*.controller.ts', 'src/users/me.controller.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[object.type='ThisExpression'][property.name='prisma']", message: 'Put queries and rules in a service; the controller should only route.' },
      ],
    },
  },
  { files: ['test/**/*.ts'], languageOptions: { globals: { ...globals.jest } }, rules: { 'no-console': 'off' } },
  { files: ['scripts/**', 'prisma/**', 'test/**/*.js'], rules: { 'no-console': 'off', '@typescript-eslint/no-require-imports': 'off' } },
  prettier,
]);
