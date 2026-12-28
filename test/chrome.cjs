// Integration test for Chrome with Playwright, using a disposable profile.
// Everything below is local, including the two simulated web origins.
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chrome', headless: true, chromiumSandbox: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', '--host-resolver-rules=MAP * ~NOTFOUND']
  });
  try {
    const cdp = await context.browser().newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: path.resolve(__dirname, '../eklenti') });
    context.setDefaultTimeout(6000);
    const popup = await context.newPage();
    await popup.goto('chrome-extension://' + id + '/popup.html');
    await popup.locator('body[data-enabled="true"]').waitFor();
    assert.equal(await popup.title(), 'YouTube Ad Blocker');
    assert.equal(await popup.locator('.brand').innerText(), await popup.evaluate(() => chrome.runtime.getManifest().name));
    assert.equal(await popup.locator('#status').textContent(), 'Açık');
    if (process.env.SADE_TMP) await popup.locator('body').screenshot({ animations: 'disabled', path: path.join(process.env.SADE_TMP, 'on.png') });
    console.log('OK: Chrome loaded extension and popup');

    const outcomes = await popup.evaluate(async () => {
      const rows = [
        ['https://googleads.g.doubleclick.net/pagead/ads', 'script'],
        ['https://www.youtube.com/youtubei/v1/player/ad_break?key=test', 'xmlhttprequest'],
        ['https://www.youtube.com/youtubei/v1/player?key=test', 'xmlhttprequest'],
        ['https://r1.googlevideo.com/videoplayback?id=ok', 'media'],
        ['https://googleads.g.doubleclick.net/pagead/ads', 'script', 'https://example.org'],
        ['https://googleads.g.doubleclick.net/pagead/ads', 'main_frame']
      ];
      return Promise.all(rows.map(async ([url, type, initiator = 'https://www.youtube.com']) =>
        (await chrome.declarativeNetRequest.testMatchOutcome({ url, type, initiator })).matchedRules.map(r => r.ruleId)
      ));
    });
    assert.deepEqual(outcomes, [[1], [2], [], [], [], []]);
    console.log('OK: scoped network rules');

    const tab = await context.newPage();
    const html = '<!doctype html><meta charset="utf-8">' +
      '<script>var ytInitialPlayerResponse = {adSlots:[1], videoDetails:{title:"test"}};</script>' +
      '<ytd-ad-slot-renderer>Ad</ytd-ad-slot-renderer><div id="movie_player"><video></video>' +
      '<button class="ytp-skip-ad-button" onclick="this.parentNode.className=\'\';this.innerText=\'OK\'">Skip</button></div>';
    await tab.route('**/*', route => {
      if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: html });
      if (route.request().url().includes('/youtubei/v1/player')) return route.fulfill({ json: { playerAds: [1], videoDetails: { title: 'test' } } });
      return route.abort();
    });
    const firstAd = () => tab.evaluate(() => Boolean(window.ytInitialPlayerResponse.adSlots));
    await tab.goto('https://www.youtube.com/watch?v=sade-test');
    assert.equal(await firstAd(), false);
    assert.equal(await tab.locator('ytd-ad-slot-renderer').isVisible(), false);
    assert.deepEqual(await tab.evaluate(async () => (await fetch('/youtubei/v1/player?key=test')).json()), { videoDetails: { title: 'test' } });
    assert.deepEqual(await tab.evaluate(() => new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/youtubei/v1/player');
      xhr.onload = () => resolve(JSON.parse(xhr.responseText));
      xhr.send();
    })), { videoDetails: { title: 'test' } });
    await tab.locator('#movie_player').evaluate(p => p.classList.add('ad-showing'));
    await tab.getByText('OK', { exact: true }).waitFor();
    console.log('OK: document_start, fetch, XHR, ad card and ad skip');

    await tab.goto('https://example.org/');
    assert.equal(await firstAd(), true);
    assert.equal(await tab.locator('ytd-ad-slot-renderer').isVisible(), true);
    await popup.locator('#switch').click();
    await popup.locator('body[data-enabled="false"]').waitFor();
    if (process.env.SADE_TMP) await popup.locator('body').screenshot({ animations: 'disabled', path: path.join(process.env.SADE_TMP, 'off.png') });
    assert.deepEqual(await popup.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
    assert.deepEqual(await popup.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets()), []);
    await tab.goto('https://www.youtube.com/watch?v=sade-test');
    assert.equal(await firstAd(), true);
    await popup.reload();
    await popup.locator('body[data-enabled="false"]').waitFor();
    await popup.locator('#switch').click();
    await popup.locator('body[data-enabled="true"]').waitFor();
    await tab.reload();
    assert.equal(await firstAd(), false);
    console.log('OK: other sites, off, persistence and re-enable');
  } finally {
    await context.close();
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
