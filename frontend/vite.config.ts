import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// The app is React only: there is no index.html on disk. Vite still needs a page to boot from,
// so this plugin serves the mount point in dev and feeds it to the build as a virtual entry.
const SHELL = `<!doctype html>
<html lang="te">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>సురక్ష సాథి</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`

function reactEntry(): Plugin {
  let entry = ''
  return {
    name: 'react-entry',
    enforce: 'pre',
    configResolved(config) {
      entry = resolve(config.root, 'index.html')
    },
    resolveId: (id) => (resolve(id) === entry ? entry : null),
    load: (id) => (id === entry ? SHELL : null),
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0]
        if (req.method !== 'GET' || (path !== '/' && path !== '/index.html')) return next()
        res.setHeader('Content-Type', 'text/html')
        res.end(await server.transformIndexHtml(req.url!, SHELL))
      })
    },
  }
}

export default defineConfig({
  plugins: [reactEntry(), react()],
  build: { rollupOptions: { input: 'index.html' } },
  server: {
    host: '127.0.0.1',
    port: 5192,
    strictPort: true,
    // backend (FastAPI on :8787): keeps the browser same-origin, so no CORS and no key in the browser.
    proxy: { '/live': 'http://127.0.0.1:8787', '/api': 'http://127.0.0.1:8787' },
  },
})
