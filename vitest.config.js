import { defineConfig } from 'vitest/config';
import { blogPlugin } from './scripts/blog-plugin.js';

export default defineConfig({
  plugins: [blogPlugin()],
  test: {
    environment: 'node',
    coverage: {
      reporter: ['text', 'html'],
    },
  },
});
