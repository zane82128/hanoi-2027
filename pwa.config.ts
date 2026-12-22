import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import type { Plugin } from 'vite'

export function pwa(): Plugin {
  return {
    name: 'travel-planner-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = ['index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
        ...readdirSync('public/images').filter(name => name.endsWith('.webp')).map(name => 'images/' + name),
        ...Object.keys(bundle).filter(name => /\.(js|css)$/.test(name))]
      const revision = createHash('sha256').update(files.join('\n') + Date.now()).digest('hex').slice(0, 16)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const prefix = 'travel-planner-shell:' + self.registration.scope + ':';
const cacheName = prefix + '${revision}';
const urls = ${JSON.stringify(files)}.map(file => new URL(file, self.registration.scope).href);
const indexUrl = urls[0];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(urls.map(url => new Request(url, { cache: new URL(url).pathname.includes('/assets/') ? 'default' : 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (event.request.mode === 'navigate' &&
      (url.pathname === new URL(self.registration.scope).pathname || url.pathname === new URL(indexUrl).pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(indexUrl))));
  } else if (urls.includes(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(event.request)).then(response => response || fetch(event.request)));
  }
});
`,
      })
    },
  }
}
