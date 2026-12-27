import path from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * Tests of the app's plain logic (`src/**` without React Native): amounts,
 * days, the draft, the session. The screens are checked on a phone.
 */
export default defineConfig({
  resolve: {
    alias: [
      // The generated client is not there when the tests run in CI.
      {
        find: /^#\/api$/,
        replacement: path.resolve(import.meta.dirname, 'src/test/no-api.ts'),
      },
      {
        find: /^#\//,
        replacement: path.resolve(import.meta.dirname, 'src') + '/',
      },
    ],
  },
  test: { include: ['src/**/*.test.ts'] },
})
