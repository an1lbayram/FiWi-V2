# 📶 FiWi V2 - Web Based Wi-Fi & Network Intelligence Manager

![React](https://img.shields.io/badge/React-19-blue?logo=react)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express)
![Socket.io](https://img.shields.io/badge/Socket.io-4-010101?logo=socketdotio)
![PWA](https://img.shields.io/badge/PWA-Ready-00f2fe)
![License](https://img.shields.io/badge/License-MIT-green)

**FiWi V2**, Windows sisteminizde kaydedilmiş Wi-Fi parolalarını görüntülemenizi, canlı ağ durumunu izlemenizi, yakın çevredeki Wi-Fi spektrumunu tarayıp kanal çakışma analizi yapmanızı, ağdaki aktif cihazları keşfetmenizi ve Wi-Fi güvenlik analizi gerçekleştirmenizi sağlayan yeni nesil, web tabanlı gelişmiş bir Wi-Fi & Ağ yönetim platformudur.

**React 19**, **Vite**, **Express**, **Socket.io** ve **PWA** mimarisiyle anlık QR kod üretimi, canlı ping & gecikme grafiği, masaüstü bildirimleri ve Türkçe/İngilizce dil desteği sunar.

---

## ✨ Özellikler / Features

- 🔑 **Kayıtlı Wi-Fi Parolaları (Saved Passwords):** Windows'ta kayıtlı tüm ağları, güvenlik türlerini ve açık parolaları görüntüleme, arama ve tek tıkla kopyalama.
- 📱 **Wi-Fi QR Kod Üretici (Fast Connect QR):** Herhangi bir ağ için anında QR kod üreterek mobil cihazlarla şifre girmeden tek tıkla Wi-Fi'ye bağlanma.
- 📡 **Canlı Bağlantı & Ping Takibi (Active Status & Latency):** Aktif Wi-Fi SSID, BSSID, sinyal gücü %, alım/iletim hızı (Rx/Tx Mbps), frekans bandı (2.4/5GHz), IP/DNS/Gateway detayları ve Socket.io ile canlı ping grafiği.
- 🔍 **Yakındaki Ağlar & Kanal Analizörü (Nearby Spectrum Scanner):** Çevredeki Wi-Fi ağlarını tarama, sinyal güçlerini karşılaştırma ve çakışmasız en temiz Wi-Fi kanalını (2.4 GHz & 5 GHz) öneren analizör.
- 💻 **Ağdaki Aktif Cihazlar (Subnet ARP Device Scanner):** Yerel ağdaki cihazları tarama, IP/MAC adresi ve üretici (Vendor lookup) tespiti (Apple, Samsung, Intel, TP-Link vb.).
- 🛡️ **Wi-Fi Güvenlik Analizi (Security Audit & Health Score):** Kayıtlı ağların şifre karmaşıklığını ve güvenlik protokollerini (WEP, WPA2, Open) analiz ederek 100 üzerinden Ağ Sağlık Skoru verme.
- 🌐 **TR / EN Çoklu Dil Desteği:** Türkçe ve İngilizce dilleri arasında anında ve kesintisiz geçiş.
- 📄 **Yedekleme & Dışa Aktarma (JSON Export):** Tüm kayıtlı profilleri ve güvenlik analiz raporunu JSON formatında dışa aktarma.
- 📲 **PWA & Mobil Uyumluluk:** Mobil cihazlar ve tabletlerde kusursuz çalışan responsive cam (glassmorphic) arayüz.

---

## 🚀 Kolay Kurulum

### Ön koşullar

- **Windows 10 veya Windows 11** (`netsh` ve PowerShell Wi-Fi işlemleri için gereklidir).
- **Node.js 18 veya üzeri** ve npm: [Node.js'i indirin](https://nodejs.org/) (npm, Node.js ile birlikte kurulur).
- Depoyu klonlamak için **Git**; Git yoksa GitHub'dan ZIP olarak indirip çıkarabilirsiniz.

### Adım adım kurulum

Komutları CMD veya PowerShell'de, proje kök dizininde sırayla çalıştırın:

1. Depoyu klonlayın ve proje dizinine geçin:

   ```bash
   git clone https://github.com/an1lbayram/FiWi-V2.git
   cd FiWi-V2
   ```

   ZIP indirdiyseniz terminali çıkardığınız `FiWi-V2` klasöründe açın.

2. Sunucu bağımlılıklarını yükleyin:

   ```bash
   cd server
   npm install
   cd ..
   ```

3. İstemci bağımlılıklarını yükleyip üretim derlemesini oluşturun:

   ```bash
   cd client
   npm install
   npm run build
   cd ..
   ```

   Alternatif olarak proje kökünde `npm run build` komutu da istemci bağımlılıklarını yükleyip derlemeyi oluşturur.

4. Proje kök dizininden sunucuyu başlatın:

   ```bash
   npm run server
   ```

   Bu, kök `package.json` içindeki `server` script'ini çalıştırır. Sunucu klasöründen başlatmak isterseniz `npm start` veya `npm run dev` komutlarını kullanabilirsiniz.

5. Tarayıcıda [http://localhost:3002](http://localhost:3002) adresini açın. Sunucu penceresini uygulamayı kullanırken açık bırakın.

İsteğe bağlı: Proje kökündeki `FiWi.bat` dosyası Windows'ta bağımlılık kontrolü, istemci derlemesi ve başlatma adımlarını otomatik yürütür.

### Geliştirme ve test komutları

- İstemci geliştirme sunucusu: `cd client` ardından `npm run dev` (Vite: `http://localhost:3000`).
- Sunucu testleri: proje kökünden `npm test --prefix server`.
- İstemci testleri: proje kökünden `npm test --prefix client`.
- Uçtan uca testler: kök bağımlılıklarını `npm install` ile yükledikten sonra `npm run test:e2e`.

---

## 📂 Proje Yapısı / Project Structure

```text
FiWi-V2/
├── FiWi.bat                  # Windows tek tıkla başlatma scripti
├── LICENSE                   # MIT Lisansı
├── README.md                 # Türkçe ve İngilizce belgelendirme
├── server/                   # Express + Socket.io backend (Netsh & Ağ Entegrasyonu)
│   ├── index.js              # Sunucu & REST API & Socket.io rotaları
│   ├── wifiService.js        # Netsh, IPConfig, ARP & Güvenlik Analizör servisi
│   └── package.json          # Sunucu bağımlılıkları
└── client/                   # React 19 + Vite + PWA frontend
    ├── public/               # Favicon & PWA Manifest
    ├── src/                  # React bileşenleri (Passwords, Active, Nearby, Devices, Audit, QRModal, Terminal)
    ├── vite.config.js        # Vite & PWA konfigürasyonu
    └── package.json          # İstemci bağımlılıkları
```

---

## 📄 Lisans / License

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.

**Geliştirici:** [Anıl Bayram](https://an1lbayram.vercel.app/) | [GitHub](https://github.com/an1lbayram)
