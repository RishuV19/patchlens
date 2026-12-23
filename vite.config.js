import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

async function attachApiMiddleware(server) {
  server.middlewares.use('/api/pr', async (req, res) => {
    const mod = await import('./api/pr.js');
    return mod.default(req, res);
  });
  server.middlewares.use('/api/review', async (req, res) => {
    const mod = await import('./api/review.js');
    return mod.default(req, res);
  });
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'patchlens-api-middleware',
      configureServer(server) {
        return attachApiMiddleware(server);
      },
      configurePreviewServer(server) {
        return attachApiMiddleware(server);
      },
    },
  ],
});
