import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DB_FILE = path.resolve(__dirname, 'mockups-db.json')

function mockupPersistencePlugin() {
  return {
    name: 'mockup-persistence',
    configureServer(server: any) {
      server.middlewares.use('/api/mockups', (req: any, res: any) => {
        if (req.method === 'GET') {
          if (fs.existsSync(DB_FILE)) {
            try {
              const data = fs.readFileSync(DB_FILE, 'utf-8')
              res.setHeader('Content-Type', 'application/json')
              res.end(data)
              return
            } catch (err: any) {
              console.error('Error reading mockups-db.json', err)
            }
          }
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify([]))
        } else if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk: any) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body)
              fs.writeFileSync(DB_FILE, body, 'utf-8')
              const publicDb = path.resolve(__dirname, 'public', 'mockups-db.json')
              fs.writeFileSync(publicDb, body, 'utf-8')
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true, count: Array.isArray(parsed) ? parsed.length : 1 }))
            } catch (err: any) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ error: err.message }))
            }
          })
        } else {
          res.statusCode = 405
          res.end('Method Not Allowed')
        }
      })

      // Setelan situs (tema) dari Dasbor Admin -> src/config/site.json (ikut terbit setelah commit).
      server.middlewares.use('/api/site', (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end('Method Not Allowed')
          return
        }
        let body = ''
        req.on('data', (chunk: any) => {
          body += chunk
        })
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body)
            if (!['monokrom', 'oranye'].includes(parsed?.theme)) throw new Error('Tema tidak dikenal')
            const file = path.resolve(__dirname, 'src', 'config', 'site.json')
            fs.writeFileSync(file, JSON.stringify({ theme: parsed.theme }, null, 2) + '\n', 'utf-8')
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: true }))
          } catch (err: any) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: err.message }))
          }
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    watch: {
      ignored: ['**/mockups-db.json', '**/mockups-db.json/**', '**/.user_uploaded/**'],
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    mockupPersistencePlugin(),
  ],
})
