// Runs in the page's MAIN world. No extension APIs or messaging here.
(() => {
  'use strict';

  const endpoint = /^https:\/\/(?:(?:www|m)\.youtube\.com|www\.youtube-nocookie\.com|youtubei\.googleapis\.com)\/youtubei\/v1\/(?:player|get_watch|next|reel\/reel_item_watch)\/?(?:\?|$)/i;
  const fields = ['playerAds', 'adPlacements', 'adSlots', 'adBreakHeartbeatParams'];
  const hasAdField = /"(?:playerAds|adPlacements|adSlots|adBreakHeartbeatParams)"\s*:/;

  // Only operate on known player envelopes. Don't walk user content, remove
  // playback checks, touch stream URLs or change the viewer's account flags.
  function clean(data) {
    if (!data || typeof data !== 'object') return false;
    let changed = false;
    for (const item of Array.isArray(data) ? data : [data]) {
      for (const player of [item, item?.playerResponse]) {
        if (!player || typeof player !== 'object') continue;
        for (const field of fields) {
          if (Object.hasOwn(player, field) && Reflect.deleteProperty(player, field)) {
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function filter(value) {
    try {
      if (typeof value !== 'string') {
        clean(value);
      } else if (hasAdField.test(value)) {
        const prefix = value.match(/^\s*\)\]\}'[^\S\n]*\n/)?.[0] ?? '';
        const data = JSON.parse(value.slice(prefix.length));
        if (clean(data)) return prefix + JSON.stringify(data);
      }
    } catch {
      // Non-JSON and unknown response shapes must still reach the player.
    }
    return value;
  }

  // The first watch page usually embeds this object directly in the HTML.
  const key = 'ytInitialPlayerResponse';
  const current = Object.getOwnPropertyDescriptor(window, key);
  if (!current || (current.configurable && current.writable)) {
    let value = filter(current?.value);
    Object.defineProperty(window, key, {
      configurable: true,
      enumerable: true,
      get: () => value,
      set: next => { value = filter(next); }
    });
  } else if (current.value) {
    filter(current.value);
  }

  // Later navigations reuse the page. Filter at read time to keep the
  // original Response, headers, clone semantics and rejected promises.
  for (const method of ['json', 'text']) {
    const original = Response.prototype[method];
    if (typeof original !== 'function') continue;
    Response.prototype[method] = function (...args) {
      const result = Reflect.apply(original, this, args);
      return this.ok && endpoint.test(this.url) ? result.then(filter) : result;
    };
  }

  const xhr = XMLHttpRequest.prototype;
  const cache = new WeakMap();
  for (const name of ['responseText', 'response']) {
    const descriptor = Object.getOwnPropertyDescriptor(xhr, name);
    if (!descriptor?.configurable || !descriptor.get) continue;
    Object.defineProperty(xhr, name, {
      ...descriptor,
      get() {
        const raw = descriptor.get.call(this);
        if (this.readyState !== 4 || this.status !== 200 || !endpoint.test(this.responseURL)) return raw;
        if (!['', 'text', 'json'].includes(this.responseType)) return raw;
        if (typeof raw !== 'string') return filter(raw);
        const previous = cache.get(this);
        if (previous?.raw === raw) return previous.value;
        const value = filter(raw);
        cache.set(this, { raw, value });
        return value;
      }
    });
  }
})();
