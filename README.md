# Ejderha Projesi — 3D Ejderha Uçuş ve Savaş Simülasyonu

Three.js + Vite tabanlı, tarayıcıda yüksek FPS ile çalışacak şekilde optimize edilmiş 3D ejderha uçuş ve element savaş oyunu (İstanbul Boğazı & Dikey Dağ/Mağara haritaları).

## Özellikler
- **5 Özgün Element Ejderhası:** Alev, Yıldırım, Rüzgar, Buz ve Zehir — her biri kendine özgü anatomi, PBR pul normal haritası, arka ışık geçirgen kanatlar (sahte SSS), hıza bağlı 3D rüzgar izi şeritleri ve element yetenekleriyle.
- **2 Geniş Harita:**
  - **İstanbul Boğazı:** Çift katmanlı kayan normal haritalı Fresnel su shader'ı, Kız Kulesi, LED aydınlatmalı Boğaz köprüleri, trafik ve dinamik gün/hava (Gün Batımı, Öğle, Gece / Güneşli, Yağmurlu, Karlı).
  - **Dikey Dağ:** Lav tabanı, 8 dev eğik volkanik kule, görüş kesen 5 katmanlı sis kuşağı, gizli mağaralar, Büyük Mağara & Üst Şelale Mağarası (S-kavisli uçulabilir tünel), Satürn halkası uçan kaya kuşağı, uzay geçişi ve Zirve Arenası.
- **Seviye 2.5 Grafik & Performans:** ACESFilmic ton eşleme, kalibre `UnrealBloomPass`, FBM 2D bulut gökyüzü, sıcak atmosferik sis, `PMREMGenerator` ortam yansıması, `DPR <= 1.5` sınırı ve canlı `Düşük / Orta / Yüksek` grafik kalite profilleri.

## Yerel Geliştirme
```bash
npm install
npm run dev
```
Ardından tarayıcıda `http://localhost:5173/` adresini açın.

## Canlı Yayın (Deploy)
Proje statik Vite derlemesi (`dist/`) üretir ve **Vercel**, **Netlify** veya **Cloudflare Pages** üzerinde doğrudan yayına hazırdır:
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

```bash
npm run build
npm run preview
```

## Temel Kontroller
- **W / A / S / D / Space / Shift:** Uçuş, tırmanma, dalış ve hızlanma
- **Fare + Sağ Tık:** Sürekli kafa/nişan takibi; sağ tık kamera yakınlaştırma (zoom)
- **F:** Element saldırısı (nişangâh yönünde)
- **1 / 2:** Yetenek seçimi
- **T / H:** Zaman ve hava durumu değişimi
- **ESC:** Ejderha seçimi (3D vitrin), harita değişimi ve grafik kalite ayarları
- **F3:** FPS / DPR / Draw Call / GPU Bellek monitörü aç/kapa
