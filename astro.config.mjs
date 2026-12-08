import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build
export default defineConfig({
  site: 'https://www.chemomer.org',
  // The pre-migration page body is preserved byte-identically; Astro's default
  // HTML compression would collapse whitespace at text/inline-tag boundaries
  // (e.g. the InChIKey block) and change the rendered copy.
  compressHTML: false,
  integrations: [vue(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
