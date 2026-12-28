'use strict';

const get = selector => document.querySelector(selector);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const result = get('#result');
let total = 0;
let failures = 0;

function check(condition, message) {
  const item = document.createElement('li');
  item.textContent = (condition ? '✓ ' : '✗ ') + message;
  get('#checks').append(item);
  total++;
  if (!condition) failures++;
}

function response(value, url = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false') {
  const r = new Response(value);
  Object.defineProperty(r, 'url', { value: url });
  return r;
}

async function run() {
  const initial = window.ytInitialPlayerResponse;
  check(initial.videoDetails.title === 'örnek' && Object.keys(initial).length === 1, 'İlk videoda yalnızca reklam alanları kaldırıldı.');
  const text = JSON.stringify({ playerResponse: { adSlots: [1], streamingData: {url: 'video'} }, metadata: {adSlots: [2]} });
  const next = await response(text).json();
  check(!next.playerResponse.adSlots && next.playerResponse.streamingData.url === 'video' && next.metadata.adSlots.length === 1, 'Sonraki videonun akış bilgileri korundu.');
  const prefix = ")]}'\n";
  const mobile = await response(prefix + '[' + text + ']', 'https://m.youtube.com/youtubei/v1/get_watch').text();
  check(mobile.startsWith(prefix) && !JSON.parse(mobile.slice(prefix.length))[0].playerResponse.adSlots, 'Ön ekli mobil yanıt doğru işlendi.');
  const malformed = '{"adSlots":[1]';
  check(await response(malformed).text() === malformed, 'Bozuk veri değiştirilmedi.');
  const other = await response(text, 'https://www.youtube.com/youtubei/v1/browse').text();
  check(other === text, 'Oynatıcı dışındaki istekler aynı kaldı.');

  const player = get('#movie_player');
  const video = get('video');
  const skip = get('.ytp-skip-ad-button');
  let skipCount = 0;
  let otherClicks = 0;
  skip.onclick = () => { skipCount++; player.classList.remove('ad-showing'); };
  get('a').onclick = get('.ytp-next-button').onclick = event => { event.preventDefault(); otherClicks++; };
  Object.defineProperty(video, 'duration', { value: 22, configurable: true });
  video.playbackRate = 1.5;
  video.currentTime = 7;
  check(getComputedStyle(get('#ad')).display === 'none' && getComputedStyle(get('#regular')).display !== 'none', 'Reklam kartı gizlendi, normal öneri görünüyor.');
  player.classList.add('ad-showing');
  await wait(30);
  check(video.muted && video.playbackRate === 8 && getComputedStyle(video).opacity === '0', 'Kısa reklamın sesi ve görüntüsü kapatıldı, hızı artırıldı.');
  check(skipCount === 0 && otherClicks === 0, 'Devre dışı düğmeye, sonraki videoya ve bağlantıya tıklanmadı.');
  skip.disabled = false;
  for (let attempt = 0; attempt < 40 && skipCount === 0; attempt++) await wait(50);
  await wait(10);
  check(skipCount === 1 && !otherClicks, 'Etkinleşen reklam atlama düğmesine bir kez tıklandı.');
  check(!video.muted && video.playbackRate === 1.5 && video.currentTime === 7 && getComputedStyle(video).opacity !== '0', 'Ses, hız, görüntü ve oynatma konumu korundu.');

  skip.hidden = true;
  video.muted = true;
  Object.defineProperty(video, 'duration', { value: Infinity });
  player.classList.add('ad-showing');
  await wait(20);
  check(video.playbackRate === 1.5 && skipCount === 1, 'Canlı yayın hızlandırılmadı, gizli düğmeye basılmadı.');
  player.classList.remove('ad-showing');
  await wait(20);
  check(video.muted, 'Başlangıçta sessiz olan video sessiz kaldı.');

  const attached = document.createElement('section');
  attached.innerHTML = '<div class="html5-video-player ad-showing"><video></video></div>';
  get('#fixture').append(attached);
  const inserted = attached.querySelector('video');
  await wait(50);
  check(inserted.muted && video.playbackRate === 1.5, 'Sayfaya sonradan eklenen ikinci oynatıcı algılandı.');
  attached.remove();
  await wait(280);
  check(!inserted.muted, 'Sayfadan kaldırılan oynatıcının sesi geri yüklendi.');
}

run().catch(error => check(false, String(error))).finally(() => {
  result.textContent = (total - failures) + ' / ' + total + ' kontrol geçti.';
  result.dataset.ok = String(!failures);
});
