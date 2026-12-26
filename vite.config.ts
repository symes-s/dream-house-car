import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import { devServer } from './tools/dev-plugin.ts';

export default defineConfig(({ mode }) => {
  // Let the Design Studio see ANTHROPIC_* / DEEPSEEK_* / STUDIO_* from .env.local (never sent to the browser).
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ['ANTHROPIC_', 'DEEPSEEK_', 'STUDIO_']))) process.env[k] ??= v;

  return {
    resolve: { alias: { '@content': resolve(import.meta.dirname, 'content') } },
    plugins: [devServer()],
    build: {
      rollupOptions: {
        input: {
          game: resolve(import.meta.dirname, 'index.html'),
          studio: resolve(import.meta.dirname, 'studio.html'),
          avatar: resolve(import.meta.dirname, 'avatar.html'),
        },
      },
    },
  };
});
