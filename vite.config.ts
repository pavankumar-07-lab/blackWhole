import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const base = env.VITE_BASE_PATH || './';
  return {
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['logo.svg', 'offline.html', 'icons/*.png'],
      manifest: {
        name: 'Blackwhole',
        short_name: 'Blackwhole',
        description:
          'Free, ad-free, account-free, server-free high-resolution music player.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: './icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Search',
            short_name: 'Search',
            description: 'Search tracks, albums, artists, and radio',
            url: './#/search',
            icons: [{ src: './icons/icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Library',
            short_name: 'Library',
            description: 'Open your local library, playlists, and downloads',
            url: './#/library',
            icons: [{ src: './icons/icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Radio',
            short_name: 'Radio',
            description: 'Listen to live radio stations',
            url: './#/radio',
            icons: [{ src: './icons/icon-192.png', sizes: '192x192' }],
          },
        ],
        share_target: {
          action: './#/share',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [
              {
                name: 'audio',
                accept: ['audio/*', '.flac', '.mp3', '.wav', '.ogg', '.opus', '.m4a'],
              },
            ],
          },
        },
        file_handlers: [
          {
            action: './#/open-files',
            accept: {
              'audio/*': ['.flac', '.wav', '.mp3', '.ogg', '.opus', '.m4a', '.aac', '.alac'],
            },
          },
        ],
        launch_handler: {
          client_mode: ['focus-existing', 'auto'],
        },
      } as Record<string, unknown>,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(coverartarchive\.org|musicbrainz\.org|lrclib\.net)\//i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'blackwhole-metadata-cache',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
          {
            urlPattern:
              /^https:\/\/(archive\.org|api\.jamendo\.com|discoveryprovider\d*\.audius\.co|commons\.wikimedia\.org|.*\.api\.radio-browser\.info)\//i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'blackwhole-api-cache',
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 300,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      buffer: 'buffer/',
    },
  },
  define: {
    global: 'globalThis',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion'],
          dexie: ['dexie'],
        },
      },
    },
  },
  };
});
