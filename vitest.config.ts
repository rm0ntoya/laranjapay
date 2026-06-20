import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'app/**/*.test.ts'],
    setupFiles: [],
    pool: 'forks', // isolamento por arquivo (importante para testes de DB)
    fileParallelism: false, // arquivos compartilham o mesmo banco de teste; truncateAll() de um arquivo não pode correr durante o teste de outro
  },
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
});
