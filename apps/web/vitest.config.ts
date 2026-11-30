import path from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/**
 * Dedicated test config: the app's `vite.config.ts` wires up TanStack Start +
 * Nitro (SSR) plugins that are unnecessary — and heavy — for component tests.
 * Here we only need the React plugin, a jsdom environment, and the `#/` / `@/`
 * path aliases the source uses.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^@\//,
        replacement: path.resolve(import.meta.dirname, 'src') + '/',
      },
      {
        find: /^#\//,
        replacement: path.resolve(import.meta.dirname, 'src') + '/',
      },
    ],
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'plugins/**/*.test.ts'],
    // A test that opens a sheet and types into it takes 1 to 2 s here but
    // 3 to 5 s on CI, where `turbo test` runs the API, MCP and Storybook
    // (Chromium, #651) suites beside this one on the same runner: the 5 s
    // default failed unrelated PRs (#653, #654, #671). The tests mock every
    // request, so the extra time is CPU only; 15 s still stops a hang.
    testTimeout: 15_000,
  },
})
