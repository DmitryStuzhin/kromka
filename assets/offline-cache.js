(() => {
  const stores = {
    crest: { name: 'kromka-offline-crests-v1', limit: 24 },
    portrait: { name: 'kromka-offline-portraits-v1', limit: 192 },
    detail: { name: 'kromka-offline-details-v1', limit: 32 }
  };
  const day = 86_400_000;
  const storedAt = 'X-Kromka-Saved-At';

  function installOfflineCache(api) {
    let generation = 0;
    let writes = Promise.resolve();
    const pending = new Map();
    const retryAt = new Map();
    const clearRetry = () => retryAt.clear();
    window.addEventListener('online', clearRetry);

    function mediaOf(value, identity) {
      try {
        const url = new URL(value, api);
        if (url.origin !== api || url.username || url.password || url.search || url.hash) return null;
        const kind = /^\/api\/club-crests\/[a-z\d_-]+\.(?:png|jpe?g|webp)$/i.test(url.pathname) ? 'crest' :
          /^\/api\/player-portraits\/[a-z\d-]{1,100}\/[a-z\d]{8}$/i.test(url.pathname) ? 'portrait' : '';
        if (!kind) return null;
        const key = /^[a-z\d_/-]{1,140}$/i.test(identity || '') ?
          new URL('/saved-media/' + encodeURIComponent(identity), api).href : url.href;
        return { kind, key, url: url.href };
      } catch { return null; }
    }

    async function read(kind, key) {
      try { return await (await caches.open(stores[kind].name)).match(key); }
      catch { return undefined; }
    }

    function save(kind, key, response, version) {
      writes = writes.then(async () => {
        if (generation !== version) return;
        const { name, limit } = stores[kind];
        const cache = await caches.open(name);
        await cache.put(key, response);
        const keys = await cache.keys();
        const overflow = keys.length - limit;
        if (overflow > 0) await Promise.all(keys.filter(request => request.url !== key).slice(0, overflow).map(request => cache.delete(request)));
      }).catch(() => { /* Storage can be full or disabled. */ });
      return writes;
    }

    function downloadImage(media) {
      if (!navigator.onLine || (retryAt.get(media.url) || 0) > Date.now()) return Promise.resolve(null);
      if (pending.has(media.url)) return pending.get(media.url);
      const version = generation;
      const request = (async () => {
        try {
          const response = await fetch(media.url, { credentials: 'omit', redirect: 'error', signal: globalThis.AbortSignal?.timeout?.(8000) });
          const type = response.headers.get('Content-Type')?.split(';')[0];
          if (!response.ok || !/^image\/(?:png|jpeg|webp|gif|avif)$/i.test(type || '')) throw new Error('Image unavailable');
          const blob = await response.blob();
          if (!blob.size || blob.size > 512 * 1024) throw new Error('Invalid image size');
          // Check decoding before replacing a usable image in the offline cache.
          const validationUrl = URL.createObjectURL(blob);
          try {
            const image = new Image();
            image.src = validationUrl;
            await image.decode();
          } finally { URL.revokeObjectURL(validationUrl); }
          return blob;
        } catch {
          if (version === generation) {
            if (retryAt.size >= 256) retryAt.delete(retryAt.keys().next().value);
            retryAt.set(media.url, Date.now() + 60_000);
          }
          return null;
        }
      })().finally(() => pending.delete(media.url));
      pending.set(media.url, request);
      return request;
    }

    async function loadImage(media, background = false) {
      const version = generation;
      const cached = await read(media.kind, media.key);
      const ttl = media.kind === 'crest' ? 7 * day : 30 * day;
      const fetchAndSave = async () => {
        const blob = await downloadImage(media);
        if (blob) void save(media.kind, media.key, new Response(blob, { headers: {
          'Content-Type': blob.type, [storedAt]: String(Date.now()), 'X-Kromka-Source': media.url
        } }), version);
        return blob;
      };
      if (!cached) return fetchAndSave();
      const sameSource = cached.headers.get('X-Kromka-Source') === media.url;
      if (!sameSource || (background && Date.now() - Number(cached.headers.get(storedAt)) > ttl)) {
        const refresh = fetchAndSave();
        if (background) await refresh;
      }
      return cached.blob();
    }

    const queue = new Map();
    let workers = 0;
    function warmImages(images) {
      for (const [url, identity] of images) {
        const media = mediaOf(url, identity);
        if (media) queue.set(media.key, media);
      }
      while (workers < 2 && queue.size) {
        workers++;
        void (async () => {
          while (queue.size) {
            const [key, media] = queue.entries().next().value;
            queue.delete(key);
            await loadImage(media, true).catch(() => {});
          }
        })().finally(() => { workers--; });
      }
    }

    async function display(img) {
      const media = mediaOf(img.dataset.kromkaMedia, img.dataset.kromkaIdentity);
      if (!media || !img.isConnected) return;
      const blob = await loadImage(media).catch(() => null);
      if (!img.isConnected) return;
      if (!blob) {
        img.dispatchEvent(new Event('error'));
        return;
      }
      const source = URL.createObjectURL(blob);
      const release = () => URL.revokeObjectURL(source);
      img.addEventListener('load', release, { once: true });
      img.addEventListener('error', release, { once: true });
      img.src = source;
    }
    const selector = 'img[data-kromka-media]';
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        void display(entry.target);
      }
    }, { rootMargin: '160px' });
    const observeImages = node => {
      if (node.matches?.(selector)) observer.observe(node);
      node.querySelectorAll?.(selector).forEach(img => observer.observe(img));
    };
    new MutationObserver(records => records.forEach(record => {
      record.addedNodes.forEach(observeImages);
      record.removedNodes.forEach(node => {
        if (node.matches?.(selector)) observer.unobserve(node);
        node.querySelectorAll?.(selector).forEach(img => observer.unobserve(img));
      });
    })).observe(document.documentElement, { subtree: true, childList: true });
    observeImages(document);

    return {
      attributes(url, identity = '') {
        const media = mediaOf(url, identity);
        return media ? { source: 'data-kromka-media', identity } : { source: 'src', identity: '' };
      },
      warmImages,
      async readDetail(path) {
        const response = await read('detail', new URL(path, api).href);
        if (!response) return null;
        try { return { payload: await response.json(), at: Number(response.headers.get(storedAt)) }; }
        catch { return null; }
      },
      saveDetail(path, payload) {
        const json = JSON.stringify(payload);
        if (json.length <= 256 * 1024) {
          return save('detail', new URL(path, api).href, new Response(json, { headers: {
            'Content-Type': 'application/json', [storedAt]: String(Date.now())
          } }), generation);
        }
      },
      async clear() {
        generation++;
        clearRetry();
        queue.clear();
        await writes;
        await Promise.all(Object.values(stores).map(store => caches.delete(store.name)));
      }
    };
  }

  if (window.isSecureContext && 'caches' in window && 'IntersectionObserver' in window) {
    const api = new URL(window.kromkaApiUrl?.('/') || '/', location.href).origin;
    window.kromkaOfflineCache = installOfflineCache(api);
  }
})();
