// Builds CareerOS as one self-contained page for a Claude artifact
// (scripts/build-artifact.mjs inlines the output).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    outDir: resolve(__dirname, 'out/artifact'),
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
      output: { inlineDynamicImports: true }
    }
  }
})
