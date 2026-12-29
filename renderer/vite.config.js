import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In the finished app, pages may only load files that are inside the app.
const contentRules = {
  name: 'content-rules',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'none'",
    },
    injectTo: 'head-prepend',
  }],
};

export default defineConfig({
  plugins: [react(), contentRules],
  base: './',
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
