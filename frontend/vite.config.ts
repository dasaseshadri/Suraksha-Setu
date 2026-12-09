import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5192,
    strictPort: true,
    // backend (FastAPI on :8787): keeps the browser same-origin, so no CORS and no key in the browser.
    proxy: { '/live': 'http://127.0.0.1:8787' },
  },
})
