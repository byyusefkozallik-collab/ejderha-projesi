import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Proaktif Statik Sağlık & Performans Korumaları (Regresyon Kalkanı)', () => {
  it('dragonRig.js applyRigTheme içinde PBR shader yeniden derleten needsUpdate = true olmamalı', () => {
    const code = readSrc('actors/dragonRig.js');
    const applyThemeMatches = code.match(/\[mats\.scaleMat,\s*mats\.coreMat\]\.forEach\([\s\S]*?\}\);/g) || [];
    expect(applyThemeMatches.length).toBeGreaterThanOrEqual(1);
    for (const block of applyThemeMatches) {
      expect(block).not.toContain('needsUpdate = true');
    }
  });

  it('proceduralTextures.js patchTriplanarRockDetail tek paylaşımlı program anahtarı (trirock6) kullanmalı', () => {
    const code = readSrc('core/proceduralTextures.js');
    expect(code).toContain('return `${base}|trirock6`;');
    expect(code).not.toContain('trirock6_${rockStyle}');
  });

  it('remoteVfx.js çalışma zamanında dinamik THREE.PointLight oluşturmamalı (0 FPS drop)', () => {
    const code = readSrc('net/remoteVfx.js');
    expect(code).not.toContain('new THREE.PointLight');
  });

  it('remoteSync.js PvP darbe titremesi için otomatik sönümlenen hitShake kullanmalı (takılı kalan shakeIntensity değil)', () => {
    const code = readSrc('net/remoteSync.js');
    expect(code).toContain('cameraFx.hitShake');
    expect(code).not.toContain('cameraFx.shakeIntensity = Math.max');
    const coreCode = readSrc('combat/combatCore.js');
    expect(coreCode).not.toContain('cameraFx.shakeIntensity = Math.max');
  });

  it('remoteSync.js gelen itmede NaN koruması (Number.isFinite) ve Vector3 kullanmalı', () => {
    const code = readSrc('net/remoteSync.js');
    expect(code).toContain('Number.isFinite(ix) && Number.isFinite(iy) && Number.isFinite(iz)');
    expect(code).toContain('dragonSys.applyExternalImpulse(new THREE.Vector3(ix, iy, iz))');
  });

  it('combat/combatCore.js ince orkestratör sınırında kalmalı (< 450 satır)', () => {
    const lines = readSrc('combat/combatCore.js').split('\n').length;
    expect(lines).toBeLessThan(450);
  });

  it('Kırmızı çizgi: Buz Nefesi ve Alev Oku NormalBlending kuralını korumalı', () => {
    const frostCode = readSrc('dragons/frost.js');
    const fireCode = readSrc('dragons/fire.js');
    expect(frostCode).toContain('THREE.NormalBlending');
    expect(fireCode).toContain('THREE.NormalBlending');
  });

  it('dragonFlight.js konum ve externalVelocity için NaN siyah ekran koruması barındırmalı', () => {
    const code = readSrc('actors/dragonFlight.js');
    expect(code).toContain('!Number.isFinite(flight.externalVelocity.x)');
    expect(code).toContain('!Number.isFinite(dragonRoot.position.x)');
  });

  it('remoteAvatar.js dinamik PointLight oluşturmamalı ve Alev Oku NormalBlending kuralını korumalı', () => {
    const code = readSrc('actors/remoteAvatar.js');
    expect(code).not.toContain('new THREE.PointLight');
    expect(code).toContain('THREE.NormalBlending');
  });

  it('actors/dragonSystem.js ince orkestratör sınırında kalmalı (< 200 satır)', () => {
    const lines = readSrc('actors/dragonSystem.js').split('\n').length;
    expect(lines).toBeLessThan(200);
  });

  it('dragonFlight.js ve dragonAnim.js ham DOM klavye tuşlarına (KeyW/ShiftLeft) bağımlı olmamalı', () => {
    const flightCode = readSrc('actors/dragonFlight.js');
    const animCode = readSrc('actors/dragonAnim.js');
    expect(flightCode).not.toMatch(/keys\.(?:KeyW|KeyA|KeyS|KeyD|ShiftLeft|ControlLeft)/);
    expect(animCode).not.toMatch(/keys\.(?:KeyW|KeyA|KeyS|KeyD|ShiftLeft|ControlLeft)/);
  });

  it('maps/mountain/index.js ince orkestratör sınırında kalmalı (< 180 satır)', () => {
    const lines = readSrc('maps/mountain/index.js').split('\n').length;
    expect(lines).toBeLessThan(180);
  });
});
