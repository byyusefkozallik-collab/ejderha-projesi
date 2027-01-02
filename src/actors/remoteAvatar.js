import * as THREE from 'three';
import { envState } from '../core/environment.js';
import { createDragonMaterials, buildDragonRig, applyRigTheme } from './dragonRig.js';
import { attachElementalMorphKits } from '../dragons/elementalMorphs.js';

// ============================================================================
// ÇOK OYUNCULU UZAK EJDERHA AVATARI (RemoteAvatar)
// Paylaşımlı dragonRig + 0-recompile applyRigTheme + 7 senkronize el/ağız silahı
// + 0 dinamik PointLight + tam bellek dispose.
// ============================================================================

export function createRemoteDragonAvatar(scene) {
  const { mats, wingUniforms } = createDragonMaterials({ isRemote: true });
  const { scaleMat, coreMat } = mats;

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const rig = buildDragonRig(mats);
  const morphKits = attachElementalMorphKits(rig);
  root.add(rig.model);
  scene.add(root);

  const remoteDisposables = [];

  // 1) Ağız Şarj Küresi (Alev 1/3, Buz 4, Yıldırım 1/2, Rüzgar 4)
  const rMouthCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const rMouthAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff6b00,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rMouthCore = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), rMouthCoreMat);
  const rMouthAura = new THREE.Mesh(new THREE.SphereGeometry(0.78, 10, 8), rMouthAuraMat);
  rMouthCore.add(rMouthAura);
  rMouthCore.position.set(0, -0.05, 2.05);
  rMouthCore.visible = false;
  rig.headGroup.add(rMouthCore);
  remoteDisposables.push(rMouthCoreMat, rMouthAuraMat);

  // 2) Buz 1: Adula Buzul Kılıcı
  const rFrostSwordGrp = new THREE.Group();
  rFrostSwordGrp.position.set(0, -0.18, 1.45);
  rFrostSwordGrp.visible = false;
  const rFrostBladeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rFrostCoreMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
  const rFrostHiltMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.65, roughness: 0.25 });
  const rFrostHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), rFrostHiltMat);
  rFrostHilt.rotation.z = Math.PI / 2;
  rFrostHilt.position.set(-2.2, 0, 0);
  rFrostSwordGrp.add(rFrostHilt);
  const rFrostGuard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.75, 0.36), rFrostHiltMat);
  rFrostGuard.position.set(-1.1, 0, 0);
  rFrostSwordGrp.add(rFrostGuard);
  const rFrostBladeCore = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.56, 0.16), rFrostCoreMat);
  rFrostBladeCore.position.set(4.5, 0, 0);
  rFrostSwordGrp.add(rFrostBladeCore);
  const rFrostBladeAura = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.05, 0.32), rFrostBladeMat);
  rFrostBladeAura.position.set(5.1, 0, 0);
  rFrostSwordGrp.add(rFrostBladeAura);
  const rFrostTip = new THREE.Mesh(new THREE.ConeGeometry(0.54, 2.4, 4), rFrostCoreMat);
  rFrostTip.rotation.z = -Math.PI / 2;
  rFrostTip.position.set(11.2, 0, 0);
  rFrostSwordGrp.add(rFrostTip);
  rig.headGroup.add(rFrostSwordGrp);
  remoteDisposables.push(rFrostBladeMat, rFrostCoreMat, rFrostHiltMat);

  // 3) Alev 4: Sukuna Alev Oku (NormalBlending kuralı korunur)
  const rFireArrowGrp = new THREE.Group();
  rFireArrowGrp.position.set(0.75, -0.35, 3.6);
  rFireArrowGrp.visible = false;
  const rFireShaftMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0.94,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const rFireEdgeMat = new THREE.MeshBasicMaterial({
    color: 0xe63900,
    transparent: true,
    opacity: 0.72,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const rFireShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 6.2, 7), rFireShaftMat);
  rFireShaft.rotation.x = Math.PI / 2;
  rFireArrowGrp.add(rFireShaft);
  const rFireHead = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.4, 6), rFireEdgeMat);
  rFireHead.rotation.x = Math.PI / 2;
  rFireHead.position.z = 3.8;
  rFireArrowGrp.add(rFireHead);
  const rFireTipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 8), rFireShaftMat);
  rFireTipGlow.position.z = 4.2;
  rFireArrowGrp.add(rFireTipGlow);
  rig.model.add(rFireArrowGrp);
  remoteDisposables.push(rFireShaftMat, rFireEdgeMat);

  // 4) Yıldırım 4: Büyük Şimşek Mızrağı
  const rLightSpearGrp = new THREE.Group();
  rLightSpearGrp.position.set(0.9, -0.8, 2.8);
  rLightSpearGrp.visible = false;
  const rLightCoreMat = new THREE.MeshBasicMaterial({ color: 0xeefcff });
  const rLightAuraMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rLightShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 14.5, 8), rLightCoreMat);
  rLightShaft.rotation.x = Math.PI / 2;
  rLightSpearGrp.add(rLightShaft);
  const rLightSheath = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 15.8, 8), rLightAuraMat);
  rLightSheath.rotation.x = Math.PI / 2;
  rLightSpearGrp.add(rLightSheath);
  const rLightTip = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.6, 6), rLightCoreMat);
  rLightTip.rotation.x = Math.PI / 2;
  rLightTip.position.z = 8.4;
  rLightSpearGrp.add(rLightTip);
  rig.model.add(rLightSpearGrp);
  remoteDisposables.push(rLightCoreMat, rLightAuraMat);

  // 5) Yıldırım 3: Şimşek Atılışı Mach Konisi
  const rLightDashMat = new THREE.MeshBasicMaterial({
    color: 0x38f2ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rLightDashCone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 12.5, 14, 1, true), rLightDashMat);
  rLightDashCone.rotation.x = Math.PI / 2;
  rLightDashCone.position.set(0, 0.2, 2.2);
  rLightDashCone.visible = false;
  rig.model.add(rLightDashCone);
  remoteDisposables.push(rLightDashMat);

  // 6) Rüzgar 3: Dev Rüzgar Kılıcı
  const rWindSwordGrp = new THREE.Group();
  rWindSwordGrp.position.set(-1.75, -1.25, 1.35);
  rWindSwordGrp.rotation.set(0.55, -0.25, -0.35);
  rWindSwordGrp.visible = false;
  const rWindBladeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rWindCoreMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const rWindBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 11.5), rWindCoreMat);
  rWindBlade.position.z = 5.4;
  rWindSwordGrp.add(rWindBlade);
  const rWindBladeAura = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 12.8), rWindBladeMat);
  rWindBladeAura.position.z = 5.8;
  rWindSwordGrp.add(rWindBladeAura);
  rig.model.add(rWindSwordGrp);
  remoteDisposables.push(rWindBladeMat, rWindCoreMat);

  // 7) Rüzgar 2: Dalış Hava Yaran Oval Kubbesi
  const rWindDiveMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rWindDiveDome = new THREE.Mesh(
    new THREE.SphereGeometry(3.8, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    rWindDiveMat
  );
  rWindDiveDome.rotation.x = Math.PI / 2;
  rWindDiveDome.scale.set(1.15, 1.6, 1.15);
  rWindDiveDome.position.set(0, 0.2, 5.2);
  rWindDiveDome.visible = false;
  rig.model.add(rWindDiveDome);
  remoteDisposables.push(rWindDiveMat);

  // 8) Su 3: Akıntı Küresi (~2x boyut şeffaf akıntılı lacivert kalkan)
  const rWaterShieldMat = new THREE.MeshBasicMaterial({
    color: 0x054682,
    transparent: true,
    opacity: 0.28,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rWaterShieldMesh = new THREE.Mesh(new THREE.SphereGeometry(15.5, 22, 16), rWaterShieldMat);
  rWaterShieldMesh.visible = false;
  root.add(rWaterShieldMesh);
  remoteDisposables.push(rWaterShieldMat);

  // 9) Su 4: Kanat önlerinde büyüyen 2 lacivert su küresi
  const rWaterUltGrp = new THREE.Group();
  rWaterUltGrp.visible = false;
  const rWaterUltMat = new THREE.MeshBasicMaterial({
    color: 0x0a5ea8,
    transparent: true,
    opacity: 0.68,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const rWaterUltLeft = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 12), rWaterUltMat);
  const rWaterUltRight = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 12), rWaterUltMat);
  rWaterUltLeft.position.set(-8.5, 1.0, 6.5);
  rWaterUltRight.position.set(8.5, 1.0, 6.5);
  rWaterUltGrp.add(rWaterUltLeft, rWaterUltRight);
  root.add(rWaterUltGrp);
  remoteDisposables.push(rWaterUltMat);

  // 10) Su 2: Herhangi bir uzak ejderha Su Hapsine girince etrafını saran lacivert su kabarcığı kafesi!
  const rWaterTrapMat = new THREE.MeshBasicMaterial({
    color: 0x054682,
    transparent: true,
    opacity: 0.36,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rWaterTrapMesh = new THREE.Mesh(new THREE.SphereGeometry(6.2, 18, 14), rWaterTrapMat);
  rWaterTrapMesh.visible = false;
  root.add(rWaterTrapMesh);
  remoteDisposables.push(rWaterTrapMat);

  let currentDragonId = '';
  let currentTheme = null;
  let wingPhase = Math.random() * Math.PI * 2;
  let hitFlashTimer = 0.0;

  function applyTheme(dragonId, theme) {
    if (!theme || dragonId === currentDragonId) return;
    currentDragonId = dragonId;
    currentTheme = theme;
    applyRigTheme({ rig, mats, wingUniforms, morphKits, dragonId, theme });
  }

  function triggerHitFlash() {
    hitFlashTimer = 0.24;
  }

  function animate(dt, elapsed, animState) {
    const safeDt = Math.min(dt, 0.05);
    const isGrounded = Boolean(animState.grounded);
    const isSliding = Boolean(animState.sliding);
    const hoverBlend = THREE.MathUtils.clamp(animState.hoverBlend || 0, 0, 1);
    const speed = animState.speed || 0;
    const isBipedal = Boolean(currentTheme && currentTheme.bipedalWarrior);

    rig.model.rotation.order = 'YXZ';
    rig.model.rotation.x =
      animState.modelX !== undefined ? animState.modelX : -hoverBlend * (isBipedal ? 0.88 : 0.76);
    rig.model.rotation.y = animState.modelY !== undefined ? animState.modelY : 0;

    const flapFreq = isGrounded ? 0.5 : hoverBlend > 0.3 ? 5.2 : speed > 55 ? 4.2 : 2.3;
    wingPhase += safeDt * flapFreq;
    const wingAmp = isGrounded ? 0.05 : hoverBlend > 0.3 ? 0.65 : speed > 55 ? 0.56 : 0.34;
    const flapAngle = Math.sin(wingPhase) * wingAmp;

    if (isGrounded && !isSliding) {
      rig.leftWingPivot.rotation.set(-0.22, -0.34, 0.34 + flapAngle);
      rig.rightWingPivot.rotation.set(-0.22, 0.34, -0.34 - flapAngle);
      rig.leftWingOuter.rotation.set(0, -0.65, -0.45);
      rig.rightWingOuter.rotation.set(0, 0.65, 0.45);
    } else {
      const hoverPitch = hoverBlend * 0.32;
      rig.leftWingPivot.rotation.set(hoverPitch, -0.1, flapAngle);
      rig.rightWingPivot.rotation.set(hoverPitch, 0.1, -flapAngle);
      rig.leftWingOuter.rotation.set(0, 0, Math.sin(wingPhase - 0.65) * wingAmp * 0.78);
      rig.rightWingOuter.rotation.set(0, 0, -Math.sin(wingPhase - 0.65) * wingAmp * 0.78);
    }

    const legPitch = isGrounded
      ? Math.sin(elapsed * Math.max(1.5, Math.abs(speed)) * 0.7) * 0.3
      : THREE.MathUtils.lerp(0.62, -0.36, hoverBlend);
    rig.frontLeftLeg.rotation.set(legPitch, 0, 0);
    rig.frontRightLeg.rotation.set(isGrounded ? -legPitch : legPitch, 0, 0);
    rig.backLeftLeg.rotation.x = isGrounded ? -legPitch : legPitch;
    rig.backRightLeg.rotation.x = legPitch;

    const headYaw = animState.hy || 0;
    const headPitch = animState.hp || 0;
    const jawOpen = animState.jaw || 0;
    for (let i = 0; i < rig.neckSegments.length; i++) {
      rig.neckSegments[i].rotation.y = headYaw * 0.24;
      rig.neckSegments[i].rotation.x = -headPitch * 0.24 + hoverBlend * 0.22;
    }
    rig.headGroup.rotation.y = headYaw * 0.28;
    rig.headGroup.rotation.x = -headPitch * 0.28;
    rig.jawPivot.rotation.x = jawOpen * 0.55;

    const wpn = animState.wpn || null;
    const wType = wpn ? wpn.t : '';
    const wProg = wpn ? THREE.MathUtils.clamp(wpn.p || 0, 0, 1) : 0;

    if (wType === 'frost_orb' || wType === 'wind_orb_charge' || wType === 'water_jet_charge') {
      rMouthCore.visible = true;
      if (wType === 'water_jet_charge') {
        rMouthCore.position.set(0, -0.05, 4.6);
        const compSc = THREE.MathUtils.lerp(2.8, 0.72, wProg);
        rMouthCore.scale.setScalar(compSc);
        rMouthCoreMat.color.setHex(0x0a5ea8);
        rMouthAuraMat.color.setHex(0x022c5e);
      } else {
        rMouthCore.position.set(0, -0.05, wType === 'frost_orb' ? 4.4 : 2.75);
        rMouthCore.scale.setScalar((0.65 + wProg * 1.85) * (1.0 + Math.sin(elapsed * 22.0) * 0.08));
        rMouthCoreMat.color.setHex(wType === 'frost_orb' ? 0xf0f9ff : 0xffffff);
        rMouthAuraMat.color.setHex(wType === 'frost_orb' ? 0x0284c7 : 0x7dd3fc);
      }
    } else if (animState.mc && animState.mc > 0.02) {
      rMouthCore.visible = true;
      rMouthCore.position.set(0, -0.05, 2.05);
      rMouthCore.scale.setScalar(0.5 + animState.mc * 1.45);
      if (currentTheme) {
        rMouthCoreMat.color.setHex(currentTheme.mouthCoreColor || 0xffe066);
        rMouthAuraMat.color.setHex(currentTheme.mouthAuraColor || 0xff6b00);
      }
    } else {
      rMouthCore.visible = false;
    }

    rFrostSwordGrp.visible = wType === 'frost_sword';
    if (rFrostSwordGrp.visible) {
      const fSc = Math.max(0.05, wProg);
      rFrostSwordGrp.scale.set(fSc, fSc, fSc);
      const swAng = (wpn.s || 0) * 1.15;
      rig.headGroup.rotation.y += swAng;
      rig.neckSegments.forEach((ns) => {
        ns.rotation.y += swAng * 0.35;
      });
    }

    rFireArrowGrp.visible = wType === 'fire_bow';
    if (rFireArrowGrp.visible) {
      const sc = 0.45 + wProg * 0.95;
      rFireArrowGrp.scale.set(sc, sc, 0.65 + wProg * 0.75);
      rFireShaftMat.color.setHex(wProg > 0.75 ? 0xffe066 : 0xf59e0b);
      rFireEdgeMat.color.setHex(wProg > 0.75 ? 0xff4500 : 0xb45309);
      rig.frontRightLeg.rotation.set(-1.35, 0.0, -0.25);
      rig.frontLeftLeg.rotation.set(-0.75, 0.35, 0.55);
    }

    rLightSpearGrp.visible = wType === 'light_spear';
    if (rLightSpearGrp.visible) {
      const sc = 0.35 + wProg * 0.95;
      rLightSpearGrp.scale.set(sc, sc, sc);
      const isReady = wpn.s === 1;
      rLightSpearGrp.position.set(isReady ? -1.45 : 0.0, isReady ? 1.85 : -0.95, isReady ? 1.8 : 2.9);
      rLightSpearGrp.rotation.set(isReady ? -0.18 : 0.0, isReady ? 0.0 : Math.PI / 2, 0.0);
      rig.frontRightLeg.rotation.set(isReady ? -2.1 : -1.15, 0, isReady ? -0.35 : -0.2);
      rig.frontLeftLeg.rotation.set(isReady ? -0.85 : -1.15, 0, isReady ? 0.3 : 0.2);
    }

    rLightDashCone.visible = wType === 'light_dash';
    if (rLightDashCone.visible) {
      rLightDashCone.rotation.y = elapsed * 14.0;
      rLightDashMat.opacity = 0.28 + Math.sin(elapsed * 24.0) * 0.14;
    }

    rWindSwordGrp.visible = wType === 'wind_sword';
    if (rWindSwordGrp.visible) {
      const stgScale = 0.7 + wProg * 1.9;
      rWindSwordGrp.scale.set(stgScale * 0.65, stgScale * 0.65, stgScale);
      const isSlash = wpn.s === 1;
      rWindSwordGrp.rotation.set(isSlash ? -1.25 : 0.55, -0.22, isSlash ? 0.35 : -0.35);
      rig.frontRightLeg.rotation.set(isSlash ? -1.9 : -0.55, -0.25, -0.35);
      rig.frontLeftLeg.rotation.set(isSlash ? -1.6 : -0.65, 0.35, 0.25);
    }

    rWindDiveDome.visible = wType === 'wind_dive' && wProg > 0.05;
    if (rWindDiveDome.visible) {
      const dSc = 0.7 + wProg * 0.7;
      rWindDiveDome.scale.set(1.15 * dSc, 1.55 * dSc, 1.15 * dSc);
      rWindDiveMat.opacity = wProg * 0.38;
    }

    rWaterShieldMesh.visible = Boolean(animState.wsh) || wType === 'water_shield';
    if (rWaterShieldMesh.visible) {
      rWaterShieldMesh.rotation.y = elapsed * 1.8;
      rWaterShieldMat.opacity = 0.22 + Math.sin(elapsed * 5.0) * 0.05;
    }

    rWaterUltGrp.visible = wType === 'water_ult' && wProg > 0.25;
    if (rWaterUltGrp.visible) {
      const openP = THREE.MathUtils.clamp((wProg - 0.25) / 0.75, 0, 1);
      const oSc = 0.6 + openP * 2.8;
      rWaterUltLeft.scale.setScalar(oSc);
      rWaterUltRight.scale.setScalar(oSc);
      rWaterUltLeft.position.x = -THREE.MathUtils.lerp(4.0, 9.2, openP);
      rWaterUltRight.position.x = THREE.MathUtils.lerp(4.0, 9.2, openP);
    }

    rWaterTrapMesh.visible = Boolean(animState.wt);
    if (rWaterTrapMesh.visible) {
      rWaterTrapMesh.rotation.y = elapsed * 2.4;
      rWaterTrapMesh.scale.setScalar(1.0 + Math.sin(elapsed * 7.0) * 0.04);
    }

    const isSmoke = Boolean(animState.smk);
    scaleMat.transparent = isSmoke;
    coreMat.transparent = isSmoke;
    scaleMat.opacity = isSmoke ? 0.28 : 1.0;
    coreMat.opacity = isSmoke ? 0.28 : 1.0;

    for (let i = 0; i < rig.tailSegments.length; i++) {
      rig.tailSegments[i].rotation.y = Math.sin(elapsed * 2.8 - i * 0.55) * (0.06 + i * 0.014);
      rig.tailSegments[i].rotation.x = hoverBlend * 0.045;
    }

    wingUniforms.uTime.value = elapsed;
    wingUniforms.uSunDir.value.copy(envState.sunDir);
    wingUniforms.uLightLevel.value = THREE.MathUtils.clamp((envState.sunIntensity || 0.2) * 0.85 + 0.16, 0.16, 1.0);
    wingUniforms.uOpacity.value = isSmoke
      ? 0.22
      : currentTheme && currentTheme.wingOpacity !== undefined
        ? currentTheme.wingOpacity
        : 0.88;

    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - safeDt);
      const fl = hitFlashTimer / 0.24;
      scaleMat.emissive.setHex(0xffffff);
      scaleMat.emissiveIntensity = fl * 0.65;
      coreMat.emissive.setHex(0xffffff);
      coreMat.emissiveIntensity = fl * 0.65;
    } else if (animState.locked) {
      scaleMat.emissive.setHex(0xfacc15);
      scaleMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 28.0) * 0.25;
      coreMat.emissive.setHex(0xfacc15);
      coreMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 28.0) * 0.25;
    } else if (isSmoke) {
      scaleMat.emissive.setHex(0x22c55e);
      scaleMat.emissiveIntensity = 0.42;
      coreMat.emissive.setHex(0x22c55e);
      coreMat.emissiveIntensity = 0.42;
    } else if (animState.bgI && animState.bgI > 0.04) {
      const glowHex = animState.bgC || (currentTheme ? currentTheme.mouthAuraColor : 0xff7b29);
      scaleMat.emissive.setHex(glowHex);
      scaleMat.emissiveIntensity = Math.min(0.85, animState.bgI * 0.65);
      coreMat.emissive.setHex(glowHex);
      coreMat.emissiveIntensity = Math.min(0.85, animState.bgI * 0.65);
    } else {
      scaleMat.emissiveIntensity = 0.0;
      coreMat.emissiveIntensity = 0.0;
    }
  }

  function dispose() {
    scene.remove(root);
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
    [...Object.values(mats), ...remoteDisposables].forEach((m) => m.dispose());
  }

  return {
    root,
    rig,
    applyTheme,
    triggerHitFlash,
    animate,
    dispose
  };
}
