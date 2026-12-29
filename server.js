const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 30000 /* yavaş ya da mobil internette erken kopmasın (varsayılan 20 sn) */
});

/* Barındırma servisinin sağlık kontrolü ve hızlı "sunucu ayakta mı" testi */
app.get('/health', (req, res) => {
  res.set('Cache-Control', 'no-store').json({
    durum: 'ok',
    calismaSuresi: Math.round(process.uptime()),
    oyuncu: io.engine.clientsCount
  });
});

app.use(express.static(path.join(__dirname, 'public')));

const MODLAR = ['huseyin_osman', 'birlikte_huseyin', 'ayri_dukkans', 'cirak_turnuva'];
const havuzlar = new Map(); /* oda anahtarı (mod:kod) -> oyuncular; boşalan oda silinir */

/* İstemcideki odaKodu() ile aynı kural: büyük/küçük harf ve ı/i farkı yok */
function kodTemizle(kod) {
  return String(kod || '')
    .normalize('NFC')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9çğöşü-]/g, '')
    .slice(0, 12);
}

function odadanCikar(oda, id) {
  const liste = havuzlar.get(oda);
  if (!liste) return;
  liste.delete(id);
  if (!liste.size) havuzlar.delete(oda);
}

function hostIdBul(liste) {
  const ilk = liste.keys().next();
  return ilk.done ? null : ilk.value;
}

function kanalDurumuGonder(kanal) {
  const liste = havuzlar.get(kanal);
  if (!liste) return;
  const [mod, kod = ''] = kanal.split(':');
  io.to(kanal).emit('mahalle-durum', {
    kanal: mod,
    kod,
    hostId: hostIdBul(liste),
    oyuncular: [...liste.values()]
  });
}

io.on('connection', (socket) => {
  /* Bozuk bir paket hata fırlatırsa sunucu çökmesin, herkes düşmesin */
  const dinle = (olay, islev) => socket.on(olay, (veri) => {
    try {
      islev(veri);
    } catch (hata) {
      console.error(`${olay} işlenemedi:`, hata.message);
    }
  });

  dinle('giris', (veri) => {
    const { mod, ad, kod } = veri || {};
    const temizMod = MODLAR.includes(mod) ? mod : 'birlikte_huseyin';
    const temizKod = kodTemizle(kod);
    const kanal = temizKod ? `${temizMod}:${temizKod}` : temizMod; /* kodsuz: modun genel odası */

    if (socket.data.kanal && socket.data.kanal !== kanal) {
      const eski = socket.data.kanal;
      socket.leave(eski);
      socket.to(eski).emit('oyuncu-ayrildi', { id: socket.id });
      odadanCikar(eski, socket.id);
      kanalDurumuGonder(eski);
    }

    socket.join(kanal);
    socket.data.kanal = kanal;

    if (!havuzlar.has(kanal)) havuzlar.set(kanal, new Map());
    const liste = havuzlar.get(kanal);
    liste.set(socket.id, {
      id: socket.id,
      ad: String(ad || 'Esnaf').trim().slice(0, 16) || 'Esnaf',
      pos: [0, 1.65, 4.6],
      rotY: 0,
      elde: null,
      kasa: 100,
      populerlik: 50,
      cirakTeslim: 0
    });

    kanalDurumuGonder(kanal);
  });

  dinle('oyuncu-guncel', (veri) => {
    const kanal = socket.data.kanal;
    const o = kanal && havuzlar.get(kanal)?.get(socket.id);
    if (!o || !veri) return;

    if (Array.isArray(veri.pos) && veri.pos.length === 3) {
      o.pos = veri.pos.map((n) => Number(n) || 0);
    }
    o.rotY = Number(veri.rotY) || 0;
    o.elde = veri.elde || null;

    socket.to(kanal).emit('rakip-hareket', {
      id: socket.id,
      pos: o.pos,
      rotY: o.rotY,
      elde: o.elde
    });
  });

  dinle('host-dunya', (veri) => {
    const kanal = socket.data.kanal;
    const liste = kanal && havuzlar.get(kanal);
    if (!liste || hostIdBul(liste) !== socket.id || !veri) return;

    socket.to(kanal).emit('dunya-senkron', {
      gun: Number(veri.gun) || 1,
      dakika: Number(veri.dakika) || 480,
      rakipPop: Number(veri.rakipPop) || 68,
      rSeviye: Number(veri.rSeviye) || 2
    });
  });

  dinle('skor-guncel', (gelen) => {
    const veri = gelen || {};
    const kanal = socket.data.kanal;
    const o = kanal && havuzlar.get(kanal)?.get(socket.id);
    if (!o) return;

    if (Number.isFinite(Number(veri.kasa))) o.kasa = Number(veri.kasa);
    if (Number.isFinite(Number(veri.populerlik))) o.populerlik = Number(veri.populerlik);
    if (Number.isFinite(Number(veri.cirakTeslim))) o.cirakTeslim = Number(veri.cirakTeslim);

    io.to(kanal).emit('skor-senkron', {
      id: socket.id,
      ad: o.ad,
      kasa: o.kasa,
      populerlik: o.populerlik,
      cirakTeslim: o.cirakTeslim
    });
  });

  dinle('sohbet', (mesaj) => {
    const kanal = socket.data.kanal;
    const o = kanal && havuzlar.get(kanal)?.get(socket.id);
    if (!o || !mesaj) return;

    const temiz = String(mesaj).trim().slice(0, 180);
    if (!temiz) return;

    io.to(kanal).emit('sohbet', {
      id: socket.id,
      ad: o.ad,
      mesaj: temiz,
      zaman: Date.now()
    });
  });

  dinle('disconnect', () => {
    const kanal = socket.data.kanal;
    if (!kanal) return;
    odadanCikar(kanal, socket.id);
    socket.to(kanal).emit('oyuncu-ayrildi', { id: socket.id });
    kanalDurumuGonder(kanal);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kıraathane Açık Lobi: http://localhost:${PORT}`);
});