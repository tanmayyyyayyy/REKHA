import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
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

