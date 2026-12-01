import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // The start-up file is React + the Supabase connection (~145 KB compressed), which the
    // app needs immediately. The big chart library is already loaded separately (Home.tsx).
    chunkSizeWarningLimit: 600,
  },
})
