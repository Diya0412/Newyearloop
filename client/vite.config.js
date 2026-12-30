import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

export default defineConfig(({ mode }) => {
  // Use the same PORT as the server, so you only change it in server/.env
  const env = loadEnv(mode, fileURLToPath(new URL('../server', import.meta.url)), '');
  const target = `http://127.0.0.1:${env.PORT || 5000}`;
  return {
    plugins: [react()],
    server: { proxy: { '/api': {
      target,
      configure: proxy => proxy.on('error', (err, req, res) => {
        if (res.headersSent) return;
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error:
          `The server is not answering at ${target}. Run "npm run dev" in the server folder and read its terminal.` }));
      }),
    } } },
  };
});
