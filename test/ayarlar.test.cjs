// Run with node --test test/ayarlar.test.cjs. No browser or npm modules needed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.resolve(__dirname, '../eklenti');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const [resource] = manifest.declarative_net_request.rule_resources;
const rules = JSON.parse(read(resource.path));

function instance() {
  const events = {};
  const listener = name => ({ addListener(fn) { events[name] = fn; } });
  const data = {};
  const registered = new Map();
  const network = new Set([resource.id]);
  const errors = [];
  const chrome = {
    runtime: {
      onInstalled: listener('installed'), onStartup: listener('startup'), onMessage: listener('message'),
      getManifest: () => manifest, getURL: name => 'chrome-extension://test/' + name
    },
    scripting: {
      async getRegisteredContentScripts() { return Array.from(registered.values()); },
      async updateContentScripts(list) {
        for (const item of list) { assert.ok(registered.has(item.id)); registered.set(item.id, item); }
      },
      async registerContentScripts(list) {
        for (const item of list) { assert.ok(!registered.has(item.id)); registered.set(item.id, item); }
      },
      async unregisterContentScripts({ids}) { for (const id of ids) registered.delete(id); }
    },
    storage: { local: {
      async get(defaults) { return { ...defaults, ...data }; },
      async set(changes) { Object.assign(data, changes); }
    } },
    declarativeNetRequest: {
      async getEnabledRulesets() { return Array.from(network); },
      async updateEnabledRulesets({ enableRulesetIds = [], disableRulesetIds = [] }) {
        for (const id of enableRulesetIds) network.add(id);
        for (const id of disableRulesetIds) network.delete(id);
      }
    },
    action: { async setBadgeText({text}) { chrome.badge = text; } }
  };
  vm.runInNewContext(read(manifest.background.service_worker), {chrome, console: {error: (...args) => errors.push(args)}});
  const send = message => new Promise((resolve, reject) => {
    if (!events.message(message, {url: chrome.runtime.getURL('popup.html')}, resolve)) reject(new Error('message rejected'));
  });
  return { chrome, data, registered, network, events, errors, send,
    toggle: enabled => send({type: 'setEnabled', enabled}) };
}

test('Manifest ve içerik dosyaları yalnızca beklenen izinleri kullanıyor', async () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.slice().sort(), ['declarativeNetRequest', 'scripting', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['https://www.youtube.com/*','https://m.youtube.com/*','https://www.youtube-nocookie.com/embed/*']);
  const {events, registered, errors} = instance();
  await events.installed();
  assert.equal(errors.length, 0);
  assert.equal(registered.size, 2);
  assert.deepEqual([...registered.values()].map(script => script.world).sort(), ['ISOLATED', 'MAIN']);
  for (const script of registered.values()) {
    assert.equal(script.runAt, 'document_start');
    assert.deepEqual(script.matches, manifest.host_permissions);
    assert.ok(script.allFrames && script.persistAcrossSessions);
    for (const file of [...script.js, ...(script.css ?? [])]) assert.ok(read(file).length);
  }
  for (const [size, file] of Object.entries(manifest.icons)) {
    const png = fs.readFileSync(path.join(dir, file));
    assert.equal(png.readUInt32BE(16), Number(size));
    assert.equal(png.readUInt32BE(20), Number(size));
  }
  assert.ok(read(manifest.action.default_popup).includes('lang="tr"'));
});

test('Kapatma, yeniden başlatma, güncelleme ve yeniden açma tutarlı', async () => {
  const {events, data, registered, network, toggle, send, chrome, errors} = instance();
  await events.installed();
  assert.equal((await send({type:'status'})).enabled, true);
  assert.equal((await toggle(false)).enabled, false);
  assert.equal(data.enabled, false);
  assert.equal(registered.size, 0);
  assert.equal(network.size, 0);
  assert.ok(chrome.badge);
  network.add(resource.id);
  await events.installed();
  await events.startup();
  assert.equal(network.size, 0);
  assert.equal(registered.size, 0);
  await Promise.all([toggle(true), toggle(false), toggle(true)]);
  assert.deepEqual(data, {enabled:true});
  assert.equal(registered.size, 2);
  assert.deepEqual([...network], [resource.id]);
  assert.equal(chrome.badge, '');
  assert.equal(errors.length, 0);
});

