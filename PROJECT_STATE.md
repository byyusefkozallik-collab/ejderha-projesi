# PROJECT_STATE — Ejderha Projesi Teknik Devir-Teslim Belgesi

> **Stack:** Three.js `0.160.0` · Vite `6.2` · PeerJS `1.5.5` (WebRTC P2P) · Vitest `5.1.2` (ES Modules, harici ses/doku dosyası yok — %100 prosedürel Web Audio + Canvas/GLSL)
> **Repo & Canlı URL:** `https://github.com/byyusefkozallik-collab/ejderha-projesi` (`main` → GitHub Actions → `https://byyusefkozallik-collab.github.io/ejderha-projesi/`)
> **Komutlar:** `npm run dev` · `npm run build` · `npm test` (6 paket / 44 test, ~0.6 sn)

---

## 1. Klasör ve Dosya Haritası

### Kök Dosyalar
- `index.html` — HUD, yetenek slotları (1–4), oyuncu HP/durum çubuğu, ESC menüleri (Ana, Ejderhalar, Haritalar, Çok Oyunculu, Ayarlar), davet banner'ı, F3 performans barı.
- `style.css` — Tüm HUD/menü stilleri; yüzen şarj barları gizli (sesli takip).
- `vite.config.js` — `base: './'`, `manualChunks`: `three-core`, `three-addons`, `map-bosphorus`, `map-mountain` (`src/maps/mountain*`).
- `vercel.json` · `package.json` — Derleme/deploy ve script tanımları.

### Giriş & Çekirdek (`src/main.js`, `src/core/`)
- `src/main.js` (1.429) — Renderer, kamera (TPS + sağ tık omuz üstü zoom + okçu sağ-omuz zoom), pointer lock, klavye/fare olayları, ana `animate` döngüsü, ESC/Ayarlar/MP UI bağlantıları, düşük FPS otomatik kalite düşürme.
- `src/core/combatConfig.js` (300) — Merkezi denge tablosu (`COMBAT_CONFIG`): tüm HP, pasif, çarpan, bekleme süresi, durum efekti ve yetenek sayıları + `registerDragonCombatConfig`, `registerAbilityConfig`.
- `src/core/combatStatus.js` (975) — Evrensel `createCombatEntity` + genişletilebilir `STATUS_REGISTRY` / `registerStatusEffect`: 9 durum efekti, hasar çarpanları, DoT, yavaşlatma/manevra cezası, kontrol kilidi, yeniden doğma.
- `src/core/debugBridge.js` (316) — **Admin Debug Köprüsü** (`window.__DRAGON_DEBUG__`): yalnızca `localhost`/`127.0.0.1`/`?debug=1` ortamında aktif (canlıda 0 yük). `?debug=1` iken sağ altta güvenli JSON komut/durum DOM paneli (`#dragon-debug-cmd`, `#dragon-debug-run`, `#dragon-debug-state`) açar (`setDragon`, `setMap`, `teleport`, `applyImpulse`, `applyStatus`, `simulateIncomingHit`, `healFull`, `setHover`, `setPaused`, `getState`).
- `src/core/graphicsConfig.js` (157) — 4 kalite profili (`ultra_low`, `low`, `medium`, `high`), `MAX_DPR <= 1.5`, yazılımsal GPU (`SwiftShader`/`llvmpipe`) otomatik algılama, `stepDownQualityForLowFps`.
- `src/core/postAndAtmosphere.js` (296) — `EffectComposer`, `UnrealBloomPass` (kalibrasyonlu), `ACESFilmicToneMapping`, dinamik PMREM ortam haritası, sahne geneli Aerial Perspective sis enjeksiyonu.
- `src/core/proceduralTextures.js` (780) — Prosedürel kaya/metal/boynuz normal+roughness haritaları + paylaşımlı `patchTriplanarRockDetail` (tek shader anahtarı `trirock6` — 0 recompile).
- `src/core/environment.js` (497) — Boğaz haritası gökyüzü, günün saati (Gündüz/Gün Batımı/Gece), hava durumu (Güneşli/Yağmurlu/Fırtına), `envState.sunDir` / `isNight`.
- `src/core/decals.js` (431) — Havuzlu zemin izleri (yanık, buz, asit, lav, ayak/kayma izi); arazi eğimi/yükseklik farkı uyumlu.
- `src/core/landmarks.js` (664) — Boğaz simge yapıları ve Dikey Dağ anıtları (`buildMountainHeroMonuments`).
- `src/core/audio.js` (1.180) & `src/core/windAudio.js` (606) — %100 Web Audio API prosedürel ses motoru (kanat çırpma, rüzgar, lav/buhar, tüm 5 ejderha yetenek sesleri, **sesli şarj eşik takip sinyalleri** `playChargeMilestoneCue`).
- `src/core/events.js` (94) — Olay veriyolu (`WORLD_EVENTS.IMPACT`, `DRAGON_CHANGED`, `MAP_CHANGED`).
- `src/core/perfMonitor.js` (76) — F3 FPS / ms / DPR / DrawCall / Bellek sayacı.
- `src/core/assetLoader.js` (133) — Yardımcı yükleyici.

