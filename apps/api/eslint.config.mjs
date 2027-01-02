// @ts-check
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'eslint.config.mjs', 'drizzle.config.ts'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      // Allow intentionally-unused identifiers prefixed with `_` (e.g. mock
      // signatures that must match a library's parameter list).
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  // ADR 0013 § 1 (#980): a switch hides, never recomputes. The modules'
  // switches are read at the edges only (`src/modules/`, the request scope,
  // the data export, the notifications' sender); a service that computes a figure never reads them.
  {
    files: ['src/**/*.ts'],
    ignores: [
      'src/modules/**',
      'src/database/**',
      'src/data-export/**',
      // Edges too: a kind of a switched-off module is not sent (#982), its
      // kind of account not opened, its wallets not synced away (#983), its
      // to-dos not listed (#984).
      'src/notifications/notifications.service.ts',
      'src/dashboard/todos/todos.service.ts',
      'src/accounts/accounts.controller.ts',
      // … no dividend proposed on a kind of account switched off (#1658).
      'src/positions/dividend-proposals.service.ts',
      'src/crypto/wallet-sync/wallet-sync.service.ts',
      // … and its questions not answered (#1667).
      'src/assistant/assistant.service.ts',
      'src/**/*.spec.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '#/database/schema/user-modules.schema',
                '#/database/request-scope/module-switches',
              ],
              message:
                'Switches are read at the edges only (ADR 0013 § 1): use `@RequiresModule`.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "Identifier[name='userModulesTable']",
          message:
            'Switches are read at the edges only (ADR 0013 § 1): use `@RequiresModule`.',
        },
      ],
    },
  },
)
