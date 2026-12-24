import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import crypto from 'crypto'
import path from 'path'
import { fileURLToPath } from 'url'
import { CLOUD_KEY, CLOUD_URL } from './src/config/cloud.ts'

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
              // Foto katalog model & varian yang baru diunggah (data URL) -> file di public/catalog/
              let changed = false
              for (const m of Array.isArray(parsed) ? parsed : []) {
                if (!Array.isArray(m?.catalogPhotos)) continue
                m.catalogPhotos = m.catalogPhotos.map((p: any) => {
                  const hit = /^data:image\/(webp|jpeg|png);base64,(.+)$/.exec(p?.src ?? '')
                  if (!hit) return p
                  const dir = path.resolve(__dirname, 'public', 'catalog')
                  fs.mkdirSync(dir, { recursive: true })
                  const id = String(m.id).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'produk'
                  // Nama dari isi foto: simpan ulang foto yang sama tidak membuat file kembar
                  const hash = crypto.createHash('md5').update(hit[2]).digest('hex').slice(0, 10)
                  const name = `${id}-${hash}.${hit[1] === 'jpeg' ? 'jpg' : hit[1]}`
                  fs.writeFileSync(path.join(dir, name), Buffer.from(hit[2], 'base64'))
                  changed = true
                  return { ...p, src: `/catalog/${name}` }
                })
              }
              const out = changed ? JSON.stringify(parsed) : body
              fs.writeFileSync(DB_FILE, out, 'utf-8')
              const publicDb = path.resolve(__dirname, 'public', 'mockups-db.json')
              fs.writeFileSync(publicDb, out, 'utf-8')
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

      // Portofolio dari Dasbor Admin -> public/portfolio-db.json + foto di public/portfolio/ (ikut terbit setelah commit).
      // Foto baru datang sebagai data URL; ditulis jadi file, di data diganti path-nya.
      server.middlewares.use('/api/portfolio', (req: any, res: any) => {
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
            const items = JSON.parse(body)
            if (!Array.isArray(items)) throw new Error('Data portofolio tidak sah')
            const dir = path.resolve(__dirname, 'public', 'portfolio')
            fs.mkdirSync(dir, { recursive: true })
            const safe = (v: string) => String(v).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'item'
            for (const item of items) {
              const stamp = Date.now().toString(36)
              let n = 0
              // Foto pesanan, gambar desainnya, dan logo di dalam desainnya
              const stored = (value: any): any => {
                if (Array.isArray(value)) return value.map(stored)
                if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stored(v)]))
                const m = typeof value === 'string' && /^data:image\/(webp|jpeg|png);base64,(.+)$/.exec(value)
                if (!m) return value
                const name = `${safe(item.id)}-${stamp}-${n++}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`
                fs.writeFileSync(path.join(dir, name), Buffer.from(m[2], 'base64'))
                return `/portfolio/${name}`
              }
              item.photos = stored(Array.isArray(item.photos) ? item.photos : [])
              item.designShots = stored(item.designShots)
              item.design = stored(item.design)
            }
            fs.writeFileSync(path.resolve(__dirname, 'public', 'portfolio-db.json'), JSON.stringify(items, null, 2) + '\n', 'utf-8')
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ success: true, items }))
          } catch (err: any) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: err.message }))
          }
        })
      })

      // Setelan situs (tema, volume rak) dari Dasbor Admin -> src/config/site.json (ikut terbit setelah commit).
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
            if (!(parsed.volume >= 0 && parsed.volume <= 100)) throw new Error('Volume tidak dikenal')
            const file = path.resolve(__dirname, 'src', 'config', 'site.json')
            fs.writeFileSync(file, JSON.stringify({ theme: parsed.theme, volume: Math.round(parsed.volume) }, null, 2) + '\n', 'utf-8')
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

/**
 * Saat situs diterbitkan: tulis ulang file cadangan (mockups-db.json, portfolio-db.json) dari database, supaya
 * pengunjung yang tidak bisa menjangkau database tetap melihat produk & harga yang benar. Bila database tidak
 * terjangkau saat menerbitkan, file yang ada di repo dipakai apa adanya.
 */
function cloudBackupPlugin() {
  let root = __dirname
  let outDir = 'dist'
  return {
    name: 'cloud-backup',
    apply: 'build' as const,
    configResolved(config: { root: string; build: { outDir: string } }) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      try {
        const res = await fetch(`${CLOUD_URL}/rest/v1/site_data?select=key,value&key=in.("mockups","portfolio")`, {
          headers: { apikey: CLOUD_KEY },
          signal: AbortSignal.timeout(10_000),
        })
        if (!res.ok) throw new Error(`database menjawab ${res.status}`)
        const rows = (await res.json()) as { key: string; value: unknown }[]
        for (const { key, value } of rows) {
          if (!Array.isArray(value) || !value.length || !value.every((v) => v && typeof v.id === 'string')) continue
          if (key === 'mockups')
            for (const m of value)
              for (const [field, side] of [['hangerFrontImg', 'front'], ['hangerSideImg', 'side'], ['hangerBackImg', 'back']]) {
                // Foto unggahan ada di Supabase juga; pakai foto bawaan produk itu bila ada, agar rak tetap berisi
                const own = `/showrooms/${m.id}_${side}_hanger.webp`
                if (String(m[field] ?? '').startsWith(CLOUD_URL) && fs.existsSync(path.join(root, 'public', own))) m[field] = own
              }
          fs.writeFileSync(path.join(outDir, `${key}-db.json`), JSON.stringify(value), 'utf-8')
          console.log(`cadangan ${key}-db.json: ${value.length} isian dari database`)
        }
      } catch (err) {
        console.warn(`Data cadangan tidak diperbarui, memakai file di repo (${(err as Error).message})`)
      }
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
      ignored: ['**/mockups-db.json', '**/mockups-db.json/**', '**/.user_uploaded/**', '**/portfolio-db.json'],
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    mockupPersistencePlugin(),
    cloudBackupPlugin(),
  ],
})
