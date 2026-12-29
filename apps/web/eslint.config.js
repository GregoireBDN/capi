//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  ...tanstackConfig,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'pnpm/json-enforce-catalog': 'off',
      // A toast is a few words, never a sentence (#1628,
      // docs/domain/three-versions.md#toasts-1628).
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.object.name='toast'] Literal[value=/[^.]\\.$/]",
          message:
            'A toast has no full stop: a few words, one thought (#1628).',
        },
        {
          // 30 letters hold on the smallest phone; more needs its cut.
          selector:
            "CallExpression[callee.object.name='toast'] Literal[value=/^(?!.*( · | : |, )).{31,}$/]",
          message:
            'Too long for one line: shorter, or cut by « · », « : » or a comma (#1628).',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/toast.ts', 'src/**/*.test.{ts,tsx}'],
    rules: {
      // `toast` of `#/lib/toast` cuts a long text in its two lines (#1628).
      'no-restricted-imports': ['error', { paths: ['sonner'] }],
    },
  },
  {
    ignores: [
      'eslint.config.js',
      'prettier.config.js',
      // Build output and generated code — not authored by hand.
      '.output/**',
      '.nitro/**',
      'dist/**',
      'src/api/**',
      'src/routeTree.gen.ts',
    ],
  },
]
