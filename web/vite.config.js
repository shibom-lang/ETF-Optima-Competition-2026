import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'

// Multi-page app: Vite will bundle all three HTML files as separate entries.
// This ensures dashboard.html and compare.html are included in the production
// build output that Vercel serves.
const __dirname = dirname(fileURLToPath(import.meta.url))

const reports = ['Project-history', 'Codex-evidence', 'Technical-report']

export default defineConfig({
  plugins: [{
    name: 'public-project-reports',
    // Publish only the competition PDFs, keeping docs as the single source.
    generateBundle() {
      for (const name of reports) {
        const source = readFileSync(resolve(__dirname, '../docs', name + '.pdf'))
        this.emitFile({ type: 'asset', fileName: 'reports/' + name + '.pdf', source })
      }
    },
    configureServer(server) {
      for (const name of reports) {
        server.middlewares.use('/reports/' + name + '.pdf', (_, res) => {
          res.setHeader('Content-Type', 'application/pdf')
          res.end(readFileSync(resolve(__dirname, '../docs', name + '.pdf')))
        })
      }
    },
  }],
  build: {
    rollupOptions: {
      input: {
        admin: resolve(__dirname, 'admin.html'),
        main:      resolve(__dirname, 'index.html'),
        dashboard: resolve(__dirname, 'dashboard.html'),
        compare:   resolve(__dirname, 'compare.html'),
      },
    },
  },
})
