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
  server: {
    proxy: {
      "/local-rekha-api": {
        target: `http://127.0.0.1:${process.env.REKHA_LOCAL_API_PORT || "8000"}`,
        rewrite: path => path.replace(/^\/local-rekha-api/, "/api"),
      },
    },
  },
})

