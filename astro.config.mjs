// @ts-check
import { defineConfig } from 'astro/config';
import icon from 'astro-icon';
import sitemap from '@astrojs/sitemap';
import compressor from 'astro-compressor';
import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  site: 'https://bartabacchichantilly.it',
  // Il sito resta statico; solo le pagine con `export const prerender = false`
  // (ordini dal tavolo, /comanda, /cassa, /api) girano sul server Node.
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  // Dietro il proxy di Coolify l'Origin non coincide con l'URL interno:
  // la protezione CSRF è data dal cookie staff SameSite=Strict.
  security: { checkOrigin: false },
  compressHTML: true,
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'viewport',
  },
  build: {
    inlineStylesheets: 'auto',
    assets: '_astro',
  },
  vite: {
    build: {
      cssMinify: 'lightningcss',
      minify: 'terser',
    },
  },
  integrations: [
    icon({
      include: {
        mdi: ['*'],
      },
    }),
    sitemap({
      filter: (page) => !/\/(comanda|cassa|staff|ordina|account)\b/.test(page),
    }),
    compressor({ gzip: true, brotli: true }),
  ],
});
