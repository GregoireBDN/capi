import { defineConfig } from 'vitest/config'
import { resolveTestDatabaseUrl } from './vitest.test-database'

// Integration specs run against a dedicated database, never the app's
// (see vitest.test-database.ts).
const testDatabaseUrl = resolveTestDatabaseUrl()

/**
 * The isolation suite (#558) holds one transaction for its whole run, with
 * the demo's global prices uncommitted in it: other specs writing the same
 * prices would wait for it, so it runs alone, after them.
 */
const ALONE = ['src/app.isolation.spec.ts']

/**
 * Specs of requests at the same moment (#1748) commit their rows, so that two
 * transactions see them: alone too, last, one file at a time, and they delete
 * what they wrote (the instance's claim: `vitest.races-setup.ts`).
 */
const RACES = ['src/**/*.race.spec.ts']

const shared = {
  globals: true,
  environment: 'node',
  // Specs sign in users without a second factor; the #566 specs turn it on.
  env: { DATABASE_URL: testDatabaseUrl, SECOND_FACTOR_REQUIRED: 'false' },
  // Database specs take well under a second alone, but in CI they share the
  // runner with the web and Storybook tests whenever a PR touches apps/web
  // (turbo runs them at once): Postgres then answers slowly enough to pass
  // vitest's 5 s default now and then, a different spec each time (#877).
  testTimeout: 30_000,
  hookTimeout: 30_000,
} as const

export default defineConfig({
  test: {
    globalSetup: ['./vitest.test-database.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/*.module.ts', 'src/main.ts'],
    },
    projects: [
      {
        test: {
          ...shared,
          name: 'api',
          include: ['src/**/*.spec.ts'],
          exclude: [...ALONE, ...RACES],
          sequence: { groupOrder: 0 },
        },
      },
      {
        test: {
          ...shared,
          name: 'isolation',
          include: ALONE,
          sequence: { groupOrder: 1 },
        },
      },
      {
        test: {
          ...shared,
          name: 'races',
          include: RACES,
          setupFiles: ['./vitest.races-setup.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
})
