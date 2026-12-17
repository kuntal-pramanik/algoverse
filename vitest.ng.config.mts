import { defineConfig } from 'vitest/config';

/**
 * Extra Vitest settings for `ng test` (@angular/build:unit-test reads this via `runnerConfig`;
 * the builder supplies everything else). Component specs that render many cards or compile
 * large templates can exceed Vitest's 5 s default when the machine is busy (CI, dev server),
 * so use the same generous limits as `vitest.config.mts`.
 */
export default defineConfig({
  test: {
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
