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
      ],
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
