import * as THREE from 'three';
import { audio, playWingFlap } from '../core/audio.js';
import { createEmptyFlightInput, normalizeFlightInput } from './inputSources.js';

// ============================================================================
// SAF UÇUŞ, HOVER, İNİŞ, KAYMA VE DIŞ İTME FİZİĞİ (DragonFlight)
// Tüm harita çarpışma çözümü, sub-step tünelleme koruması ve NaN siyah ekran
// kalkanı tek odaklı dosyada toplanmıştır.
// ============================================================================

export const HOVER_FORWARD_SPEED = 28.0; // m/sn (~101 km/s)
export const MAX_EXTERNAL_SPEED = 30.0;  // Harita dışına savrulmayı engelleyen dış hız tavanı

export function createFlightState(spawn) {
  return {
    mode: 'airborne',
    isGrounded: false,
    hoverMode: false,
    hoverBlend: 0.0,
    hoverForwardSpeed: HOVER_FORWARD_SPEED,
    baseCruiseSpeed: 38.0,
    passiveSpeedMult: 1.0,
    passiveTurnMult: 1.0,
    statusMoveMult: 1.0,
    statusTurnMult: 1.0,
    speedOverride: null, // Rüzgar 2 dalış kalkanı aktifken asimetrik hızı doğrudan besler
    isSliding: false,
    slideSpeed: 0.0,
    takeoffGrace: 0.0,
    yaw: spawn && spawn.yaw !== undefined ? spawn.yaw : Math.PI,
    pitch: 0.0,
    roll: 0.0,
    yawRate: 0.0,
    speed: 36.0,
    vel: new THREE.Vector3(0, 0, -36),
    externalVelocity: new THREE.Vector3(), // Ortak dış kuvvet vektörü (v_toplam = v_oyuncu + v_dış)
    flare: {
      active: false,
      timer: 0.0,
      duration: 0.65,
      startSpeed: 0.0,
      dir: new THREE.Vector3(0, 0, -1),
      isTornadoSpin: false,
      spinStartYaw: 0.0,
      spinDir: 1,
      spinAngle: THREE.MathUtils.degToRad(120)
    },
    wingPhase: 0.0,
    flapCooldown: 0.0,
    flapBoost: 0.0,
    stepTimer: 0.0,
    slideTrackTimer: 0.0,
    controlLocked: false,
    waterTrapActive: false,
    waterTrapSpeedScale: 1.0,
    waterTrapCaptured: false,
    waterTrapEntryVel: new THREE.Vector3()
  };
}

