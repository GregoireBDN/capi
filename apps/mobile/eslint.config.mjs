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
            'CallExpression[callee.name=/^toast(Failed)?$/] Literal[value=/[^.]\\.$/]',
          message:
            'A toast has no full stop: a few words, one thought (#1628).',
        },
        {
          // 30 letters hold on the smallest phone; more needs its cut.
          selector:
            'CallExpression[callee.name=/^toast(Failed)?$/] Literal[value=/^(?!.*( · | : |, )).{31,}$/]',
          message:
            'Too long for one line: shorter, or cut by « · », « : » or a comma (#1628).',
        },
        {
          // It ignores their order and puts the last drawn on top: the lock
          // hid the opening (docs/domain/mobile/opening.md).
          selector:
            'JSXElement[openingElement.name.name="FullWindowOverlay"] > :matches(JSXElement, JSXExpressionContainer) ~ :matches(JSXElement, JSXExpressionContainer)',
          message:
            'One view inside a FullWindowOverlay, which holds the others in order.',
        },
      ],
    },
  },
  {
    ignores: [
      'eslint.config.mjs',
      // Expo's own files and generated code, not authored by hand.
      '.expo/**',
      'dist/**',
      'src/api/**',
    ],
  },
]