test('Hatalı kayıt sonrası önceki ayara dönülüyor', async () => {
  const {events, data, registered, network, toggle, chrome, errors} = instance();
  await events.installed();
  chrome.storage.local.set = async () => { throw new Error('test error'); };
  assert.equal((await toggle(false)).error, true);
  assert.equal(errors.length, 1);
  assert.equal(registered.size, 2);
  assert.deepEqual([...network], [resource.id]);
  assert.deepEqual(data, {});
});

test('Sayfadan ve geçersiz değerle gelen ayar komutları yok sayılıyor', () => {
  const {events, chrome} = instance();
  const message = {type:'setEnabled', enabled:false};
  assert.equal(events.message(message, {url:'https://www.youtube.com/'}, assert.fail), undefined);
  assert.equal(events.message({...message, enabled:'false'}, {url:chrome.runtime.getURL('popup.html')}, assert.fail), undefined);
});

test('XHR metin ve JSON yanıtlarında filtre sadece tamamlanan oynatıcı isteklerine uygulanıyor', () => {
  class MockXHR {
    readyState = 4;
    status = 200;
    responseURL = 'https://www.youtube.com/youtubei/v1/player?key=test';
    responseType = 'text';
    get responseText() { return this.raw; }
    get response() { return this.raw; }
  }
  class LocalResponse extends Response {}
  vm.runInNewContext(read('player-data.js'), {window: {}, Response: LocalResponse, XMLHttpRequest: MockXHR});
  const xhr = new MockXHR();
  const data = {videoDetails:{title:'örnek'}, adPlacements:[1], adBreakHeartbeatParams:'test'};
  xhr.raw = JSON.stringify(data);
  xhr.readyState = 3;
  assert.equal(xhr.responseText, xhr.raw);
  xhr.readyState = 4;
  assert.deepEqual(JSON.parse(xhr.response), {videoDetails:data.videoDetails});
  assert.equal(xhr.response, xhr.responseText);
  xhr.status = 403;
  assert.equal(xhr.responseText, xhr.raw);
  xhr.status = 200;
  xhr.responseURL = 'https://www.youtube.com/youtubei/v1/browse';
  assert.equal(xhr.responseText, xhr.raw);
  xhr.responseURL = 'https://www.youtube-nocookie.com/youtubei/v1/player';
  xhr.responseType = 'json';
  xhr.raw = data;
  assert.deepEqual(xhr.response, {videoDetails:{title:'örnek'}});
});

test('Reklam alan adları, normal video ve diğer siteler birbirinden ayrılıyor', () => {
  const matches = (domains, name) => !domains || domains.some(domain => name === domain || name.endsWith('.' + domain));
  const blocked = (url, source = 'www.youtube.com', type = 'xmlhttprequest') => rules.some(({condition:c, action}) =>
    action.type === 'block' && c.resourceTypes.includes(type) && matches(c.initiatorDomains, source) &&
    matches(c.requestDomains, new URL(url).hostname) && (!c.regexFilter || new RegExp(c.regexFilter, 'i').test(url)));
  assert.equal(new Set(rules.map(rule => rule.id)).size, rules.length);
  for (const source of ['www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com']) {
    assert.ok(blocked('https://googleads.g.doubleclick.net/pagead/ads', source));
    assert.ok(blocked('https://pagead2.googlesyndication.com/test.js', source, 'script'));
    assert.ok(blocked('https://www.youtube.com/youtubei/v1/player/ad_break?x=1', source));
    assert.ok(blocked('https://www.youtube.com/api/stats/ads?x=1', source, 'ping'));
    assert.ok(!blocked('https://www.youtube.com/youtubei/v1/player?x=1', source));
    assert.ok(!blocked('https://www.youtube.com/api/timedtext?v=1', source));
    assert.ok(!blocked('https://r1.googlevideo.com/videoplayback?id=ok', source, 'media'));
    assert.ok(!blocked('https://googleads.g.doubleclick.net/pagead/ads', source, 'main_frame'));
    assert.ok(!blocked('https://www.youtube.com.example.org/pagead/ad', source));
  }
  assert.ok(!blocked('https://googleads.g.doubleclick.net/pagead/ads', 'www.example.com'));
  assert.ok(!blocked('https://www.youtube.com/get_midroll_info', 'studio.youtube.com'));
});
