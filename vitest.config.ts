import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.ts'],
    setupFiles: [],
    pool: 'forks', // isolamento por arquivo (importante para testes de DB)
    poolOptions: { forks: { singleFork: false } },
  },
  resolve: { alias: { '@': resolve(__dirname, '.') } },
});