### Aktörler — Ejderha Çekirdeği (`src/actors/`)
- `src/actors/dragonSystem.js` (164) — İnce ejderha orkestratörü (`createDragonSystem`); tüm alt sistemleri bağlar, `setInputSource` ve `registerAnimLayer` dışa açar.
- `src/actors/dragonRig.js` (779) — Paylaşımlı 3D ejderha iskeleti (`buildDragonRig`, dirsek `elbow` + bilek `wrist` + `handAnchor` eklemleri, savaşçı zırhı), 256px prosedürel pul dokuları (`createDragonScaleTextures`), SSS + damar kanat zarı shader'ı, 0-recompile `applyRigTheme`.
- `src/actors/dragonFlight.js` (657) — Saf uçuş/hover/iniş/kayma/flare/120° hortum dönüşü/sub-step çarpışma/dış itme (`applyExternalImpulse`, `MAX_EXTERNAL_SPEED = 30`) ve `NaN` siyah ekran kalkanı. Ham klavye tuşu yok — yalnızca `FlightInput`.
- `src/actors/dragonAim.js` (107) — Saf boyun/kafa/çene nişan matematiği (`AIM_LIMITS`: ±80° yaw, -78°/+52° pitch), okçu yan duruş telafisi, Buz 1 kılıç kafa takibi.
- `src/actors/dragonAnim.js` (736) — Kanat çırpma/katlama/frenleme, kuyruk, bacaklar, özel silah pozları (Alev Oku yan okçu duruşu, Rüzgar Kılıcı İaijutsu 1–3, Şimşek Mızrağı cirit), gövde parıltısı, contrail şeritleri + 0-GC öncelikli **`registerAnimLayer(id, fn, { priority })`**.
- `src/actors/inputSources.js` (155) — 0-GC `FlightInput` normalleştirici + `createHumanInputSource`, `createEmptyInputSource`, `createNetworkInputSource`, `createScriptedInputSource`.
- `src/actors/dragonActor.js` (281) — Evrensel `DragonActor`: `wrapLocalPlayerAsActor` (yerel oyuncu) + `createAutonomousDragonActor` (DOM'suz, `headless` destekli, gelecek AI botlar/sandbox için hazır).
- `src/actors/remoteAvatar.js` (397) — Çok oyunculu uzak 3D ejderha + 7 senkronize el/ağız silahı (Ağız küresi, Buzul Kılıcı, Alev Oku `NormalBlending`, Şimşek Mızrağı, Şimşek Atılışı konisi, Rüzgar Kılıcı, Rüzgar Dalış kubbesi), 0 dinamik `PointLight`, tam `dispose`.
- `src/actors/dragonShowcase.js` (197) — ESC ejderha vitrini offscreen kart renderer'ı (tam `dispose`).

### Savaş & Çok Oyunculu (`src/combat/`, `src/net/`)
- `src/combat/combatCore.js` (346) — İnce savaş orkestratörü: ejderha/slot seçimi, nişan ışını (`getDragonAimDirection`), arka plan ejderha/doku prewarm.
- `src/combat/targeting.js` (194) — Genişletilebilir hedef motoru: **`registerTargetProvider(fn)`**, küre/ışın/alan sorgusu, hasar yönlendirme, radyal ve silindirik rüzgar itmesi.
- `src/combat/fxPools.js` (260) — 0-GC `InstancedMesh` efekt havuzları (240 yüzey parçacığı, 120 su buharı, 120 şarj kıvılcımı — toplam 3 sabit draw call).
- `src/combat/testDummies.js` (279) — F4/F5 talim kuklaları (3 sabit + 1 devriye; 9 durum efekti + Duvar Çarpması uyumlu).
- `src/combat/combatHud.js` (426) — Saf DOM/HUD katmanı: slot cooldown barları, değişiklik bazlı (dirty-checked) oyuncu/hedef HP plakaları, yüzen hasar sayıları, gizli şarj barı → sesli eşik takipçisi.
- `src/net/multiplayer.js` (538) — PeerJS WebRTC P2P oda motoru (6 haneli oda kodu, `?room=KOD` otomatik davet linki, Host/Client topolojisi, profil/harita/vuruş/VFX rölesi, `extractRoomCode`).
- `src/net/remoteSync.js` (527) — Uzak oyuncuların 60 FPS interpolasyonu, `NaN` korumalı `Vector3` itme aktarımı, `cameraFx.hitShake`, 4 sn yerel ölüm/doğuş döngüsü, ağ snapshot'ı.
- `src/net/remoteVfx.js` (710) — Tüm 20 yetenek için 0 dinamik `PointLight`'lı uzak VFX oynatıcısı.

### Ejderhalar (`src/dragons/`)
- `src/dragons/registry.js` (41) — 5 ejderha kayıt defteri (`fire`, `frost`, `lightning`, `venom`, `wind`).
- `src/dragons/elementalMorphs.js` (676) — Element bazlı gövde ek parçaları (boynuz, sırt kristalleri, kanat/kuyruk süsleri).
- `src/dragons/fire.js` (2.861) · `frost.js` (2.029) · `lightning.js` (2.266) · `venom.js` (1.915) · `wind.js` (2.612) — 5 ejderhanın 4'er yetenek kontrolcüleri, özel shader ve havuzları.
- `src/dragons/dragonBase.js` (6) & `src/dragons/combatCore.js` (2) — Geriye dönük uyumluluk re-export cepheleri.

### Haritalar (`src/maps/`)
- `src/maps/mapManager.js` (115) — Harita katalog ve yükleme/temizleme yöneticisi (`bosphorus`, `mountain`).
- `src/maps/bosphorus.js` (1.412) — İstanbul Boğazı (köprüler, Kız Kulesi, şehir, su shader'ı) — **dondurulmuş**.
- `src/maps/mountain.js` (2) — Uyumluluk cephesi → `src/maps/mountain/index.js`.
- `src/maps/mountain/`: `index.js` (170), `config.js` (461), `specs.js` (616), `atmosphere.js` (579), `collision.js` (938), `terrainAndLava.js` (1.178), `skyIslands.js` (1.414), `cavesAndWaterfalls.js` (2.162).

### Otomatik Testler (`tests/` — 6 paket, 44 test)
- `tests/staticHealth.test.js` (12) — 0-recompile `applyRigTheme`, `trirock6`, 0 dinamik `PointLight`, `hitShake`, `NaN` koruması, `NormalBlending`, ince orkestratör satır limitleri, ham DOM tuş yasağı.
- `tests/combatStatus.test.js` (7) — 9 durum efekti dolum/hasar/bitiş/sıfırlama.
- `tests/targeting.test.js` (6) — `registerTargetProvider`, küre/ışın/alan, rüzgar itmeleri.
- `tests/flightAndImpulse.test.js` (7) — `COMBAT_CONFIG`, `MAX_DPR`, `extractRoomCode`, `applyExternalImpulse`, `NaN` kurtarma, flare→hover, `AIM_LIMITS`.
- `tests/actorAndInput.test.js` (6) — 0-GC `HumanInput`/`ScriptedInput`/`NetworkInput`, headless `DragonActor` uçuş + hedefleme + şok kilidi, `registerAnimLayer` öncelik sırası.
- `tests/mountainCollision.test.js` (6) — Zirve Arenası, Büyük Mağara SDF, Büyük Göl Adası yürünür su, pusu kovuğu zemini, `clipCameraRay`, uçtan uca `createMountainMap` + 5 bölge `update`/`resolveDragonCollision`/`dispose`.

---

## 2. Mimari ve Kod Amacı

- **Oyun Döngüsü (`src/main.js`):**
  - Tek oyunculu duraklatmada (`isPaused && !mpOnline`) 3D sahne yeniden çizilmez (ESC anlık açılır, 0 GPU yükü).
  - Akış sırası: `playerActor.getInputSource().sample()` → `dragonSys.updateDragon(dt, elapsed, flightInput)` → `updateCamera(dt, elapsed)` → `combat.updateCombat(dt, elapsed, activeKeys, camera)` → `mp.sendPlayerState` (online ise) → `envSys.update` (Boğaz'da) → `mapManager.update` → `decals.update` → `postAtmo.rebuildEnvironmentMap` (histerezisli) → `postAtmo.render()` → `perfMonitor.update` → `debugBridge.update`.
- **Giriş & Kontroller:**
  - `W/S`: Dalış/tırmanış (uçuş), ileri/geri (hover & yer) · `A/D`: Dönüş · `Shift`: Hızlanma / Hover yüksel · `Ctrl`: Hover alçal · `Space`: Hover aç/kapa veya yerden anında kalkış · `C`: Yakın mesafe iniş.
  - `1/2/3/4`: Yetenek slotu · `F` (veya Sol Tık): Yetenek kullan/şarj et · `Sağ Tık`: Nişan/omuz üstü zoom (veya Alev Oku sağ-omuz nişanı / Rüzgar 2 hortum / Yıldırım 4 mızrak atış).
  - `ESC`: Menü · `F3`: Performans barı · `F4`: Talim kuklaları aç/kapa · `F5`: Kuklaları önüne çağır.
- **Genişletilebilirlik Sözleşmeleri:**
  - `targeting.registerTargetProvider(fn)` — Yeni hedef kaynakları (bot/boss) tek satırda tüm 20 yetenekle çalışır.
  - `dragonSys.registerAnimLayer(id, fn, { priority })` — Yeni özel poz/ultiler `dragonAnim.js`'e dokunmadan eklenir.
  - `createAutonomousDragonActor` + `InputSource` — Gelecekteki AI botlar insan oyuncuyla aynı uçuş ve savaş çekirdeğini paylaşır.
- **Performans Yaklaşımı:** `InstancedMesh` 0-GC efekt havuzları, 0 dinamik `PointLight`, 0-recompile tema değişimi, arka planda kademeli ejderha prewarm, dirty-checked DOM, `MAX_DPR <= 1.5`, otomatik düşük FPS kalite düşürme (`< 18 FPS`, 4 sn).

---

## 3. Mevcut Çalışan Sistemler

### Uçuş Modları (`dragonFlight.js`)
- **Uçuş (`airborne`):** Dalışta hızlanma, `Shift` cruise (`68 m/s`), `> 95 m/s` aşırı hızda geniş dönüş yayı, 10'a kadar sub-step tünelleme koruması.
- **Süzülme (`hoverMode`):** Dikey dik duruş, `Shift/Ctrl` irtifa, `W/S` 28 m/s ileri/geri.
- **Yer & Kayma (`grounded`, `isSliding`):** Dört ayak üstünde doğal yatay yürüyüş; yüksek hızlı inişte kayma + çift iz + sürtünme sesi.
- **Özel Manevralar:** Rüzgar 2 kuadratik frenleme (`triggerWindFlare` → hover) ve 120° kavisli hortum dönüşü (`triggerWindTornadoSpin` → hover).

### 5 Ejderha & 20 Yetenek (`COMBAT_CONFIG`)
1. **Alev — Kor Hiddeti (`1120 HP`, yanan hedefe +%12 Alev hasarı):**
   - `1` **Alev Topu:** 1x→3x şarj (`56–210` hasar, `%25–75` Yanma Barı).
   - `2` **Alev Nefesi:** Geniş/görkemli sürekli püskürtme (`42 DPS`, `34/sn` Yanma).
   - `3` **Meteor Yağmuru:** 3 aşamalı ağızda ısı küresi toplama (`1`: 6 top, `2`: 11 top, `3`: 6 sn boyunca `0.24 sn` aralıkla volkan püskürtme; ilk top daima nişana, diğerleri geri tepmeli dar dağılımlı; yerde Dağ lavı dokulu lav havuzları).
   - `4` **Alev Oku (Sukuna Fuga):** Yalnızca Hover; simetrik yan okçu duruşu + dirsek/bilek eklemleri (yalnızca Sağ Tık basılıyken gövde fareyi takip eder, serbest bakışta ok incelenebilir); `NormalBlending` mat→canlı sarı-turuncu-kırmızı geçiş; `%50+` spiral alev çizgileri; 5 sn atılmazsa hasarsız patlama; 130 m düz → balistik düşüş; havada kesintisiz 3 katmanlı alev izi; **yerde çarpınca** `0.14 sn` içe çekim → ince/uzun GLSL burgu alev sütunu + çift şok halkası + 28 alev çizgisi; **havada hedefe çarpınca** sütunsuz 3D kaynayan GLSL alev küresi + isli kara duman halesi + 32 radyal 360° kıvılcım.
2. **Buz — Buzul Zırhı (`1250 HP`, -%10 alınan hasar, `0.96x` hız/dönüş):**
   - `1` **Buzul Kılıcı (Adula):** İlk `F` ağızda 0.5 sn'de kılıç oluşturur (kabza solda), sonraki `F`'ler 3'lü yay kesme kombosu (`68/76/108` + yakın mesafe bonus); slot değişince parçalanma efekti; kar beyazı + koyu buz mavisi hilal dalga & dökülen kristaller.
   - `2` **Buz Nefesi:** Geniş/yoğun mat soğuk toz & donmuş sis (`NormalBlending`, parlama/blur yok, görselle birebir hitbox; `56 DPS`, `36/sn` Donma).
   - `3` **Kar Fırtınası:** Havada `1x` (`145` hasar), yerde tam `2x` genişlik (`185` hasar, direkt Donma).
   - `4` **Yatay Buzul Hortumu (Ulti):** Hover'da dışarıdan kar/hava girdabı çekip küre toplar, etrafta `1x` görsel patlama + pompalı gibi genişleyen 4 renkli yatay buz hortumu (`86 DPS`, `48/sn` Donma, itme).
3. **Yıldırım — Aşırı Yük (`940 HP`, +%6 hız/manevra):**
   - `1` **Yıldırım Mızrağı:** %100/200/300 → 1/2/3 ardışık top (`74` hasar, `%30` Şok, 3x isabet direkt Çarpılma).
   - `2` **Yıldırım Lazeri:** 2 sn şarj, `118 DPS`, Yüklü hedefe `x1.40`.
   - `3` **Şimşek Atılışı:** `%300` uçuş hızı, ~2.5 sn enerji, Mach konisi.
   - `4` **Büyük Şimşek Mızrağı:** Hover'da cirit duruşu, 2 sn şarj + 3 sn Sağ Tık fırlatma penceresi, `245` direkt / `110` alan + saçılan 3D yıldırımlar.
4. **Zehir — Toksik Metabolizma (`1000 HP`, +%5 manevra, zehirli düşman yakında `+12 HP/sn`):**
   - `1` **Duman / Yeşil Alev:** Gaz (`18 DPS`) + Dumanlı hedefte Yeşil Alevle patlama kombosu.
   - `2` **Duman Patlaması & Duman Formu:** Şarjlı alan patlaması + Aşınma (`+%25`) + yarı saydam duman formu.
   - `3` **Toksik Kozalar:** Maks 6 neon yeşil mayın, 7.'de 1. patlar; **Asit** uygular (`+%20` hasar + `20 DPS`, 4 sn).
   - `4` **Bulaşıcı Sıvı:** Asit yeşili küre, yakın geçiş + direkt patlama; **Zehir** uygular (`%1.5 MaxHP/sn`, 6 sn) + `%15` yavaşlatma.
5. **Rüzgar — Gök Hakimiyeti (`960 HP`, +%10 hız, +%18 çeviklik):**
   - `1` **Rüzgar Okları:** Hızla ölçeklenen `1x/2x/4x` oklar.
   - `2` **Dalış Kalkanı & Fırtına Dalgası / Hortum:** -%45 hasar dalış kubbesi + itme dalgası; Sağ Tık+F ile 3D hortum girdabı.
   - `3` **Dev Rüzgar Kılıcı:** 3 aşamalı İaijutsu kından çekip kesme (`85/135/195` + yakın mesafe bonus + sert itme).
   - `4` **Basınçlı Rüzgar Topu:** Hızlı küre, manuel `F` ile havada patlatma + Hortum sinerjisi.

### Global Durum Efektleri (`combatStatus.js`)
- **Yanma (Alev):** `%100` dolunca tutuşur (`20` ani + `%2.5 MaxHP/sn`); yerde dururken sönmez, uçuşta hızla orantılı (~2 sn'de) rüzgarla söner.
- **Donma (Buz):** Ağır manevra/dönüş cezası (`%68` tavan) + hareket yavaşlatma (`%34`); `%100` dolunca anında `%4.5 MaxHP` hasar + 5 sn boyunca **tüm hasarlara `+%15`**.
- **Çarpılma (Yıldırım):** `%100` dolunca `50` sabit hasar + `1.5 sn` kontrol kilidi (dümdüz ileri uçar, hedef başı 10 sn bağışıklık).
- **Gaz / Dumanlı · Asit · Zehir · Aşınma (Zehir):** Gaz (`-%8` hız, `5 DPS`), Asit (`+%20` hasar, `20 DPS`, 4 sn), Zehir (`%1.5 MaxHP/sn`, 6 sn), Aşınma (`+%25` hasar, 5.5 sn).
- **Duvar Çarpması:** Rüzgar itmesiyle `>= 14 m/s` duvara çarpma → `+110` ek hasar.

### Haritalar & Atmosfer
- **İstanbul Boğazı (`bosphorus.js`):** Yatay harita, köprüler, Kız Kulesi, dinamik gün saati/hava — dondurulmuş.
- **Dikey Dağ (`src/maps/mountain/`):**
  - **Lav Tabanı (`0–285 m`):** GLSL akışkan magma denizi, 8 dev eğik lav kulesi (yalnızca yan duvarlarda 3 kademeli ısı geçişi, konma kayalarının üstü parlamaz), 80 bazalt ada, sis altı Pusu Mağaraları (zemin destekli).
  - **Sis Kuşağı (`285–350 m`):** 5 katmanlı opak sis (merkez katman `depthWrite: true`, altı görünmez).
  - **Mağaralar (`372–870 m`):** Büyük İki Taraflı Mağara (420 m kubbe, 3 katlı şelale platosu, yeraltı gölü) + Üst Şelale Mağarası + S-kavisli uçulabilir şelale bacası. Mağara ortam aydınlığı yüksek ve göz adaptasyonlu yumuşak geçişli; dış güneş yansıması sıfırlanır.
  - **Orta-Üst Kuşak (`350–955 m`):** Geniş yayılımlı Avatar Sky Islands + sarmaşık köprüler + **Büyük Göl Adası** (sığ→derin yürünür göl tabanı + 2 ince şelaleli besleyici ada) + Satürn asteroit halkası.
  - **Zirve Arenası (`1122 m+`):** Uzay geçişi, yıldızlar, 5 kavisli monolit ve antik ejderha sunak kapısı.

---

## 4. Düzeltilmiş Kritik Bug'lar ve Kısıtlar (Tekrar Bozulmamalı!)

- **Ejderha değişiminde 15–20 sn donma:** `applyRigTheme` içinde `[scaleMat, coreMat]` için `needsUpdate = true` **ASLA** kullanılmaz (dokular baştan bağlıdır).
- **Dağ haritasında 15–20 sn donma:** `patchTriplanarRockDetail` tüm kaya stilleri için tek program anahtarı (`trirock6`) kullanır.
- **PvP itmede siyah ekran:** `applyExternalImpulse` hem `Vector3` hem `(x,y,z)` kabul eder, `Number.isFinite` korumalıdır ve `MAX_EXTERNAL_SPEED` ile tavanlıdır; `dragonFlight.js` her karede konum ve hız `NaN` kontrolü yapar.
- **Yıldırım şoku / PvP vuruşta kalıcı ekran titremesi:** Darbe titremesi otomatik sönümlenen `cameraFx.hitShake` ile çalışır (`shakeIntensity = Math.max(...)` yasak); şok/ölüm/pause anında görsel durum sıfırlanır.
- **Göz alan parlama & karanlıkta gövde parlaması:** Gece yapay gövde parlaması kaldırıldı; Buz Nefesi ve Alev Oku (`fire.js`, `remoteAvatar.js`) `NormalBlending` kullanır.
- **Buz yetenekleri hitbox taşması:** Buz Nefesi ve Buz yeteneklerinin hitbox'ı görsel sınırlarla birebir hizalıdır.
- **Yerde yürüme animasyonu & pusu kovuğu:** Yerdeyken dik duruş kapatılır (`uprightBlend = flight.hoverBlend`); pusu kovukları `getLandingSupportHeight` döndürür; Büyük Göl Adası göl ortasında bile yürünür destek verir (`evalGrandIslandSurfaceY`).
- **Ekrandaki yüzen şarj barları:** Tüm yan şarj barları bilinçli olarak gizlenmiştir; dolum takibi yalnızca ses efektleriyle (`playChargeMilestoneCue`) yapılır (alttaki 1–4 slot yazıları korunur).
- **Dağ haritası `decorativeRocks` & `inMistFactor`:** Aşama 4–5'te yakalanıp `collision.js`/`index.js`/`atmosphere.js` içinde sabitlendi ve `mountainCollision.test.js` ile kilitlendi.

---

## 5. Bilinen Sorunlar / Darboğazlar

- **Büyük Ejderha Dosyaları:** `fire.js` (2.861), `wind.js` (2.612), `lightning.js` (2.266), `frost.js` (2.029), `venom.js` (1.915) ve `cavesAndWaterfalls.js` (2.162) ile `main.js` (1.429) hâlâ görece uzundur — düzenlerken yalnızca hedef fonksiyon aralığını oku.
- **Üçüncü Parti Konsol Uyarısı:** İlk yüklemede tek seferlik zararsız `THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN` uyarısı düşebiliyor (oynanışı veya `hasNaN` sağlığını etkilemiyor; muhtemelen ilk kare öncesi boş `InstancedMesh`/ribbon buffer'ı).
- **WebRTC / PeerJS:** Genel PeerJS sinyal sunucusuna bağlıdır; çok katı kurumsal/mobil simetrik NAT ağlarında TURN sunucusu olmadan bağlantı gecikebilir.
- **Yazılımsal GPU / Eski Tarayıcılar:** `ultra_low` profili ve düşük FPS otomatik düşürme aktif, ancak tarayıcı donanım hızlandırması kapalıysa FPS düşük kalabilir.

---

## 6. Gelecek Vizyonu ve Yol Haritası (Henüz Eklenmemiş)

- **AI Botlar & 50'li Sandbox Modu:** Çekirdek hazır (`createAutonomousDragonActor` + `InputSource` + `targeting.registerTargetProvider`). Sıradaki iş yalnızca `BotInput` / AI karar beyni (devriye, takip, kaçınma, yetenek kullanma) ve isteğe bağlı hafif LOD/sürü yöneticisi yazmak.
- **Yeni 6. Ejderha veya Özel Animasyonlu Ultiler:** `COMBAT_CONFIG` (`registerDragonCombatConfig`), `registry.js` ve `dragonSys.registerAnimLayer(...)` üzerinden çekirdeğe dokunmadan takılabilir.
- **Çok Oyunculu Geliştirmeleri:** Özel oda ayarları (harita kilidi, skor tablosu, takım/FFA modları), gerekirse kendi hafif sinyal/TURN sunucusu.
- **Görsel & Model Yükseltmeleri:** Ejderha gövde/kafa model detayı, isteğe bağlı yeni yetenek cilaları, yeni haritalar (`mapManager.js` katalog üzerinden).
