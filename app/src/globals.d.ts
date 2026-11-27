declare const __APP_VERSION__: string

// pdf.js ships types only for its package root; the build files share the same API.
declare module 'pdfjs-dist/build/pdf.mjs' {
  export * from 'pdfjs-dist'
}
declare module 'pdfjs-dist/build/pdf.worker.mjs'

interface Window {
  /** Answers for the local runtime, set before the app starts by the browser tests. Ignored in the Claude app. */
  __CAREEROS_SEED__?: unknown
}
