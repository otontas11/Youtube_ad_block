# Youtube_ad_block

**Sade İzle**, Chrome'da YouTube reklamlarını azaltan Türkçe bir Manifest V3 eklentisidir. Tanıdığı reklam isteklerini engeller, reklam kartlarını gizler ve “Reklamı atla” düğmesi etkinleştiğinde otomatik olarak tıklar.

![Sade İzle menüsünde reklam engelleme açık](docs/menu.png)

## Kurulum

1. [Sade İzle 1.0.0 ZIP paketini indir](https://github.com/otontas11/Youtube_ad_block/raw/refs/heads/main/SadeIzle-1.0.0.zip) ve arşivi kalıcı bir klasöre çıkar. Depoyu klonladıysan doğrudan sonraki adıma geç.
2. Chrome'un adres çubuğuna `chrome://extensions` yaz ve **Geliştirici modu** seçeneğini aç.
3. **Paketlenmemiş öğe yükle** düğmesine bas ve içinde `manifest.json` bulunan [eklenti](eklenti/) klasörünü seç.
4. Açık YouTube sekmelerini yenile. Reklam engelleme ilk kurulumda açıktır.

Chrome dosyaları seçtiğin klasörden okur. Eklentiyi kullandığın sürece bu klasörü taşıma veya silme.

## Kullanım

**Uzantılar → Sade İzle** menüsünden engellemeyi açıp kapatabilirsin. Ayarı değiştirdiğinde açık YouTube sekmelerini yenile.

Atlama düğmesi henüz etkin değilse eklenti reklamın sesini ve görüntüsünü geçici olarak kapatır, kısa reklamları hızlandırmayı dener. YouTube reklam biçimlerini değiştirdiğinde bazı reklamlar görünebilir. Videonun içine kaydedilmiş sponsor anlatımları atlanmaz.

## Gizlilik

Eklenti YouTube'un masaüstü ve mobil web sayfalarını ve gömülü YouTube oynatıcılarını hedefler. Yalnızca açma kapama tercihini yerel olarak saklar. İzleme geçmişini kaydetmez ve harici bir sunucuya veri göndermez.

## Testler

- Node.js 20 veya üzeriyle `node --test test/ayarlar.test.cjs` komutunu çalıştır.
- [Yerel oynatıcı testini](test/oynatici.html) indirdiğin deponun içinden Chrome'da aç.
- Playwright ve Chrome kuruluysa `node test/chrome.cjs` komutuyla geçici bir profilde kurulum, ağ kuralları, reklam atlama ve açma kapama davranışlarını denetle. Bu test yerel örnek veriler kullanır.
