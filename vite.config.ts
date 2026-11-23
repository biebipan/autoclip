import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** 静态预览本地没有后端：诚实返回 unavailable，避免 404 污染浏览器控制台。
 *  真实部署由后端接管 /api/health，此中间件仅在 vite preview 生效。 */
function previewHealth(): Plugin {
  return {
    name: 'preview-health-shim',
    configurePreviewServer(server) {
      server.middlewares.use('/api/health', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ status: 'unavailable', engine: 'autoclip', version: null, note: '静态预览本地无后端' }));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), previewHealth()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    host: '0.0.0.0',
    // 静态预览无后端：显式禁用 server.proxy 的继承，避免 /api/health 代理报错污染控制台
    proxy: {},
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
