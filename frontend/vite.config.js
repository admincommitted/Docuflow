import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:5100'
  const proxy = { '/api': { target: apiTarget, changeOrigin: true } }
  // host: true opens the app to other PCs / phones on the same network (http://<this-pc-ip>:5180).
  // Opening it on a domain name (e.g. a tunnel) needs that name in VITE_ALLOWED_HOSTS, comma separated.
  const network = {
    port: Number(env.VITE_DEV_PORT) || 5180,
    strictPort: true,
    host: true,
    allowedHosts: (env.VITE_ALLOWED_HOSTS || '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
    proxy,
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [{ find: /^@\//, replacement: fileURLToPath(new URL('./src/', import.meta.url)) }],
    },
    // Chrome 109 / Edge 109 are the last on Windows 7 (office PCs): the built code must still run there
    build: { target: ['chrome109', 'edge109', 'firefox115', 'safari15'], cssTarget: ['chrome109', 'edge109', 'firefox115', 'safari15'] },
    server: network,
    // "vite preview" only to check a build by hand; on the office PC the backend serves dist/ itself
    preview: network,
  }
})
