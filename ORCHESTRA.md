# ORCHESTRA — Çalışma ve Token Tasarrufu Kuralları

Bu proje (`Ejderha Projesi`, Three.js + Vite + PeerJS + Vitest) 30.000+ satıra ulaşmıştır. Yeni oturumlarda **minimum token**, **sıfır regresyon** ve **yüksek hız** için aşağıdaki kurallar zorunludur:

## 1. Kapsam Daraltma & Okuma Disiplini
- **Önce `PROJECT_STATE.md`'ye bak**, yalnızca görevin doğrudan ilgili olduğu 1–3 dosyayı ve hedeflenen fonksiyon aralığını oku.
- Kullanıcı açıkça istemedikçe tüm projeyi tarama veya büyük dosyaları baştan sona okuma.
- Düzenlemelerde dosyanın tamamını yeniden yazma; yalnızca değişen bloğu hedefleyen **minimal diff (`edit_file`)** uygula.
- Eski uyumluluk cephelerine (`src/dragons/dragonBase.js`, `src/dragons/combatCore.js`, `src/maps/mountain.js`) kod ekleme; doğrudan `src/actors/`, `src/combat/`, `src/maps/mountain/` altındaki hedef modüllere git.

## 2. Mevcut Sistemleri Koruma (Kırmızı Çizgiler)
- Çalışan sistemleri (uçuş/hover/iniş/kayma, 5 ejderhanın 20 yeteneği, 9 durum efekti, UI/ESC/Ayarlar, WebRTC çok oyunculu davet linki, İstanbul Boğazı haritası) bozma.
- **`src/maps/bosphorus.js` dondurulmuştur** — kullanıcı açıkça istemedikçe dokunma.
- **Performans & Görsel Kırmızı Çizgiler:**
  - Çalışma zamanında dinamik `new THREE.PointLight` ekleme (shader recompile FPS drop'u).
  - `applyRigTheme` içinde `needsUpdate = true` kullanma (0-recompile ejderha geçişi).
  - `devicePixelRatio` üst sınırı `<= 1.5` (`src/core/graphicsConfig.js`).
  - **Buz Nefesi** (`frost.js`) ve **Alev Oku + patlamaları** (`fire.js`, `remoteAvatar.js`) `THREE.NormalBlending` kuralını korur (göz alan beyaz blur/güneş patlaması yasak).
  - `dragonFlight.js` ve `dragonAnim.js` içine ham DOM klavye tuşu (`keys.KeyW`, `keys.ShiftLeft` vb.) ekleme; yalnızca `FlightInput` (`inputSources.js`) kullan.
  - Mağara içi göllerde dış güneş yansıması oluşturma.

## 3. Planlama & Tek Görev Kuralı
- İstek ağır veya mimari ise (yeni sistem, AI bot motoru, yeni harita, büyük refactor, multiplayer değişikliği) koda başlamadan önce **kısa, aşamalı bir plan** sun ve kullanıcı onayı al.
- **Tek seferde tek görevi** tamamla; kapsam dışına taşma.
- Büyük planlarda her aşamayı tek tek uygulayıp onay alarak ilerle.

## 4. Doğrulama & Kapanış Akışı
- Her kod değişikliğinden sonra kısa doğrulama yap:
  1. `npm test` (`Vitest` — 44 otomatik test, ~0.6 sn)
  2. `npm run build` (`Vite` üretim derlemesi, 0 hata)
  3. Gerekirse `http://localhost:5173/?debug=1` üzerinden DOM Admin Köprüsü (`#dragon-debug-cmd` / `#dragon-debug-state`) ile canlı `hasNaN: false`, `errorCount: 0` kontrolü.
- Kullanıcı canlı linkten (`https://byyusefkozallik-collab.github.io/ejderha-projesi/`) test ediyorsa, değişiklik onaylandığında veya istendiğinde GitHub `main` dalına commit + push yap (Pages ~30–60 sn içinde güncellenir).
- Bir özellik tamamlanıp kullanıcı tarafından onaylandığında, gerekirse **`PROJECT_STATE.md` dosyasını güncellemeyi teklif et**.
