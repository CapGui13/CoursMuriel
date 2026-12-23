---
layout: null
permalink: /service-worker.js
---
// Publication réseau d'abord ; ressources du cours préchargées pour le hors-ligne.
// Le build Pages existant génère ce nom pour chaque révision publiée.
{% assign revision = site.github.build_revision -%}
{% if revision == nil or revision == empty -%}
  {% assign revision = site.time | date: '%s' -%}
{% endif -%}
const CACHE = 'coursmuriel-v{{ revision }}';
const BASE = new URL(self.registration.scope);
const abs = path => new URL(path, BASE).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      const catalogueResponse = await fetch(abs('./catalogue.json'), {cache:'reload'});
      if (!catalogueResponse.ok) throw new Error('Catalogue unavailable');
      const catalogue = await catalogueResponse.json();
      if (catalogue.schema !== 2 || !Array.isArray(catalogue.files)) throw new Error('Invalid catalogue');
      const paths = ['./', './index.html', './catalogue.json', './config.json', './manifest.json', './favicon.svg'];
      for (const file of catalogue.files) paths.push(file.download_url);
      for (const image of catalogue.images || []) paths.push(image.url);
      const urls = [...new Set(paths.map(abs))];
      if (urls.some(url => !url.startsWith(BASE.href))) throw new Error('Asset outside course scope');
      // addAll is atomic: a failed install must leave the prior active cache untouched.
      await cache.addAll(urls.map(url => new Request(url, {cache:'reload'})));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('coursmuriel-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(BASE.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok && request.cache !== 'no-store') {
        // A full/disabled runtime cache must not break an otherwise valid online response.
        try { await cache.put(request, response.clone()); } catch {}
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      const url = new URL(request.url);
      if (request.mode === 'navigate' && (url.pathname === BASE.pathname || url.pathname === BASE.pathname + 'index.html')) {
        const shell = await cache.match(abs('./'));
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
