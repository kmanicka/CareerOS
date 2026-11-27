declare const __APP_VERSION__: string

// pdf.js ships types only for its package root; the build files share the same API.
declare module 'pdfjs-dist/build/pdf.mjs' {
  export * from 'pdfjs-dist'
}
declare module 'pdfjs-dist/build/pdf.worker.mjs'
