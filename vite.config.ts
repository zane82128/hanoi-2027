import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pwa } from './pwa.config'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pwa(), {
    name: 'production-content-security-policy',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "base-uri 'none'; object-src 'none'; script-src 'self' https://apis.google.com https://www.gstatic.com",
        },
        injectTo: 'head-prepend',
      }]
    },
  }],
})
