import { defineConfig } from 'vitest/config'
import wasm from 'vite-plugin-wasm'

export default defineConfig({
  plugins: [wasm()],
  test: {
    include: ['test/**/*.test.ts'],
    // WASM scans are CPU-bound; running the suites concurrently causes flaky timeouts.
    fileParallelism: false,
  },
})
