# SFX_HANDOFF — Ejderha Projesi Ses Efekti Sistemi ve Devir-Teslim Raporu

> **Durum:**
> - **Alev Ejderhası (`fire`) tamamlandı:** Commit `a944f54` (`origin/main`).
> - **Yıldırım Ejderhası (`lightning`) Aşama 1 tamamlandı & GitHub'a push edildi:** `public/sfx/lightning/`. *(Yetenek 3 ve 1–2 bar dolumları kullanıcı kararıyla ertelendi.)*
> - **Buz Ejderhası (`frost`) Aşama 1 tamamlandı & GitHub'a push edildi:** **7 test paketi / 56 test geçti**, Vite derlemesi temiz (`public/sfx/frost/`). *(Yetenek 1 `blade_slash.mp3` last-hit-wins + Yetenek 4 `glacier_launch.mp3` Doppler'sız mesafe azalmalı & çarpışma/yaşam ömrüne bağlı; Yetenek 2/3, kırılma ve bar dolumları sonraki aşamada.)*
> - **Sıradaki Hedef:** Buz Ejderhası Aşama 2 veya sıradaki ejderha ses efektleri (aynı sistem ve kriterlerle).

---

## 1. Tamamlanan İşler

### A. Alev Ejderhası Pilot Seti (`public/sfx/fire/`)
| Dosya | Kaynak / ID | Oyun İçi Kullanım | Kırpma (`FIRE_SFX_TRIM`) |
|---|---|---|---|
| `fire_explosion.mp3` | Mixkit `#1705` (*Fuel explosion*) | Slot 1/3/4 **çarpma/patlama** (3D konumlu) | `0.00 – 2.65 sn` |
| `fire_breath.mp3` | Mixkit `#1333` (*Aggressive fire flame*) | Slot 2 **Alev Nefesi** (her `F`'de baştan başlar) | `start: 0.22`, `loop: 0.65 – 4.85 sn` |
| `fire_crackle.mp3` | Mixkit `#1330` (*Campfire crackles*) | Yanma / lav havuzu / aktif çember çıtırtısı | `0.25 – 23.40 sn` |
| `fire_swoosh.mp3` | Mixkit `#1328` (*Fire swoosh burning*) | Slot 4 **Alev Oku** fırlatma (erken çarparsa kesilir) | `0.10 – 1.05 sn` |
| `fire_charge.mp3` | Pixabay `#394355` (*Blazing Fire*, 48 kHz) | **Slot 1 & 3 ortak** bar dolma sesi | `3.25 – 12.45 sn` |
| `fire_arrow_charge.mp3` | Pixabay `#179130` (*Fireball Whoosh 6*, 48 kHz) | **Slot 4 özel** bar dolma (1 kez çal → son 0.5 sn döngü) | `start: 0.50`, `loopStart: 3.10`, `end: 3.60 sn` |
| `LICENSE.txt` | Mixkit Free & Pixabay Content License kayıtları | Telif/lisans kaydı | — |

### B. Yıldırım Ejderhası Aşama 1 Seti (`public/sfx/lightning/`)
| Dosya | Kaynak / ID | Oyun İçi Kullanım | Kırpma & Geçiş (`LIGHTNING_SFX_TRIM`) |
|---|---|---|---|
| `spear_impact.mp3` | Pixabay `#228344` (*Cinematic Electricity Explosive Stinger - Energy Burst 1*, 48 kHz) | Slot 1 **Yıldırım Mızrağı** çarpması (3D + Doppler; **yeni çarpma öncekini keser**, son isabet tam çalar) | `0.40 – 2.20 sn`, `fadeIn: 0.02`, `fadeOut: 0.14` |
| `beam_charge_roar.mp3` | Pixabay `#503869` (*Thunder Dragon Voice - Electric Roar!*, 44.1 kHz) | Slot 2 **Mor Yıldırım şarj kükremesi** (bar dolmasına `2.5 sn` kala girer; `maxChargeTime: 3.0 sn`, ses `%30` kısıldı: `gain: 0.29`) | `0.90 – 3.50 sn`, `%48 → %100` (`fadeIn: 0.55`, `fadeOut: 0.18`) |
| `beam_main.mp3` | Pixabay `#161022` (*Thunder For Anime*, 44.1 kHz) | Slot 2 **Mor Yıldırım ana ışın** (`0.00 – 2.25 sn`, yerel oyuncuda `rate: 1.0`) | `0.00 – 2.25 sn`, `%50 → %100` (`fadeIn: 0.28`, `fadeOut: 0.20`) |
| `beam_tail.mp3` | Pixabay `#448567` (*Elemental Spell Impact (Electric)*, 48 kHz) | Slot 2 **Mor Yıldırım kuyruk** (`2.10 – 3.02 sn`, `0.15 sn` crossfade) | `0.00 – 0.92 sn`, `%45 → %100` (`fadeIn: 0.22`, `fadeOut: 0.24`) |
| `giant_spear_impact.mp3` | Pixabay `#341618` (*Scary Loud Lightning Thunder Cinematic Boom Blast*, 44.1 kHz) | Slot 4 **Büyük Şimşek Mızrağı** çarpması (3D + Doppler + hafif sub-bass) | `0.00 – 2.30 sn`, `fadeOut: 0.25` |
| `LICENSE.txt` | Pixabay Content License kayıtları | Telif/lisans kaydı | — |

### C. Buz Ejderhası Aşama 1 Seti (`public/sfx/frost/`)
| Dosya | Kaynak / ID | Oyun İçi Kullanım | Kırpma & Geçiş (`FROST_SFX_TRIM`) |
|---|---|---|---|
| `blade_slash.mp3` | Pixabay `#605633` (*Freeze Spell Magic Ice Frost Effect*, 44.1 kHz, 256 kbps) | Slot 1 **Buzul Kılıcı** 3'lü kombo (**monofonik / last-hit-wins**: yeni kesme öncekini keser, son vuruş tam çalar; pitch: `1.0 / 1.06 / 0.92`, yerelde `ctx.destination`, uzakta 3D) | `0.00 – 1.65 sn`, `fadeIn: 0.015`, `fadeOut: 0.14` |
| `glacier_launch.mp3` | Pixabay `#272426` (*Snow Storm Wind Ambience*, 44.1 kHz, 256 kbps) | Slot 4 **Yatay Buzul Hortumu** ulti akışı (yerelde `rate: 1.0` Doppler'sız, mesafeye bağlı azalır ve hortum duvara çarpıp/bitince kesilir; uzakta 3D + Doppler) | `0.00 – 6.40 sn`, `fadeIn: 0.10`, `fadeOut: 0.35` |
| `LICENSE.txt` | Pixabay Content License kayıtları | Telif/lisans kaydı | — |

### Güncellenen Çekirdek Dosyalar
- `src/core/audio.js` — `FIRE_SFX_TRIM`, `LIGHTNING_SFX_TRIM`, `preloadFireSfx`, `preloadLightningSfx`, **3D HRTF mekansal ses**, **343 m/s ses hızı gecikmesi**, **hava emilimi (lowpass)**, **Doppler etkisi**, `fadeIn`/`fadeInFrom` destekli `playSfxSample`, `fadeAndStopNode(..., atTime)`, monofonik `stopLightningSpearImpact`, 3 parçalı crossfade'li `scheduleLightningBeamChain`, `silenceAllAudio()`.
- `src/main.js` — Her kare `camera.updateMatrixWorld()` + `updateAudioListener(camera, dt)`.
- `src/dragons/fire.js` — Ağız çıkış sesleri kapalı, 3D konumlu patlama, taze nefes ve şarj sesleri.
- `src/dragons/lightning.js` — Slot 1 ağız çıkış prosedürel sesi kaldırıldı, Slot 1 & 4 çarpmaları hız vektörlü 3D seslere bağlandı, Slot 2 `maxChargeTime: 2.0 → 3.0 sn` (son `2.5 sn` kükreme + 3 parçalı ışın zinciri; MP3 yüklüyse eski prosedürel testere dişi ses **hiçbir koşulda** devreye giremez).
- `src/core/combatConfig.js` — Yıldırım Slot 2 açıklama yorumu `3 sn` şarj olarak güncellendi.
- `src/net/remoteVfx.js` — Uzak oyuncuların Alev (`burst`, `fire_arrow`, `fire_breath`) ve Yıldırım (`burst` → `rad >= 11 || p >= 1.6` ise `giantSpearImpact`, aksi halde `spearImpact`, `70 ms` rate-limit; `light_beam`, `2800 ms` rate-limit) efektleri 3D konumlu çalışıyor.
- `tests/audioSpatial.test.js` — Ses hızı gecikmesi, hava emilimi, Doppler, `FIRE_SFX_TRIM` ve `LIGHTNING_SFX_TRIM` doğrulama testleri (**4/4 geçti**).
- `.gitignore` — Geçici eleme klasörü `sfx-review/` ignore edildi.

---

## 2. Ses Motoru Çalışma Mantığı & Kritik Öğrenilen Dersler

1. **Hibrit Yaklaşım:** Rüzgar, kanat çırpma, yağmur ve eşik sinyalleri (`playChargeMilestoneCue`, `playFrostChime`) prosedürel Web Audio olarak kalır. Saldırı/patlama/sürekli yetenek sesleri `public/sfx/<element>/` altında MP3 olarak tutulur, `initAudio()` içinde asenkron yüklenir.
2. **Ortak 3D Akustik Altyapısı:**
   - `computeSpatialAcoustics(worldPos, worldVel, opts)` — **343 m/s ses hızı gecikmesi** (`maxDelay = 0.85 sn`), **hava emilimi** (`18 kHz → 750 Hz`), **Doppler** (`0.76x – 1.26x`).
   - `createSpatialOutput(worldPos, worldVel, opts)` — HRTF `PannerNode` + `airFilter` zinciri. Çarpışma, fırlatılan alan etkileri ve uzak oyuncu efektleri mutlaka buradan geçmeli.
3. **⚠️ KRİTİK DERS (Yıldırım'da Yakalandı):**
   - **Yerel oyuncunun kendi ağzına bağlı sürekli yeteneklerde (lazer/nefes/ışın) `createSpatialOutput(mouthPos, null)` KULLANMA!** İleri uçarken (`~38 m/s`) kamera ağıza yaklaşıyor gibi hesaplanıp Doppler `~1.12x` çıkıyor, `3.0 sn`'lik ses `~2.69 sn`'de erken bitip `~0.3 sn` boşluk bırakıyor; sabit launch panner'ı da uçarken kendi sesini kısıyor.
   - **Doğru çözüm:** Yerel sürekli yeteneği `rate = 1.0` ve `ctx.destination` olarak çal; yalnızca **uzak oyuncuların** (`remoteVfx.js`) sürekli yeteneklerini `createSpatialOutput` ile 3D yap.
   - Ayrıca MP3 buffer yüklendiğinde (`audio.<elem>SfxBuffers.<key>`), `lightningBeamSfxActive` gibi geçici bayraklara güvenerek eski prosedürel osilatörü **geri açma**; MP3 yüklüyse prosedürel yedek kalıcı olarak susmalı.
4. **Çoklu / Ardışık Çarpma Kuralı (Last-Hit-Wins):**
   - Yıldırım 1 gibi kısa aralıklı çoklu atışlarda (`0.16 sn`), yeni çarpma sesi başladığında önceki aktif çarpma node'u `fadeAndStopNode(..., 0.035, spatial.startTime)` ile yumuşakça kesilir; böylece sesler çamurlaşmaz ve en son çarpma tam oynar.

---

## 3. Aranan Seslerdeki KESİN Kriterler (Altın Kurallar)

### A. Ses Kalitesi ve Karakter
1. **Gerçekçi ve sinematik ton:** Ağır baslı, dolgun, film/oyun kalitesinde sesler. **Öncelikli kaynak: Pixabay Sound Effects (`44.1 / 48 kHz`, `256 kbps`, stereo, girişsiz doğrudan CDN MP3).** Mixkit yalnızca kaliteli/temiz aday varsa destekleyici olarak kullanılır.
2. **Temaya %100 sadakat:** Synth sireni, EDM wobble/riser, büyülü peri/arp çınlaması, korku korosu, fabrika/trafo vızıltısı, yanıltıcı yağmur kayıtları **kesinlikle elenir**.
   - **Buz (`frost`)** için her sesin içinde gerçekçi **buz kırılması / kristal çınlama / keskin soğuk rüzgar / buzul çatlaması / ağır kar fırtınası** karakteri olmalı.
3. **Dinleyerek eleme zorunludur:** Dosya başlıkları sıkça yanıltıcıdır *(ör. Yıldırım aramasında Mixkit'te "Fire spell with thunder" ve "Cinematic laser gun thunder" yağmur çıktı; "Shot light energy flowing" peri arpı çıktı)*. İndirilen **her aday** `read_file` ile gerçekten dinlenip elenmeli; kategori başına **Top 3 finalist** sunulmalıdır.
4. **Lisans:** Sadece girişsiz, tek tıkla indirilebilen ücretsiz lisanslar (**Pixabay Content License** / **Mixkit Sound Effects Free License**).

### B. Oyun İçi Ses Tasarımı Kuralları
5. **Ağızdan çıkış sesi kirliliği yapma:** Çarpışma/patlama sesi ana sestir.
6. **Her çarpma ve uzak oyuncu efekti 3D konumlu (Doppler + 343 m/s gecikme):** `createSpatialOutput(worldPos, worldVel)` kullan.
7. **Sürekli yeteneklerde boşluk/gecikme yasağı:** Her basışta kırpma başlangıcından taze başla; bırakınca/duraklatınca fade-out ile durdur (`silenceAllAudio()`).
8. **Çoklu ses birleştirme / crossfade:** Kullanıcı birden fazla sesi uç uca birleştirmek isterse `playSfxSample` içindeki `fadeIn` / `fadeInFrom` / `fadeOut` ve `startTime` zamanlayıcısını kullan.

### C. Önizleme Aracı ve UX Kuralları
9. **Tek dosyalık, base64 gömülü HTML:** Finalist MP3'ler `sfx-review/<dosya>.html` içine **base64 `data:audio/mpeg;base64,...`** olarak gömülür.
10. **Saniye kırpma (Başla – Bitir) arayüzü zorunlu:** Her kartta Başla/Bitir sürgüleri + sayısal giriş + vurgulu aktif aralık + **Aralığı Döngüle** + **Bu sesi seç** + `execCommand('copy')` yedekli **Seçimi Kopyala** (`trim_start` ve `trim_end` dahil).
11. **Doğrudan tıklanabilir link:** Her seçim ekranı cevabın **en üstünde** `[dosya.html](file:///c:/Users/Deneme/Desktop/Ejderha%20Projesi/sfx-review/dosya.html)` bağlantısıyla verilir.
12. **⚠️ GitHub'a otomatik kayıt YASAK (önce kullanıcı testi):** İş tamamlanıp `npm test` + `npm run build` doğrulandığında **asla otomatik `git commit` / `git push` yapma**. Kullanıcı açıkça "kaydet / gönder / push et" demediyse yalnızca *"Değişiklikler henüz GitHub'a kaydedilmedi"* diye hatırlat ve başka bir işlem yapma (`sfx-review/` `.gitignore`'da kalır).

---

## 4. Standart İş Akışı (Pipeline)

1. `browser` subagent (`Model: "flash"`) ile Pixabay (ve gerekirse Mixkit) üzerinden kategori başına 8–10 aday ve doğrudan `.mp3` CDN URL'leri toplanır.
2. Python betiği (`sfx-review/` altında) adayları indirir (`BypassSandbox: true`) ve MP3 metadata (`duration_s`, `sample_rate`, `avg_bitrate_kbps`, `channels`, `kb`) çıkarır (`sfx-review/inspect_mp3.py` hazır).
3. Tüm adaylar `read_file` ile tek tek **dinlenip** elenir; kategori başına **Top 3** finalist + gerekçeli elenenler raporu hazırlanır.
4. Base64 gömülü, kırpma sürgülü HTML seçim aracı üretilir ve en üste tıklanabilir link koyulur.
5. Kullanıcı seçim + `[trim_start – trim_end]` saniyelerini verince:
   - `public/sfx/<element>/` altına kopyalanır, `LICENSE.txt` yazılır.
   - `src/core/audio.js`, `src/dragons/<element>.js`, `src/net/remoteVfx.js` ve `tests/audioSpatial.test.js` güncellenir.
   - `npm test` + `npm run build` doğrulanır (isteğe bağlı yerel sunucu `npm run dev`, `BypassSandbox: true`).
   - **Kapanış kuralı:** Kullanıcı test edip açıkça *"kaydet / push et"* demedikçe otomatik `git commit` / `git push` **yapılmaz**; yalnızca henüz GitHub'a kaydedilmediği hatırlatılır (`sfx-review/` `.gitignore`'da kalır).

---

## 5. Yeni Sohbet İçin Hazır: Buz Ejderhası (`frost`) Özeti

### Mevcut Yetenek Süreleri (`src/core/combatConfig.js`) & Kancalar (`src/dragons/frost.js`)
- **Yetenek 1 — Buzul Kılıcı:** 3'lü ardışık ağız kesmesi (`comboWindow: 1.55 sn`, `stepCooldown: 0.25 sn`, `fullCooldown: 2.0 sn`, kristal dalga hızı `135 m/s`, menzil `144/156/192 m`).
  - Mevcut kancalar: `playFrostBladeSlash(step)`, `playFrostShatter()`, `playFrostChime(1)`.
- **Yetenek 2 — Buz Nefesi:** Basılı tutmalı sürekli soğuk toz & donmuş sis (`range: 48 m`, hızlı Donma dolumu).
  - Mevcut kancalar: prosedürel `frostHumGain` (ayrı MP3 henüz yok).
- **Yetenek 3 — Kar Fırtınası:** Basılı tutmalı şarj (`cooldown: 9.5 sn`; havada 1x / yerde 2x genişlik + Donma patlaması).
  - Mevcut kancalar: `playBlizzardBurst()`, prosedürel `frostVacuumGain`.
- **Yetenek 4 — Yatay Buzul Hortumu (Ulti):** Hover şarj (`glacierChargeTime: 2.1 sn`, `minRatio: 0.45`, `duration: 3.6 sn`, `speed: 64 m/s`, `cooldown: 13.0 sn`, genişleyen yatay buz hortumu).
  - Mevcut kancalar: `playFrostGlacierLaunch()`, `playFrostChime(4)`, `playFrostShatter()`.

### Buz İçin Önerilen Ses Kategorileri *(başlamadan önce kullanıcıyla hangilerinin istendiğini netleştir!)*
1. **`frost_blade_slash`** — Yetenek 1 **Buzul Kılıcı** savurma / keskin kristal buz dalgası kesmesi *(3'lü komboya uygun, hızlı ve keskin)*.
2. **`frost_breath`** — Yetenek 2 **Buz Nefesi** sürekli soğuk sis / dondurucu rüzgar akışı *(yerel oyuncuda `rate: 1.0`, her basışta taze başlar)*.
3. **`blizzard_burst`** — Yetenek 3 **Kar Fırtınası** patlaması *(ağır buz/kar şok patlaması + soğuk fırtına kuyruğu, 3D konumlu)*.
4. **`glacier_launch` / `frost_shatter`** — Yetenek 4 **Yatay Buzul Hortumu** fırlatma/akış ve **buz kırılma (Donma patlaması)** sesi.
5. **Bar dolma sesleri** *(isteğe bağlı 2. aşama)* — Şarj/vakum ve Buzul Hortumu güç toplama sesleri.

### Yeni Sohbette Doğrudan Verilebilecek Başlangıç Komutu
> `SFX_HANDOFF.md dosyasını oku. Oradaki sistem, kriterler ve iş akışıyla Buz Ejderhası ses efektlerini bulup bana kırpmalı seçim ekranını hazırla. Önce hangi yeteneklerle başlayacağımızı netleşelim.`