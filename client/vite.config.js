import { fileURLToPath, URL } from 'node:url';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:4000';

/**
 * Preload the UI font (IBM Plex Sans, latin, 400/500/600) so text renders in it on the
 * first paint instead of swapping a moment later. The files get hashed names at build
 * time, so the tags are added from the finished bundle.
 */
function preloadFonts() {
  const wanted = /ibm-plex-sans-latin-(400|500|600)-normal-[\w-]+\.woff2$/;
  return {
    name: 'tillbook:preload-fonts',
    apply: 'build',
    transformIndexHtml(html, { bundle }) {
      const fonts = Object.keys(bundle ?? {}).filter((file) => wanted.test(file));
      return fonts.map((file) => ({
        tag: 'link',
        attrs: {
          rel: 'preload',
          href: `/${file}`,
          as: 'font',
          type: 'font/woff2',
          crossorigin: '',
        },
        injectTo: 'head',
      }));
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    // React Compiler: automatic memoisation, so no hand-written useMemo/useCallback.
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    preloadFonts(),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/socket.io': { target: API_TARGET, ws: true, changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/socket.io': { target: API_TARGET, ws: true, changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
});
