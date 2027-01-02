/// <reference types="vitest" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serve o app em /ROUTIG/. Em outro host, defina ROUTIG_BASE.
const base = process.env.ROUTIG_BASE ?? '/ROUTIG/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['brand/routig-logo-original.png', 'brand/apple-touch-icon.png', 'brand/icon-192.png', 'brand/icon-512.png'],
      manifest: {
        name: 'ROUTIG',
        short_name: 'ROUTIG',
        description: 'Your route. Your progress.',
        lang: 'pt-BR',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0F101F',
        theme_color: '#0F101F',
        // Ícone = PNG original aprovado, nos tamanhos que os aparelhos pedem (gerados no CI por scripts/icons.mjs).
        icons: [
          { src: 'brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'brand/routig-logo-original.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' },
        ],
      },
      workbox: {
        // O app inteiro funciona sem internet: o arquivo principal passou do limite de fábrica, de 2 MB.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
        navigateFallback: 'index.html',
        // Avisos que chegam com o app fechado (o robô só manda um código; a frase está no aparelho).
        importScripts: ['push-sw.js'],
        // O mundo 3D não é baixado com o app: só quando alguém abre, com internet.
        globIgnores: ['push-sw.js', '**/ParkPage-*.js', '**/HomePage-*.js', '**/DistrictPage-*.js'],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    // Máquina lenta não pode derrubar teste bom: o padrão de 5 s é curto para as telas.
    testTimeout: 30000,
  },
});
