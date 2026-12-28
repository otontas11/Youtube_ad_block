'use strict';

const toggle = document.getElementById('switch');
const statusText = document.getElementById('status');
const info = document.getElementById('info');
const change = document.getElementById('change');
const refresh = document.getElementById('refresh');
const errorText = document.getElementById('error');

function render(enabled) {
  document.body.dataset.enabled = String(enabled);
  toggle.setAttribute('aria-checked', String(enabled));
  statusText.textContent = enabled ? 'Açık' : 'Kapalı';
  info.textContent = enabled
    ? 'YouTube reklamlarını gizler ve atlanabilen reklamları otomatik geçer.'
    : 'Reklam engelleme kapalı. YouTube reklamları normal şekilde gösterilir.';
}

function showError(message) {
  errorText.hidden = false;
  errorText.textContent = message;
}

// Chrome only exposes the URL on sites covered by our host permissions.
async function youtubeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url && /^https:\/\/(?:(?:www|m)\.youtube\.com\/|www\.youtube-nocookie\.com\/embed\/)/.test(tab.url)
    ? tab.id : undefined;
}

async function configure(enabled) {
  toggle.disabled = true;
  errorText.hidden = true;
  try {
    const reply = await chrome.runtime.sendMessage(
      enabled === undefined ? { type: 'status' } : { type: 'setEnabled', enabled }
    );
    if (typeof reply?.enabled !== 'boolean') throw new Error();
    render(reply.enabled);
    if (enabled !== undefined) {
      info.hidden = true;
      change.hidden = false;
      refresh.hidden = await youtubeTab().catch(() => undefined) === undefined;
    }
  } catch {
    if (enabled === undefined) statusText.textContent = 'Durum bilinmiyor';
    showError('Ayar uygulanamadı. Eklentiyi yeniden açıp tekrar deneyin.');
  } finally {
    toggle.disabled = !document.body.hasAttribute('data-enabled');
  }
}

toggle.addEventListener('click', () => configure(toggle.getAttribute('aria-checked') !== 'true'));
refresh.addEventListener('click', async () => {
  try {
    const tab = await youtubeTab();
    if (tab === undefined) throw new Error();
    await chrome.tabs.reload(tab);
    window.close();
  } catch {
    showError('YouTube sekmesini tarayıcınızdan yenileyin.');
  }
});

configure();
