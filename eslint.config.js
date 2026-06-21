// Flat ESLint config (ESM). Wires @typescript-eslint and forbids `as any` /
// `@ts-ignore` inside packages/core to keep the load-bearing core strict
// (PITFALLS 11: strict-mode friction must be enforced in CI, not waved away).
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/*.tsbuildinfo'],
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Stricter rules for the pure core: ban `@ts-ignore`/`@ts-nocheck` escape hatches.
    files: ['packages/core/**/*.ts'],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-expect-error': 'allow-with-description',
        },
      ],
    },
  },
];
