import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { icsProxy } from './server/icsProxy.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), icsProxy()],
})
