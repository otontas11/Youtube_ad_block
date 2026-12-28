'use strict';

const ruleset = 'youtube_ads';
const scripts = [
  { id: 'player-data', world: 'MAIN', js: ['player-data.js'] },
  { id: 'player-ui', world: 'ISOLATED', js: ['player.js'], css: ['ads.css'] }
].map(script => ({
  ...script,
  matches: chrome.runtime.getManifest().host_permissions,
  runAt: 'document_start',
  allFrames: true,
  persistAcrossSessions: true
}));

// Register at document_start so the first player response is covered, even
// while the service worker is asleep. Disabled pages get no scripts at all.
async function apply(enabled, update = false) {
  const installed = await chrome.scripting.getRegisteredContentScripts();
  const present = new Set(installed.map(script => script.id));
  const existing = scripts.filter(script => present.has(script.id));
  if (enabled) {
    const missing = scripts.filter(script => !present.has(script.id));
    if (update && existing.length) await chrome.scripting.updateContentScripts(existing);
    if (missing.length) await chrome.scripting.registerContentScripts(missing);
  } else if (existing.length) {
    await chrome.scripting.unregisterContentScripts({ ids: existing.map(script => script.id) });
  }

  const network = chrome.declarativeNetRequest;
  const active = (await network.getEnabledRulesets()).includes(ruleset);
  if (active !== enabled) {
    await network.updateEnabledRulesets(
      enabled ? { enableRulesetIds: [ruleset] } : { disableRulesetIds: [ruleset] }
    );
  }
  await chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
}

async function configure(next, update) {
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  const target = next ?? enabled;
  try {
    await apply(target, update);
    if (enabled !== target) await chrome.storage.local.set({ enabled: target });
    return { enabled: target };
  } catch (error) {
    if (target !== enabled) await apply(enabled);
    throw error;
  }
}

// Keep startup, installation and any clicks in multiple windows in order.
let pending = Promise.resolve();
function queue(next, update = false) {
  pending = pending.then(() => configure(next, update)).catch(error => {
    console.error('YouTube Ad Blocker ayarları uygulanamadı.', error);
    return { error: true };
  });
  return pending;
}

chrome.runtime.onInstalled.addListener(() => queue(undefined, true));
chrome.runtime.onStartup.addListener(() => queue());
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL('popup.html')) return;
  if (message?.type === 'status') queue().then(respond);
  else if (message?.type === 'setEnabled' && typeof message.enabled === 'boolean') queue(message.enabled).then(respond);
  else return;
  return true;
});
