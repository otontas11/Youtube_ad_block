# YouTube Ad Blocker

Chrome'da YouTube reklamlarını azaltan Türkçe bir Manifest V3 eklentisidir. Tanıdığı reklam isteklerini engeller, reklam kartlarını gizler ve “Reklamı atla” düğmesi etkinleştiğinde otomatik olarak tıklar. Bu bağımsız eklentinin Google veya YouTube ile resmî bir bağlantısı yoktur.

![YouTube Ad Blocker menüsünde reklam engelleme açık](docs/menu.png)

## Kurulum

1. [YouTube Ad Blocker 1.0.1 ZIP paketini indir](magaza/YouTube-Ad-Blocker-1.0.1.zip) ve arşivi kalıcı bir klasöre çıkar. Depoyu klonladıysan doğrudan sonraki adıma geç.
2. Chrome'un adres çubuğuna `chrome://extensions` yaz ve **Geliştirici modu** seçeneğini aç.
3. **Paketlenmemiş öğe yükle** düğmesine bas ve içinde `manifest.json` bulunan klasörü seç. Depoyu klonladıysan bu klasör [eklenti](eklenti/).
4. Açık YouTube sekmelerini yenile. Reklam engelleme ilk kurulumda açıktır.

Chrome dosyaları seçtiğin klasörden okur. Eklentiyi kullandığın sürece bu klasörü taşıma veya silme.

## Kullanım

**Uzantılar → YouTube Ad Blocker** menüsünden engellemeyi açıp kapatabilirsin. Ayarı değiştirdiğinde açık YouTube sekmelerini yenile.

Atlama düğmesi henüz etkin değilse eklenti reklamın sesini ve görüntüsünü geçici olarak kapatır, kısa reklamları hızlandırmayı dener. YouTube reklam biçimlerini değiştirdiğinde bazı reklamlar görünebilir. Videonun içine kaydedilmiş sponsor anlatımları atlanmaz.

## Gizlilik

Eklenti YouTube'un masaüstü ve mobil web sayfalarını ve gömülü YouTube oynatıcılarını hedefler. Yalnızca açma kapama tercihini yerel olarak saklar. İzleme geçmişini kaydetmez ve harici bir sunucuya veri göndermez. Ayrıntılar [gizlilik politikasında](PRIVACY.md) yer alır.

## Testler

- Node.js 20 veya üzeriyle `node --test test/ayarlar.test.cjs` komutunu çalıştır.
- [Yerel oynatıcı testini](test/oynatici.html) indirdiğin deponun içinden Chrome'da aç.
- Playwright ve Chrome kuruluysa `node test/chrome.cjs` komutuyla geçici bir profilde kurulum, ağ kuralları, reklam atlama ve açma kapama davranışlarını denetle. Bu test yerel örnek veriler kullanır.
