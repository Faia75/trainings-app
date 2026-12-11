import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' damit die App auf GitHub Pages unter /trainings-app/ läuft
export default defineConfig({
  base: './',
  plugins: [react()],
})
