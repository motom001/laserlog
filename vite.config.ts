/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// Relative base so the build works at https://laserlog.de/, under any sub-path and anywhere else.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
