import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const configured = loadEnv(mode, root).VITE_API_URL?.trim();
  const apiUrl = (configured || '/api/v1').replace(/\/+$/, '');
  const relative = apiUrl.startsWith('/') && !apiUrl.startsWith('//');
  const parsed = URL.canParse(
    apiUrl,
    relative ? 'https://campushr.invalid' : undefined,
  )
    ? new URL(apiUrl, relative ? 'https://campushr.invalid' : undefined)
    : null;
  if (
    !parsed ||
    !['http:', 'https:'].includes(parsed.protocol) ||
    (relative && parsed.origin !== 'https://campushr.invalid') ||
    /[\\?#\s]/.test(apiUrl) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error(
      'VITE_API_URL must be an HTTP(S) URL or a same-origin path.',
    );
  }
  return {
    plugins: [react(), tailwindcss()],
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl) },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('recharts') || id.includes('d3-')) return 'charts';
            if (id.includes('framer-motion') || id.includes('motion-dom'))
              return 'motion';
            if (id.includes('radix-ui') || id.includes('@radix-ui'))
              return 'radix';
            if (id.includes('@tanstack/')) return 'query';
            return undefined;
          },
        },
      },
    },
    server: { port: 5173, strictPort: true },
  };
});
