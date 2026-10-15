import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { icsProxy } from './server/icsProxy.js'
import { googleSync } from './server/google.js'
import { aiRelay } from './server/ai.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // GOOGLE_* values stay on the local server; only VITE_* reach the page.
  const env = loadEnv(mode, process.cwd(), 'GOOGLE_')
  return {
    plugins: [
      react(),
      icsProxy(),
      googleSync({
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Overrides exist only so the sync can be tested against a fake Google.
        authUrl: env.GOOGLE_AUTH_URL,
        tokenUrl: env.GOOGLE_TOKEN_URL,
        revokeUrl: env.GOOGLE_REVOKE_URL,
        apiBase: env.GOOGLE_API_BASE,
        tokenDir: env.GOOGLE_TOKEN_DIR,
      }),
      aiRelay(),
    ],
    server: {
      // Installer builds (npm run dist) rewrite release/ while dev may be running;
      // watching those locked files crashes the dev server with EBUSY.
      watch: { ignored: ['**/release/**', '**/release-test/**'] },
    },
  }
})
