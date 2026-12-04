// Builds CareerOS for a Claude artifact: one script (app.js) and one stylesheet (app.css).
// scripts/build-artifact.mjs writes the small page that loads them.
// pdf.js, mammoth, docx, pdf-lib and the two typefaces are bundled in, so nothing loads from another host (#61).
// With codeSplitting off, each import() in src/libs.ts becomes a wrapper that runs the library only on first use, and
// the pdf.js worker is imported with ?raw, so it is a string here and becomes a Web Worker through a Blob URL (#314).
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __RELEASE__: 'true', __CHAT__: 'true' },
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
