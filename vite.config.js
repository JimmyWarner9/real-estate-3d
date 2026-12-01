import { defineConfig } from 'vite';

// GitHub Pages serves the project at /real-estate-3d/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/real-estate-3d/' : '/',
});
