import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Keep one origin for browsers on laptops, phones, and HTTPS demo tunnels.
const target = process.env.REKHA_API_TARGET || 'http://127.0.0.1:8000'
const proxy = {
  '/api': { target, ws: true },
  '/v1': { target },
}

export default defineConfig({
  server: { proxy },
  preview: { proxy },
  plugins: [react(), tailwindcss()],
})

