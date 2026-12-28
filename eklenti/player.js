(() => {
  'use strict';

  const playerSelector = ':is(#movie_player, #shorts-player, .html5-video-player)';
  const adSelector = playerSelector + ':is(.ad-showing, .ad-interrupting)';
  const skipSelector = [
    '.ytp-skip-ad-button', '.ytp-ad-skip-button-modern', '.ytp-ad-skip-button',
    '.videoAdUiSkipButton', '.ytp-ad-skip-button-container button',
    '.ytp-ad-skip-button-modern-container button',
    '.ytp-ad-module button[aria-label="Reklamı atla" i]',
    '.ytp-ad-module button[aria-label="Reklamları atla" i]',
    '.ytp-ad-module button[aria-label="Skip ad" i]',
    '.ytp-ad-module button[aria-label="Skip ads" i]'
  ].join(',');
  const fastRate = 8;
  const saved = new Map();
  const attempted = new WeakMap();
  const events = ['playing', 'loadedmetadata', 'yt-navigate-finish', 'DOMContentLoaded'];
  let retry;

  function skip(player) {
    for (const button of player.querySelectorAll(skipSelector)) {
      if (button.closest('a, [role="link"], :disabled, [hidden], [aria-disabled="true"], [aria-hidden="true"]')) continue;
      if (!button.getClientRects().length || getComputedStyle(button).visibility !== 'visible') continue;
      const now = performance.now();
      if (now - (attempted.get(button) ?? -Infinity) < 750) continue;
      attempted.set(button, now);
      button.click();
      return;
    }
  }

  function quiet(video, player) {
    if (!saved.has(video)) {
      saved.set(video, { muted: video.muted, speed: null });
      video.muted = true;
    }
    // A separate short ad can be accelerated. Never seek, force play, or
    // speed up live streams and long videos containing stitched ads.
    const state = saved.get(video);
    if (state.speed === null && player.classList.contains('ad-showing') &&
        video.duration > 0 && video.duration <= 180 && video.playbackRate < fastRate) {
      state.speed = video.playbackRate;
      try { video.playbackRate = fastRate; } catch { state.speed = null; }
    }
  }

  function restore(video) {
    const state = saved.get(video);
    saved.delete(video);
    if (state.speed !== null && video.playbackRate === fastRate) video.playbackRate = state.speed;
    if (!state.muted && video.muted) video.muted = false;
  }

  function check() {
    clearTimeout(retry);
    const players = document.querySelectorAll(adSelector);
    const current = new Set();
    for (const player of players) {
      skip(player);
      if (!player.isConnected || !player.matches(adSelector)) continue;
      const videos = player.querySelectorAll('video');
      // Some players keep a second, paused content stream in the DOM.
      for (const video of videos) {
        if (videos.length > 1 && (video.paused || video.ended)) continue;
        current.add(video);
        quiet(video, player);
      }
    }
    for (const video of saved.keys()) {
      if (!current.has(video)) restore(video);
    }
    // Also catches skip controls that become clickable via CSS alone.
    if (players.length) retry = setTimeout(check, 200);
  }

  // A player can also arrive with its ad class already set (e.g. Shorts).
  // Check added subtrees only, without rescanning the page on feed changes.
  function affectsPlayer({ type, target, addedNodes }) {
    if (type === 'attributes') {
      return target.matches(adSelector) || (saved.size && target.matches(playerSelector));
    }
    if (saved.size && target.closest?.(adSelector)) return true;
    for (const node of addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(adSelector) || (node.childElementCount && node.querySelector(adSelector))) return true;
    }
    return false;
  }

  const observer = new MutationObserver(records => {
    if (records.some(affectsPlayer)) check();
  });

  function start() {
    observer.observe(document, { subtree: true, childList: true, attributeFilter: ['class'] });
    for (const event of events) document.addEventListener(event, check, true);
    check();
  }

  function stop() {
    observer.disconnect();
    clearTimeout(retry);
    for (const event of events) document.removeEventListener(event, check, true);
    for (const video of saved.keys()) restore(video);
  }

  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => { if (event.persisted) start(); });
  start();
})();
