import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://lcod.uk',
  trailingSlash: 'always',
  prefetch: true,
  build: {
    inlineStylesheets: 'always',
  },
  experimental: {
    clientPrerender: true,
  },
  redirects: {
    '/links': '/wall/',
    '/posts/minimalStrengthLoggingHonoD1': '/posts/minimalstrengthlogginghonod1/',
  },
  integrations: [sitemap({
    filter: (page) => new URL(page).pathname !== '/meme/',
  })],
  session: false,
  // All current images belong to static pages: resize once at build time.
  adapter: cloudflare({ imageService: 'compile' }),
});
