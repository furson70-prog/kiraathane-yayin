# Kıraathane Simülatörü: Açık Lobi

## Klasör yapısı
```
server.js
package.json
package-lock.json
.gitignore
public/
  index.html
  modeller/        (varsa .glb dosyaların: semaver, cezve, amca, okey ...)
```
`index.html` mutlaka `public/` içinde olmalı. `.glb` modellerin varsa `public/modeller/` altına koy; yoksa oyun kendi çizdiği modellerle çalışır.

## Bilgisayarında çalıştırma
```
npm install
npm start
```
Oyun: http://localhost:3000 · Durum: http://localhost:3000/health

## Kalıcı yayın: Render (ücretsiz)
1. GitHub'da yeni bir depo aç ve bu klasörün içeriğini yükle (`node_modules` hariç). `server.js` deponun kökünde dursun.
2. https://render.com adresinde hesap aç, **New > Web Service** ile depoyu bağla.
3. Ayarlar:
   - Language: **Node**
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Instance Type: **Free**
   - Health Check Path: `/health`
4. `PORT` değişkeni ekleme; Render kendisi verir.
5. Yayın bitince `https://<servis-adi>.onrender.com` adresini arkadaşlarına gönder.

Güncelleme: GitHub'a yeni sürümü gönderince Render yeniden yayınlar (otomatik yayın açıkken). Yayın sırasında bağlantılar kopar, oyun kendisi yeniden bağlanır.

### Ücretsiz planın sınırları
- 15 dakika hiç istek ya da WebSocket mesajı gelmezse sunucu uyur. İlk açılış yaklaşık 1 dakika sürer.
- Sunucu yeniden başlayınca lobi sıfırlanır (veri bellekte tutulur).

### Önemli: tek sunucu kopyası
Odalar bellekte tutulur, bu yüzden servis **tek kopya** çalışmalı; iki kopyada aynı kodu girenler ayrı düşebilir. Fly.io ilk yayında iki makine açabilir: `fly scale count 1`.

### Alternatifler
Railway ve Fly.io da Node sunucusu çalıştırır (start komutu aynı: `npm start`). Ücretsiz kullanım koşulları sınırlı ve değişken olduğundan güncel fiyat sayfalarına bak.

## Birlikte oynama
- Herkes aynı adresi açar.
- Herkes menüden **aynı modu** seçip aynı **Oda Kodu**'nu yazar (boş: modun genel odası), sonra "Dükkânı aç" der.
- Odaya ilk giren "host" olur; gün ve saat ondan alınır. Host sekmesini arka plana atarsa ortak saat duraklayabilir.
- **T** ile sohbet.
- Lobi herkese açıktır: adresi bilen herkes girebilir.

## Geçici test (tünel)
`npm start` açıkken ikinci bir terminalde:
```
cloudflared tunnel --url http://localhost:3000
```
ya da (ngrok hesabı ve authtoken gerekir):
```
ngrok config add-authtoken <TOKEN>
ngrok http 3000
```
Verilen `https://...` adresini paylaş. Bilgisayarın ya da terminal kapanınca adres çalışmaz.

## Sorun giderme
- `/health` açılmıyor: Render > Logs bölümüne bak.
- Sayfa açılıyor ama kimse görünmüyor: aynı modda mısınız, sayfa `file://` yerine sunucu adresinden mi açıldı?
- "Cannot GET /": `index.html` `public/` klasöründe değil.
