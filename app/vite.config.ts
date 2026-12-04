import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __RELEASE__: 'false', __CHAT__: 'true' },
  server: { port: 5188, strictPort: true }
})