export function createFlightController({
  dragonRoot,
  flight,
  visualState,
  mapManager,
  decals,
  onResetTrails,
  getActiveTheme
}) {
  const tmpTotalVel = new THREE.Vector3();
  const tmpInput = createEmptyFlightInput();

  // Ortak dış itme kuvveti uygulayıcısı (Vector3 veya (x, y, z) kabul eder, NaN korumalı)
  function applyExternalImpulse(impulseOrX, y, z) {
    let ix = 0;
    let iy = 0;
    let iz = 0;
    if (impulseOrX && typeof impulseOrX === 'object') {
      ix = Number(impulseOrX.x);
      iy = Number(impulseOrX.y);
      iz = Number(impulseOrX.z);
    } else if (typeof impulseOrX === 'number') {
      ix = impulseOrX;
      iy = Number(y);
      iz = Number(z);
    }
    if (!Number.isFinite(ix) || !Number.isFinite(iy) || !Number.isFinite(iz)) return;
    flight.externalVelocity.x += ix;
    flight.externalVelocity.y += iy;
    flight.externalVelocity.z += iz;
    if (flight.externalVelocity.length() > MAX_EXTERNAL_SPEED) {
      flight.externalVelocity.setLength(MAX_EXTERNAL_SPEED);
    }
    if (flight.mode === 'grounded' && Math.hypot(flight.externalVelocity.x, flight.externalVelocity.z) > 6.0) {
      flight.isSliding = true;
      flight.slideSpeed = Math.max(flight.slideSpeed, Math.hypot(flight.externalVelocity.x, flight.externalVelocity.z));
    }
  }

  // Rüzgar 2: Kuadratik frenleme (flare) başlat → bitince otomatik hover moduna geçer
  function triggerWindFlare(duration = 0.65, startSpeed = null) {
    if (flight.mode !== 'airborne') return;
    const spd = startSpeed !== null ? startSpeed : Math.max(18.0, flight.speed);
    flight.flare.active = true;
    flight.flare.isTornadoSpin = false;
    flight.flare.timer = 0.0;
    flight.flare.duration = Math.max(0.35, duration);
    flight.flare.startSpeed = spd;

    const fwdX = Math.sin(flight.yaw) * Math.cos(flight.pitch);
    const fwdY = Math.sin(flight.pitch);
    const fwdZ = Math.cos(flight.yaw) * Math.cos(flight.pitch);
    flight.flare.dir.set(fwdX, fwdY, fwdZ).normalize();
    visualState.wingBurstBounce = 1.0;
  }

  // Rüzgar 2 (Sağ Tık + F): Akıcı ~120° kavisli dönüş → pürüzsüz Hover geçişi
  function triggerWindTornadoSpin(duration = 0.78, startSpeed = null, spinDir = 1) {
    if (flight.mode !== 'airborne') return;
    const spd = startSpeed !== null ? startSpeed : Math.max(20.0, flight.speed);
    flight.flare.active = true;
    flight.flare.isTornadoSpin = true;
    flight.flare.timer = 0.0;
    flight.flare.duration = Math.max(0.55, duration);
    flight.flare.startSpeed = spd;
    flight.flare.spinStartYaw = flight.yaw;
    flight.flare.spinDir = spinDir >= 0 ? 1 : -1;
    flight.flare.spinAngle = THREE.MathUtils.degToRad(120);
    flight.yawRate = 0.0;

    const fwdX = Math.sin(flight.yaw) * Math.cos(flight.pitch);
    const fwdY = Math.sin(flight.pitch);
    const fwdZ = Math.cos(flight.yaw) * Math.cos(flight.pitch);
    flight.flare.dir.set(fwdX, fwdY, fwdZ).normalize();
    visualState.wingBurstBounce = 0.85;
  }

  function resetPositionToMapSpawn() {
    const sp = mapManager.getSpawnPoint();
    dragonRoot.position.set(sp.x, sp.y, sp.z);
    flight.mode = 'airborne';
    flight.isGrounded = false;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.isSliding = false;
    flight.slideSpeed = 0.0;
    flight.speedOverride = null;
    flight.flare.active = false;
    flight.externalVelocity.set(0, 0, 0);
    flight.waterTrapActive = false;
    flight.waterTrapSpeedScale = 1.0;
    flight.waterTrapCaptured = false;
    flight.waterTrapEntryVel.set(0, 0, 0);
    flight.yaw = sp.yaw !== undefined ? sp.yaw : Math.PI;
    flight.pitch = 0.0;
    flight.roll = 0.0;
    flight.speed = 36.0;
    if (onResetTrails) onResetTrails();
  }

  function enterGroundContact(supportY, incomingHorizSpeed) {
    flight.mode = 'grounded';
    flight.isGrounded = true;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.flare.active = false;
    dragonRoot.position.y = supportY + 2.45;
    flight.pitch = 0;
    flight.roll = 0;

    if (incomingHorizSpeed > 10.5) {
      flight.isSliding = true;
      flight.slideSpeed = incomingHorizSpeed * 0.96;
      flight.speed = flight.slideSpeed;
    } else {
      flight.isSliding = false;
      flight.slideSpeed = 0.0;
      flight.speed = incomingHorizSpeed * 0.5;
    }

    if (decals) {
      const rightX = Math.cos(flight.yaw);
      const rightZ = -Math.sin(flight.yaw);
      const onFlat = supportY > 34 || Math.abs(supportY - 2.45) < 0.35;
      decals.spawnMovementTrack(
        dragonRoot.position.x + rightX * 0.85,
        supportY,
        dragonRoot.position.z + rightZ * 0.85,
        flight.yaw,
        1.1,
        3.2,
        onFlat
      );
      decals.spawnMovementTrack(
        dragonRoot.position.x - rightX * 0.85,
        supportY,
        dragonRoot.position.z - rightZ * 0.85,
        flight.yaw,
        1.1,
        3.2,
        onFlat
      );
    }
  }

  function triggerInstantTakeoff() {
    const currentSpd = flight.isSliding ? flight.slideSpeed : Math.abs(flight.speed);
    const carrySpeed = Math.max(30.0 * visualState.speedMultiplier, currentSpd);

    flight.mode = 'airborne';
    flight.isGrounded = false;
    flight.hoverMode = false;
    flight.hoverBlend = 0.0;
    flight.flare.active = false;
    flight.isSliding = false;
    flight.slideSpeed = 0.0;
    flight.takeoffGrace = 0.32;
    flight.flapBoost = 1.0;
    flight.pitch = 0.22;
    flight.speed = carrySpeed;

    const fwdX = Math.sin(flight.yaw);
    const fwdZ = Math.cos(flight.yaw);
    dragonRoot.position.y += 2.2;
    flight.vel.set(fwdX * carrySpeed, Math.max(9.5, carrySpeed * 0.24), fwdZ * carrySpeed);
    playWingFlap(1.15);
  }

  function tryCloseRangeLanding() {
    if (flight.mode !== 'airborne') return false;
    const supportY = mapManager.getLandingSupportHeight(
      dragonRoot.position.x,
      dragonRoot.position.y,
      dragonRoot.position.z
    );
    if (supportY <= 0.1) return false;

    const clearance = dragonRoot.position.y - (supportY + 2.45);
    if (clearance <= 16.0) {
      const horizSpeed = Math.hypot(
        flight.vel.x + flight.externalVelocity.x,
        flight.vel.z + flight.externalVelocity.z
      );
      enterGroundContact(supportY, horizSpeed);
      return true;
    }
    return false;
  }

  function updateFlight(safeDt, elapsed, rawInput) {
    const inp = normalizeFlightInput(rawInput, tmpInput);
    const activeTheme = getActiveTheme ? getActiveTheme() : null;
    const bounds = mapManager.getBounds();
    const spdMul = visualState.speedMultiplier || 1.0;

    const passiveSpd = flight.passiveSpeedMult || 1.0;
    const statusSpd = flight.statusMoveMult !== undefined ? flight.statusMoveMult : 1.0;
    const passiveTurn = flight.passiveTurnMult || 1.0;
    const statusTurn = flight.statusTurnMult !== undefined ? flight.statusTurnMult : 1.0;

    const baseAgility =
      (activeTheme && activeTheme.agilityMultiplier ? activeTheme.agilityMultiplier : 1.0) *
      passiveTurn *
      statusTurn;
    const highSpeedFactor = THREE.MathUtils.clamp((flight.speed - 36.0) / 50.0, 0, 1);
    const agility = 1.0 + (baseAgility - 1.0) * (0.65 + 0.55 * highSpeedFactor);

    const isLocked = Boolean(flight.controlLocked);
    flight.baseCruiseSpeed = (!isLocked && inp.boost ? 68.0 : 38.0) * passiveSpd * statusSpd;

    if (flight.flapCooldown > 0) flight.flapCooldown = Math.max(0, flight.flapCooldown - safeDt);
    if (flight.flapBoost > 0) flight.flapBoost = Math.max(0, flight.flapBoost - safeDt * 1.45);
    if (flight.takeoffGrace > 0) flight.takeoffGrace = Math.max(0, flight.takeoffGrace - safeDt);
    if (visualState.wingBurstBounce > 0) {
      visualState.wingBurstBounce = Math.max(0, visualState.wingBurstBounce - safeDt * 2.5);
    }

    // NaN / Infinity koruması (ağ itmeleri veya çarpışmalarda siyah ekran oluşmasını kesin engeller)
    if (
      !Number.isFinite(flight.externalVelocity.x) ||
      !Number.isFinite(flight.externalVelocity.y) ||
      !Number.isFinite(flight.externalVelocity.z)
    ) {
      flight.externalVelocity.set(0, 0, 0);
    }
    if (
      !Number.isFinite(dragonRoot.position.x) ||
      !Number.isFinite(dragonRoot.position.y) ||
      !Number.isFinite(dragonRoot.position.z)
    ) {
      resetPositionToMapSpawn();
    }

    // Dış hız vektörü üstel sönümleme: v_dış <- v_dış * e^(-k * dt)
    const extDecayRate = flight.mode === 'grounded' ? 2.6 : 1.75;
    flight.externalVelocity.multiplyScalar(Math.exp(-extDecayRate * safeDt));
    if (flight.externalVelocity.lengthSq() < 0.01) {
      flight.externalVelocity.set(0, 0, 0);
    }

    const extSpeed = flight.externalVelocity.length();

    // SU HAPSİ (Su 2 — Kademeli Durdurma Fiziği):
    // Küre değdiği an hedef duvara çarpmış gibi aniden durmaz; 1.7 sn içinde hız kademeli olarak 0'a iner!
    if (flight.waterTrapActive) {
      if (!flight.waterTrapCaptured) {
        flight.waterTrapCaptured = true;
        flight.flare.active = false;
        flight.speedOverride = null;
        if (flight.mode === 'grounded') {
          const gSpd = flight.isSliding ? flight.slideSpeed : flight.speed;
          flight.waterTrapEntryVel.set(
            Math.sin(flight.yaw) * gSpd + flight.externalVelocity.x,
            0,
            Math.cos(flight.yaw) * gSpd + flight.externalVelocity.z
          );
        } else {
          flight.waterTrapEntryVel.copy(flight.vel).add(flight.externalVelocity);
        }
        flight.externalVelocity.set(0, 0, 0);
      }

      const scale = THREE.MathUtils.clamp(
        flight.waterTrapSpeedScale !== undefined ? flight.waterTrapSpeedScale : 0.0,
        0,
        1
      );
      flight.vel.copy(flight.waterTrapEntryVel).multiplyScalar(scale);
      flight.speed = flight.vel.length();
      flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, 0.0, safeDt * 6.0);
      flight.roll = THREE.MathUtils.lerp(flight.roll, 0.0, safeDt * 4.5);
      flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0.0, safeDt * 4.0);
      flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, 0.85, safeDt * 3.5);

      const buoyantY = flight.mode === 'grounded' ? 0.0 : Math.sin(elapsed * 4.2) * 0.45 * (1.0 - scale);
      tmpTotalVel.copy(flight.vel);
      tmpTotalVel.y += buoyantY;
      dragonRoot.position.addScaledVector(tmpTotalVel, safeDt);

      const trapCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, flight.mode === 'grounded');
      if (trapCol && trapCol.collided) {
        flight.waterTrapEntryVel.multiplyScalar(trapCol.speedScale);
      }
      const postSupportY = mapManager.getLandingSupportHeight(
        dragonRoot.position.x,
        dragonRoot.position.y,
        dragonRoot.position.z
      );
      const minFloor = Math.max(2.6, postSupportY + 2.45);
      if (dragonRoot.position.y < minFloor) {
        dragonRoot.position.y = minFloor;
        if (flight.waterTrapEntryVel.y < 0) flight.waterTrapEntryVel.y = 0;
      }
      if (dragonRoot.position.y > bounds.maxY) dragonRoot.position.y = bounds.maxY;
      dragonRoot.position.x = THREE.MathUtils.clamp(dragonRoot.position.x, bounds.minX, bounds.maxX);
      dragonRoot.position.z = THREE.MathUtils.clamp(dragonRoot.position.z, bounds.minZ, bounds.maxZ);
      return { extSpeed: 0, isLocked: true };
    } else if (flight.waterTrapCaptured) {
      flight.waterTrapCaptured = false;
      flight.waterTrapEntryVel.set(0, 0, 0);
      if (flight.mode === 'airborne' && flight.speed < 12.0) {
        flight.hoverMode = true;
      }
    }

    if (flight.mode === 'grounded') {
      flight.isGrounded = true;
      flight.flare.active = false;
      flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, 0.0, safeDt * 8);
      const turnInput = isLocked ? 0 : inp.turn;
      const moveInput = isLocked ? 0 : inp.forward;

      if (flight.isSliding) {
        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.45 * agility, safeDt * 7);
        flight.yaw += flight.yawRate * safeDt;

        const decel = inp.brake ? 28.0 : (inp.accel ? 9.0 : 12.5);
        flight.slideSpeed = Math.max(0, flight.slideSpeed - decel * safeDt);
        flight.speed = flight.slideSpeed;

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);
        const rightX = Math.cos(flight.yaw);
        const rightZ = -Math.sin(flight.yaw);

        const effSlide = flight.slideSpeed * spdMul;
        const moveVx = fwdX * effSlide + flight.externalVelocity.x;
        const moveVz = fwdZ * effSlide + flight.externalVelocity.z;
        dragonRoot.position.x += moveVx * safeDt;
        dragonRoot.position.z += moveVz * safeDt;

        tmpTotalVel.set(moveVx, 0, moveVz);
        const slideCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, true);
        if (slideCol && slideCol.collided) {
          flight.slideSpeed *= slideCol.speedScale;
        }

        const newSupport = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        if (newSupport <= 0.1 || dragonRoot.position.y - (newSupport + 2.45) > 5.0) {
          flight.mode = 'airborne';
          flight.isGrounded = false;
          flight.hoverMode = false;
          flight.isSliding = false;
          flight.speed = Math.max(24.0, Math.hypot(moveVx, moveVz));
          flight.vel.set(moveVx, -2.0, moveVz);
          flight.slideSpeed = 0.0;
        } else {
          dragonRoot.position.y = THREE.MathUtils.lerp(dragonRoot.position.y, newSupport + 2.45, safeDt * 16);
          flight.vel.set(moveVx, 0, moveVz);

          flight.slideTrackTimer += safeDt * Math.hypot(moveVx, moveVz);
          if (decals && flight.slideTrackTimer >= 2.1) {
            flight.slideTrackTimer = 0;
            const onFlat = newSupport > 34 || Math.abs(newSupport - 2.45) < 0.35;
            decals.spawnMovementTrack(
              dragonRoot.position.x + rightX * 0.85,
              newSupport,
              dragonRoot.position.z + rightZ * 0.85,
              flight.yaw,
              0.88,
              2.8,
              onFlat
            );
            decals.spawnMovementTrack(
              dragonRoot.position.x - rightX * 0.85,
              newSupport,
              dragonRoot.position.z - rightZ * 0.85,
              flight.yaw,
              0.88,
              2.8,
              onFlat
            );
          }

          if (audio.started && !audio.muted && audio.slideGain) {
            const slideVol = THREE.MathUtils.clamp((effSlide / 64) * 0.12, 0, 0.12);
            audio.slideGain.gain.setTargetAtTime(slideVol, audio.ctx.currentTime, 0.05);
          }

          if (flight.slideSpeed <= 4.0 && extSpeed <= 2.5) {
            flight.isSliding = false;
            flight.slideSpeed = 0.0;
          }
        }
        flight.pitch = THREE.MathUtils.lerp(flight.pitch, -0.05, safeDt * 8);
        flight.roll = THREE.MathUtils.lerp(flight.roll, -turnInput * 0.14, safeDt * 8);
      } else {
        if (audio.started && audio.slideGain) {
          audio.slideGain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.05);
        }

        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.65 * agility, safeDt * 8);
        flight.yaw += flight.yawRate * safeDt;

        const targetGroundSpd = moveInput * (inp.boost ? 22.0 : 11.0) * spdMul;
        flight.speed = THREE.MathUtils.lerp(flight.speed, targetGroundSpd, safeDt * 6);

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);
        const moveVx = fwdX * flight.speed + flight.externalVelocity.x;
        const moveVz = fwdZ * flight.speed + flight.externalVelocity.z;
        dragonRoot.position.x += moveVx * safeDt;
        dragonRoot.position.z += moveVz * safeDt;

        tmpTotalVel.set(moveVx, 0, moveVz);
        const walkCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, false);
        if (walkCol && walkCol.collided) {
          flight.speed *= walkCol.speedScale;
        }

        const newSupport = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        if (newSupport <= 0.1 || dragonRoot.position.y - (newSupport + 2.45) > 5.0) {
          triggerInstantTakeoff();
        } else {
          dragonRoot.position.y = THREE.MathUtils.lerp(dragonRoot.position.y, newSupport + 2.45, safeDt * 14);
          flight.vel.set(moveVx, 0, moveVz);

          if (decals && Math.abs(flight.speed) > 1.2) {
            flight.stepTimer += safeDt * Math.abs(flight.speed) * 0.32;
            if (flight.stepTimer >= 1.0) {
              flight.stepTimer = 0;
              const onFlat = newSupport > 34 || Math.abs(newSupport - 2.45) < 0.35;
              decals.spawnMovementTrack(
                dragonRoot.position.x,
                newSupport,
                dragonRoot.position.z,
                flight.yaw,
                1.35,
                2.2,
                onFlat
              );
            }
          }
        }
        flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0, safeDt * 10);
        flight.roll = THREE.MathUtils.lerp(flight.roll, 0, safeDt * 10);
      }
    } else {
      flight.isGrounded = false;
      flight.isSliding = false;
      flight.slideSpeed = 0.0;
      if (audio.started && audio.slideGain) {
        audio.slideGain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.05);
      }

      const turnInput = isLocked ? 0 : inp.turn;
      if (isLocked && flight.hoverMode) {
        flight.hoverMode = false;
        flight.speed = Math.max(flight.speed, 34.0 * passiveSpd);
      }

      if (flight.flare.active) {
        flight.flare.timer += safeDt;
        const u = THREE.MathUtils.clamp(flight.flare.timer / flight.flare.duration, 0, 1);

        const groundBelow = Math.max(
          0.0,
          mapManager.getLandingSupportHeight(dragonRoot.position.x, dragonRoot.position.y, dragonRoot.position.z)
        );
        const nearSurfaceLift =
          dragonRoot.position.y - groundBelow < 18.0 ? 7.5 * (1.0 - u) : 2.2 * (1.0 - u);

        if (flight.flare.isTornadoSpin) {
          const easeOut = 1.0 - Math.pow(1.0 - u, 2.5);
          const curSpd = flight.flare.startSpeed * Math.pow(1.0 - u, 1.85);
          const sweepAngle = flight.flare.spinDir * flight.flare.spinAngle * easeOut;
          flight.yaw = flight.flare.spinStartYaw + sweepAngle;
          flight.yawRate = 0.0;
          flight.speed = curSpd;

          const velYaw = flight.flare.spinStartYaw + sweepAngle * 0.55;
          flight.vel.set(
            Math.sin(velYaw) * curSpd,
            Math.max(nearSurfaceLift, flight.flare.dir.y * curSpd * 0.35 + nearSurfaceLift),
            Math.cos(velYaw) * curSpd
          );

          const arcEnv = Math.sin(u * Math.PI);
          const targetPitch = THREE.MathUtils.lerp(0.24 * arcEnv, 0.04, easeOut);
          const targetRoll = -flight.flare.spinDir * 0.68 * arcEnv * (1.0 - u * 0.25);
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, targetPitch, 1.0 - Math.exp(-safeDt * 12.0));
          flight.roll = THREE.MathUtils.lerp(flight.roll, targetRoll, 1.0 - Math.exp(-safeDt * 12.0));
          flight.hoverBlend = THREE.MathUtils.smoothstep(u, 0.12, 1.0);
          visualState.wingFlareAmount = arcEnv * 0.85;
        } else {
          const curSpd = flight.flare.startSpeed * (1.0 - u) * (1.0 - u);

          flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, turnInput * 1.1 * agility, safeDt * 6);
          flight.yaw += flight.yawRate * safeDt;
          flight.speed = curSpd;

          flight.vel.set(
            flight.flare.dir.x * curSpd,
            Math.max(nearSurfaceLift, flight.flare.dir.y * curSpd * 0.45 + nearSurfaceLift),
            flight.flare.dir.z * curSpd
          );
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0.3 * (1.0 - u * 0.5), safeDt * 9);
          flight.roll = THREE.MathUtils.lerp(flight.roll, 0, safeDt * 8);
          flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, u, safeDt * 8);
          visualState.wingFlareAmount = Math.sin(u * Math.PI);
        }

        if (u >= 1.0) {
          flight.flare.active = false;
          flight.flare.isTornadoSpin = false;
          flight.hoverMode = true;
          flight.hoverBlend = 1.0;
          flight.roll = 0.0;
          flight.speed = 0.0;
          flight.vel.set(0, 0, 0);
          visualState.wingFlareAmount = 0.0;
        }
      } else {
        visualState.wingFlareAmount = THREE.MathUtils.lerp(visualState.wingFlareAmount, 0.0, safeDt * 10);
        const targetHover = flight.hoverMode ? 1.0 : 0.0;
        flight.hoverBlend = THREE.MathUtils.lerp(flight.hoverBlend, targetHover, safeDt * 4.5);

        const extremeSpeedT = flight.hoverMode ? 0.0 : THREE.MathUtils.clamp((flight.speed - 95.0) / 95.0, 0, 1);
        const extremeTurnScale = THREE.MathUtils.lerp(1.0, 0.30, extremeSpeedT);
        const extremeYawLerp = THREE.MathUtils.lerp(6.5 * agility, 2.2, extremeSpeedT);
        const extremePitchScale = THREE.MathUtils.lerp(1.0, 0.45, extremeSpeedT);

        const targetYawRate = turnInput * (flight.hoverMode ? 1.85 : 1.38) * agility * extremeTurnScale;
        flight.yawRate = THREE.MathUtils.lerp(flight.yawRate, targetYawRate, safeDt * extremeYawLerp);
        flight.yaw += flight.yawRate * safeDt;

        const fwdX = Math.sin(flight.yaw);
        const fwdZ = Math.cos(flight.yaw);

        if (flight.hoverMode) {
          const fwdIn = inp.forward;
          const vertIn = inp.vertical;
          const maxHSpd = HOVER_FORWARD_SPEED * spdMul;
          const targetVx = fwdX * fwdIn * maxHSpd;
          const targetVz = fwdZ * fwdIn * maxHSpd;
          const targetVy = vertIn * 22.0 * spdMul + Math.sin(elapsed * 2.2) * 0.65;

          flight.vel.x = THREE.MathUtils.lerp(flight.vel.x, targetVx, safeDt * 4.5);
          flight.vel.z = THREE.MathUtils.lerp(flight.vel.z, targetVz, safeDt * 4.5);
          flight.vel.y = THREE.MathUtils.lerp(flight.vel.y, targetVy, safeDt * 5.0);
          flight.speed = Math.hypot(flight.vel.x, flight.vel.z);

          const windBackDot = -(flight.externalVelocity.x * fwdX + flight.externalVelocity.z * fwdZ);
          const windLean = THREE.MathUtils.clamp(windBackDot * 0.012, -0.22, 0.22);
          flight.pitch = THREE.MathUtils.lerp(flight.pitch, fwdIn * 0.14 + windLean, safeDt * 5);
          flight.roll = THREE.MathUtils.lerp(flight.roll, -turnInput * 0.22, safeDt * 6);
        } else {
          const pitchIn = isLocked ? 0 : inp.forward;
          const maxPitch =
            (activeTheme && activeTheme.maxDivePitch ? activeTheme.maxDivePitch : 0.72) *
            THREE.MathUtils.lerp(1.0, 0.65, extremeSpeedT);
          const targetPitch = isLocked ? 0.0 : THREE.MathUtils.clamp(pitchIn * maxPitch, -maxPitch, 0.62);
          flight.pitch = THREE.MathUtils.lerp(
            flight.pitch,
            targetPitch,
            safeDt * (isLocked ? 4.5 : 4.2 * agility * extremePitchScale)
          );

          if (flight.speedOverride !== null && !isLocked) {
            flight.speed = flight.speedOverride;
          } else {
            const boost = flight.baseCruiseSpeed;
            const diveGain = -Math.sin(flight.pitch) * 24.0;
            const rawTarget = (boost + diveGain + (isLocked ? 0 : flight.flapBoost * 16.0)) * spdMul;
            const maxAirSpeed = Math.max(108.0, 108.0 * Math.min(3.5, spdMul));
            const targetSpeed = THREE.MathUtils.clamp(
              isLocked ? Math.max(34.0 * passiveSpd, rawTarget) : rawTarget,
              20.0,
              maxAirSpeed
            );
            flight.speed = THREE.MathUtils.lerp(flight.speed, targetSpeed, safeDt * 2.8);
          }

          const cosP = Math.cos(flight.pitch);
          flight.vel.x = fwdX * cosP * flight.speed;
          flight.vel.z = fwdZ * cosP * flight.speed;
          flight.vel.y = Math.sin(flight.pitch) * flight.speed;

          const rollLimit = THREE.MathUtils.lerp(0.56, 0.42, extremeSpeedT);
          const targetRoll = isLocked
            ? 0.0
            : THREE.MathUtils.clamp(-flight.yawRate * (0.34 / Math.sqrt(agility)), -rollLimit, rollLimit);
          flight.roll = THREE.MathUtils.lerp(
            flight.roll,
            targetRoll,
            safeDt * (isLocked ? 9.0 : THREE.MathUtils.lerp(5.5 * agility, 2.8, extremeSpeedT))
          );
        }
      }

      // v_toplam = v_oyuncu + v_dış + %300 aşırı hızda tünellemeyi önleyen sub-step taşıma
      tmpTotalVel.copy(flight.vel).add(flight.externalVelocity);
      const totalSpeed = tmpTotalVel.length();
      const frameDist = totalSpeed * safeDt;
      const subSteps = Math.min(10, Math.max(1, Math.ceil(frameDist / 1.15)));
      const stepDt = safeDt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        dragonRoot.position.addScaledVector(tmpTotalVel, stepDt);

        const airCol = mapManager.resolveDragonCollision(dragonRoot.position, tmpTotalVel, 2.45, false);
        if (airCol && airCol.collided) {
          flight.speed = Math.max(12.0, flight.speed * airCol.speedScale);
          if (flight.speedOverride !== null) {
            flight.speedOverride = Math.max(12.0, flight.speedOverride * airCol.speedScale);
          }
          flight.vel.multiplyScalar(airCol.speedScale);
          flight.externalVelocity.multiplyScalar(airCol.speedScale);
        }

        const postSupportY = mapManager.getLandingSupportHeight(
          dragonRoot.position.x,
          dragonRoot.position.y,
          dragonRoot.position.z
        );
        const minFloor = Math.max(2.6, postSupportY + 2.45);

        if (dragonRoot.position.y <= minFloor) {
          if (
            !flight.hoverMode &&
            !flight.flare.active &&
            flight.takeoffGrace <= 0 &&
            postSupportY > 0.1 &&
            tmpTotalVel.y <= 3.5
          ) {
            const horizSpeed = Math.hypot(tmpTotalVel.x, tmpTotalVel.z);
            enterGroundContact(postSupportY, horizSpeed);
            break;
          } else {
            dragonRoot.position.y = minFloor;
            if (flight.vel.y < 0) flight.vel.y = 0;
            if (flight.externalVelocity.y < 0) flight.externalVelocity.y = 0;
            if (flight.pitch < 0) flight.pitch *= 0.5;
          }
        }
      }

      if (dragonRoot.position.y > bounds.maxY) {
        dragonRoot.position.y = bounds.maxY;
        if (flight.vel.y > 0) flight.vel.y = 0;
      }
    }

    dragonRoot.position.x = THREE.MathUtils.clamp(dragonRoot.position.x, bounds.minX, bounds.maxX);
    dragonRoot.position.z = THREE.MathUtils.clamp(dragonRoot.position.z, bounds.minZ, bounds.maxZ);

    return { extSpeed, isLocked };
  }

  return {
    applyExternalImpulse,
    triggerWindFlare,
    triggerWindTornadoSpin,
    resetPositionToMapSpawn,
    enterGroundContact,
    triggerInstantTakeoff,
    tryCloseRangeLanding,
    updateFlight
  };
}
