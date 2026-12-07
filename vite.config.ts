import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the site from /<repo-name>/. A relative base ('./')
// makes every built asset path relative, so the same build works under any
// repository name, a user/organization page, or a custom domain.
// Override with BASE_PATH=/my-repo/ if you ever need an absolute base.
export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  plugins: [react()],
})
