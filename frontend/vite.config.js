import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Las peticiones a /api se reenvían al API Gateway (kubectl port-forward en el puerto 8000)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})