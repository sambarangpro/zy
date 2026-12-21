import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme, currentTheme, syncThemeFromCloud } from '@/lib/theme'

// Tema dipasang sebelum halaman digambar, supaya tidak berkedip dari hitam ke oranye.
applyTheme(currentTheme())
// Lalu samakan dengan tema di database (bila diubah dari perangkat lain)
void syncThemeFromCloud()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Mode offline hanya untuk situs yang sudah dipublikasikan.
// Saat pengembangan, service worker lama dilepas agar tidak menampilkan versi basi.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
    })
  } else {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()))
  }
}
