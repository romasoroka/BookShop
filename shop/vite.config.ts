import purgecss from '@fullhuman/postcss-purgecss'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Bootstrap і тема Lux важать пів мегабайта: у збірку йдуть лише класи, що є в коді.
  css: { postcss: { plugins: command === 'build' ? [purgecss({ content: ['index.html', 'src/**/*.tsx'], safelist: ['html', 'body'] })] : [] } },
}))
