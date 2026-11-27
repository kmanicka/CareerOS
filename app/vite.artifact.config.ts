// Builds CareerOS for a Claude artifact: one script (app.js) and one stylesheet (app.css).
// scripts/build-artifact.mjs writes the small page that loads them.
// pdf.js, mammoth, docx and pdf-lib load from pinned jsDelivr files at run time (src/libs.ts);
// BUNDLE_LIBS=1 bundles them into app.js instead.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import pkg from './package.json' with { type: 'json' }

const bundleLibs = process.env.BUNDLE_LIBS === '1'

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __LIBS_FROM_CDN__: bundleLibs ? 'false' : 'true', __RELEASE__: 'true' },
  build: {
    outDir: resolve(import.meta.dirname, 'out/artifact'),
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    copyPublicDir: false,
    rollupOptions: {
      input: resolve(import.meta.dirname, 'src/main.tsx'),
      preserveEntrySignatures: false,
      output: {
        codeSplitting: false,
        entryFileNames: 'app.js',
        assetFileNames: (a) => (a.names?.some((n) => n.endsWith('.css')) ? 'app.css' : '[name][extname]')
      }
    }
  }
})
