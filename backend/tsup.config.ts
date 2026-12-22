import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  splitting: false,
  // Bundle the workspace-shared package (TypeScript source); keep real npm deps external.
  // esbuild resolves the "@/*" alias from tsconfig paths automatically.
  noExternal: ['@keystone/shared'],
});
