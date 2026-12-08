/// <reference types="vitest" />
import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vitest/config';

/**
 * Standalone Vitest config so `npx vitest run` works next to `ng test`.
 * The Analog plugin compiles Angular components (templateUrl / styleUrl / signals)
 * the same way the Angular CLI does; `vitest.setup.ts` boots a zoneless TestBed.
 * (`ng test` uses @angular/build:unit-test and does not read this file.)
 */
export default defineConfig({
  plugins: [angular({ tsconfig: 'tsconfig.spec.json' })],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['vitest.setup.ts'],
    include: ['src/**/*.spec.ts'],
    reporters: ['default'],
    // component specs compile Angular templates on first import; under full parallel load
    // (160 files) that can take a while on slower machines / CI runners
    testTimeout: 60_000,
    hookTimeout: 60_000,
    maxWorkers: '50%',
  },
});
