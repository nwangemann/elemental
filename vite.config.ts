import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { threeCatalogue } from './scripts/three-catalogue.ts';
import { threeShaders } from './scripts/three-shaders.ts';

export default defineConfig({
  plugins: [react(), threeCatalogue(), threeShaders()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
