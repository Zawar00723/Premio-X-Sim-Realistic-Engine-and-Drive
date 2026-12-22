import * as THREE from 'three';
import { Drive3DState, VehicleChassisProfile } from '../../types/drive3d';
import { EngineVariant, SimulatorState } from '../../types/simulator';
import { getEngineSpec } from '../../engine/engineCatalog';

export type EngineBayLayoutKind = 'I4' | 'I6' | 'V8' | 'V6TT' | 'BOXER' | 'ROTARY';

export interface EngineBayHandle {
  bayGroup: THREE.Group;
  engineMountPivot: THREE.Group;
  pulleys: THREE.Object3D[];
  acClutchDisc: THREE.Object3D;
  beltTexture: THREE.CanvasTexture;
  fanLeft: THREE.Object3D;
  fanRight: THREE.Object3D;
  // Live kinematic animation state
  pulleyAngle: number;
  beltOffset: number;
  fanSpeedNorm: number;
  fanAngle: number;
  rockAngleZ: number;
  rockVelZ: number;
  prevRpm: number;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

export function getEngineBayLayout(variant: EngineVariant): EngineBayLayoutKind {
  switch (variant) {
    case '2JZ-GTE':
    case 'S54-I6':
    case 'ACTROS-OM471':
    case 'VOLVO-D16':
    case 'CUMMINS-ISX':
    case 'MAN-TGX-D26':
      return 'I6';
    case 'COYOTE-V8':
    case 'M156-V8':
    case 'POWERSTROKE-V8':
    case '1LR-V10':
    case 'F140-V12':
    case 'SCANIA-V8':
    case 'DUCATI-V4':
    case 'HARLEY-VTWIN':
      return 'V8';
    case 'VR38-V6TT':
      return 'V6TT';
    case 'EJ257-BOXER':
      return 'BOXER';
    case '13B-ROTARY':
      return 'ROTARY';
    default:
      return 'I4';
  }
}

function createSerpentineBeltTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15181e';
  ctx.fillRect(0, 0, 256, 64);

  // Diagonal chevron / poly-V rib marks so belt travel is unmistakable at every speed
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = '#2d333f';
    ctx.fillRect(x, 0, 6, 64);
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(x + 6, 0, 4, 64);
  }
  ctx.fillStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.fillRect(28, 22, 34, 18);
  ctx.fillRect(156, 22, 34, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function createValveCoverTexture(
  title: string,
  baseHex: string,
  textHex: string,
  stripeHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle machined ribs
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 18; y < 238; y += 22) {
    ctx.fillRect(16, y, 480, 4);
  }

  // Accent stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(24, 24, 464, 14);
  ctx.fillRect(24, 218, 464, 14);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function getValveCoverConfig(variant: EngineVariant): {
  label: string;
  baseHex: string;
  textHex: string;
  stripeHex: string;
  metalness: number;
  roughness: number;
} {
  switch (variant) {
    case 'B16B-VTEC':
      return {
        label: 'DOHC VTEC',
        baseHex: '#991b1b',
        textHex: '#f8fafc',
        stripeHex: '#cbd5e1',
        metalness: 0.25,
        roughness: 0.72,
      };
    case 'F20C-VTEC':
      return {
        label: 'HONDA VTEC',
        baseHex: '#b91c1c',
        textHex: '#f8fafc',
        stripeHex: '#111827',
        metalness: 0.28,
        roughness: 0.68,
      };
    case '2JZ-GTE':
      return {
        label: '2JZ-GTE 3000',
        baseHex: '#334155',
        textHex: '#f8fafc',
        stripeHex: '#ef4444',
        metalness: 0.72,
        roughness: 0.34,
      };
    case 'S54-I6':
      return {
        label: '///M POWER',
        baseHex: '#1e293b',
        textHex: '#f8fafc',
        stripeHex: '#0284c7',
        metalness: 0.55,
        roughness: 0.42,
      };
    case 'COYOTE-V8':
      return {
        label: '5.0L TI-VCT',
        baseHex: '#1e293b',
        textHex: '#60a5fa',
        stripeHex: '#2563eb',
        metalness: 0.4,
        roughness: 0.48,
      };
    case 'M156-V8':
      return {
        label: 'AMG 6.3 V8',
        baseHex: '#3f3f46',
        textHex: '#f8fafc',
        stripeHex: '#cbd5e1',
        metalness: 0.65,
        roughness: 0.36,
      };
    case 'POWERSTROKE-V8':
      return {
        label: 'POWER STROKE 6.7',
        baseHex: '#18181b',
        textHex: '#fbbf24',
        stripeHex: '#dc2626',
        metalness: 0.35,
        roughness: 0.55,
      };
    case '2.0-TDI':
      return {
        label: '2.0 TDI',
        baseHex: '#27272a',
        textHex: '#e2e8f0',
        stripeHex: '#dc2626',
        metalness: 0.3,
        roughness: 0.58,
      };
    case 'VR38-V6TT':
      return {
        label: 'VR38 GT-R',
        baseHex: '#b91c1c',
        textHex: '#f8fafc',
        stripeHex: '#e2e8f0',
        metalness: 0.35,
        roughness: 0.62,
      };
    case 'EJ257-BOXER':
      return {
        label: 'STI INTERCOOLER',
        baseHex: '#cbd5e1',
        textHex: '#dc2626',
        stripeHex: '#ec4899',
        metalness: 0.85,
        roughness: 0.28,
      };
    case '13B-ROTARY':
      return {
        label: '13B-REW TWIN',
        baseHex: '#475569',
        textHex: '#fb923c',
        stripeHex: '#f97316',
        metalness: 0.78,
        roughness: 0.3,
      };
    case '1LR-V10':
      return {
        label: '1LR-GUE 4.8 V10',
        baseHex: '#1f2937',
        textHex: '#f8fafc',
        stripeHex: '#ef4444',
        metalness: 0.72,
        roughness: 0.32,
      };
    case 'F140-V12':
      return {
        label: 'FERRARI 6.5 V12',
        baseHex: '#b91c1c',
        textHex: '#facc15',
        stripeHex: '#f5c400',
        metalness: 0.55,
        roughness: 0.44,
      };
    case '2NZ-FE':
      return {
        label: '2NZ-FE 1.3 VVT-i',
        baseHex: '#475569',
        textHex: '#f8fafc',
        stripeHex: '#f97316',
        metalness: 0.65,
        roughness: 0.40,
      };
    case 'ACTROS-OM471':
      return {
        label: 'OM471 12.8L',
        baseHex: '#1e293b',
        textHex: '#e2e8f0',
        stripeHex: '#38bdf8',
        metalness: 0.62,
        roughness: 0.46,
      };
    case 'VOLVO-D16':
      return {
        label: 'VOLVO D16K 750',
        baseHex: '#1e3a5f',
        textHex: '#f8fafc',
        stripeHex: '#94a3b8',
        metalness: 0.55,
        roughness: 0.44,
      };
    case 'SCANIA-V8':
      return {
        label: 'SCANIA DC16 V8',
        baseHex: '#7f1d1d',
        textHex: '#fde047',
        stripeHex: '#f59e0b',
        metalness: 0.58,
        roughness: 0.42,
      };
    case 'CUMMINS-ISX':
      return {
        label: 'CUMMINS ISX15',
        baseHex: '#b91c1c',
        textHex: '#fef08a',
        stripeHex: '#cbd5e1',
        metalness: 0.52,
        roughness: 0.48,
      };
    case 'MAN-TGX-D26':
      return {
        label: 'MAN D2676 I6',
        baseHex: '#0f766e',
        textHex: '#f8fafc',
        stripeHex: '#facc15',
        metalness: 0.55,
        roughness: 0.46,
      };
    case 'CD70-SINGLE':
      return {
        label: 'HONDA 72CC',
        baseHex: '#94a3b8',
        textHex: '#0f172a',
        stripeHex: '#dc2626',
        metalness: 0.85,
        roughness: 0.28,
      };
    case 'HARLEY-VTWIN':
      return {
        label: 'MILWAUKEE 114',
        baseHex: '#18181b',
        textHex: '#f8fafc',
        stripeHex: '#d4d4d8',
        metalness: 0.78,
        roughness: 0.24,
      };
    case 'HAYABUSA-1340':
      return {
        label: 'GSX-R 1340',
        baseHex: '#334155',
        textHex: '#fb923c',
        stripeHex: '#ea580c',
        metalness: 0.68,
        roughness: 0.36,
      };
    case 'R1-CROSSPLANE':
      return {
        label: 'CP4 YZF-R1',
        baseHex: '#1e3a8a',
        textHex: '#f8fafc',
        stripeHex: '#38bdf8',
        metalness: 0.68,
        roughness: 0.35,
      };
    case 'NINJA-ZX10R':
      return {
        label: 'KAWASAKI ZX-10R',
        baseHex: '#365314',
        textHex: '#bef264',
        stripeHex: '#65a30d',
        metalness: 0.64,
        roughness: 0.38,
      };
    case 'DUCATI-V4':
      return {
        label: 'DESMOSEDICI V4',
        baseHex: '#991b1b',
        textHex: '#f8fafc',
        stripeHex: '#cbd5e1',
        metalness: 0.65,
        roughness: 0.36,
      };
    default:
      return {
        label: 'VVT-i 16V',
        baseHex: '#64748b',
        textHex: '#0f172a',
        stripeHex: '#38bdf8',
        metalness: 0.68,
        roughness: 0.38,
      };
  }
}

export function buildEngineBayAssembly(
  variant: EngineVariant,
  profile: VehicleChassisProfile,
  anisotropy: number
): EngineBayHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const pulleys: THREE.Object3D[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const spec = getEngineSpec(variant);
  const isBike = spec.vehicleKind === 'BIKE';
  const L = profile.bodyLengthM;
  const W = profile.bodyWidthM;
  const H = profile.bodyHeightM;
  const groundClear = isBike ? 0.24 : profile.isTruck ? 0.44 : 0.22;
  const bayRearZ = isBike ? 0.28 : profile.isTruck ? -L * 0.14 : -0.98;
  const bayLen = isBike ? 0.56 : L * 0.33;
  const hoodZCenter = bayRearZ - bayLen * 0.5;
  const bayFloorY = groundClear + 0.04;
  const hoodRimY = isBike ? groundClear + 0.42 : groundClear + (profile.isTruck ? H * 0.32 : H * 0.42);

  const bayGroup = new THREE.Group();
  bayGroup.position.set(0, 0, 0);

  // Materials
  const bayWallMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x101319, roughness: 0.82, metalness: 0.22 })
  );
  const castBlockMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.68, metalness: 0.55 })
  );
  const darkMetalMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.55, metalness: 0.48 })
  );
  const chromeMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.18, metalness: 0.92 })
  );
  const redAccentMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 })
  );
  const blueCapMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.15 })
  );
  const hoseMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.78, metalness: 0.05 })
  );
  const exhaustMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x6b5848, roughness: 0.58, metalness: 0.62 })
  );

  const coverCfg = getValveCoverConfig(variant);
  const coverTex = createValveCoverTexture(
    coverCfg.label,
    coverCfg.baseHex,
    coverCfg.textHex,
    coverCfg.stripeHex,
    anisotropy
  );
  textures.push(coverTex);
  const valveCoverMat = regMat(
    new THREE.MeshStandardMaterial({
      map: coverTex,
      roughness: coverCfg.roughness,
      metalness: coverCfg.metalness,
    })
  );

  const beltTex = createSerpentineBeltTexture(anisotropy);
  textures.push(beltTex);
  const beltMat = regMat(
    new THREE.MeshStandardMaterial({
      map: beltTex,
      roughness: 0.72,
      metalness: 0.12,
    })
  );

  // =========================================================
  // 1. ENGINE BAY TUB, FIREWALL, STRUT TOWERS & RADIATOR CORE
  // =========================================================
  const bayInnerW = isBike ? 0.34 : W * 0.68;
  const bayFrontZ = bayRearZ - bayLen;

  if (!isBike) {
    const pan = new THREE.Mesh(regGeo(new THREE.BoxGeometry(bayInnerW, 0.04, bayLen)), bayWallMat);
    pan.position.set(0, bayFloorY, hoodZCenter);
    bayGroup.add(pan);

    const firewall = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(bayInnerW + 0.08, hoodRimY - bayFloorY, 0.06)),
      bayWallMat
    );
    firewall.position.set(0, (bayFloorY + hoodRimY) * 0.5, bayRearZ);
    bayGroup.add(firewall);

    const sideWallGeo = regGeo(new THREE.BoxGeometry(0.05, hoodRimY - bayFloorY, bayLen));
    const leftWall = new THREE.Mesh(sideWallGeo, bayWallMat);
    leftWall.position.set(-bayInnerW * 0.5, (bayFloorY + hoodRimY) * 0.5, hoodZCenter);
    const rightWall = new THREE.Mesh(sideWallGeo, bayWallMat);
    rightWall.position.set(bayInnerW * 0.5, (bayFloorY + hoodRimY) * 0.5, hoodZCenter);
    bayGroup.add(leftWall, rightWall);

    // Strut towers + sport tower brace
    const towerGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 14));
    const towerL = new THREE.Mesh(towerGeo, castBlockMat);
    towerL.position.set(-bayInnerW * 0.43, hoodRimY - 0.14, bayRearZ - 0.28);
    const towerR = new THREE.Mesh(towerGeo, castBlockMat);
    towerR.position.set(bayInnerW * 0.43, hoodRimY - 0.14, bayRearZ - 0.28);
    bayGroup.add(towerL, towerR);

    if (spec.redlineRpm >= 6800 || spec.hasTurbo) {
      const braceBar = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bayInnerW * 0.86, 0.024, 0.04)),
        chromeMat
      );
      braceBar.position.set(0, hoodRimY - 0.01, bayRearZ - 0.28);
      bayGroup.add(braceBar);
    }
  }

  // Front Core Support + Finned Aluminum Radiator + Pressure Cap
  const radZ = bayFrontZ + 0.09;
  const radHeight = (hoodRimY - bayFloorY) * (isBike ? 0.65 : 0.82);
  const radCenterY = bayFloorY + radHeight * 0.5 + 0.03;
  const radCore = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(bayInnerW * 0.74, radHeight, 0.065)),
    chromeMat
  );
  radCore.position.set(0, radCenterY, radZ);
  const radTopTank = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(bayInnerW * 0.78, 0.055, 0.095)),
    darkMetalMat
  );
  radTopTank.position.set(0, radCenterY + radHeight * 0.5, radZ);
  const radCap = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 12)), chromeMat);
  radCap.position.set(bayInnerW * 0.26, radCenterY + radHeight * 0.5 + 0.032, radZ);
  if (!spec.hasCarbChoke) {
    bayGroup.add(radCore, radTopTank, radCap);
  }

  // Twin Shroud-Mounted Multi-Blade Cooling Fans (rotate smoothly via thermostat/AC!)
  const createCoolingFan = (offsetX: number) => {
    const shroud = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(isBike ? 0.095 : 0.145, 0.016, 8, 20)),
      darkMetalMat
    );
    shroud.position.set(offsetX, radCenterY, radZ + 0.048);
    if (!spec.hasCarbChoke) bayGroup.add(shroud);

    const fanRotor = new THREE.Group();
    fanRotor.position.set(offsetX, radCenterY, radZ + 0.052);
    const hub = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12)), darkMetalMat);
    hub.rotation.x = Math.PI / 2;
    fanRotor.add(hub);

    const bladeGeo = regGeo(new THREE.BoxGeometry(0.036, isBike ? 0.075 : 0.115, 0.008));
    for (let b = 0; b < 7; b++) {
      const ang = (b * Math.PI * 2) / 7;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = ang;
      const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
      blade.position.y = isBike ? 0.05 : 0.075;
      blade.rotation.y = 0.48;
      bladeWrap.add(blade);
      fanRotor.add(bladeWrap);
    }
    fanRotor.visible = !spec.hasCarbChoke;
    bayGroup.add(fanRotor);
    return fanRotor;
  };

  const fanLeft = createCoolingFan(isBike ? -0.075 : -0.165);
  const fanRight = createCoolingFan(isBike ? 0.075 : 0.165);

  if (!isBike) {
    // 12V Battery + Positive Red Terminal Boot + Washer/Coolant Bottles
    const battery = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.22, 0.18, 0.16)), darkMetalMat);
    battery.position.set(-bayInnerW * 0.36, bayFloorY + 0.11, bayRearZ - 0.14);
    const redTerm = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.05, 0.03, 0.05)), redAccentMat);
    redTerm.position.set(-bayInnerW * 0.32, bayFloorY + 0.21, bayRearZ - 0.12);
    const coolantTank = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.13, 0.14, 0.15)),
      regMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, transparent: true, opacity: 0.78 }))
    );
    coolantTank.position.set(bayInnerW * 0.37, bayFloorY + 0.12, radZ + 0.22);
    const tankCap = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10)), blueCapMat);
    tankCap.position.set(bayInnerW * 0.37, bayFloorY + 0.2, radZ + 0.22);
    bayGroup.add(battery, redTerm, coolantTank, tankCap);

    // Flexible Upper Radiator Coolant Hose
    const upperHose = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10)),
      hoseMat
    );
    upperHose.rotation.x = Math.PI / 2.2;
    upperHose.rotation.z = -0.25;
    upperHose.position.set(0.12, radCenterY + radHeight * 0.34, radZ + 0.22);
    bayGroup.add(upperHose);
  }

  // =========================================================
  // 2. ENGINE MOUNT PIVOT + DISTINCT LAYOUT PER POWERTRAIN
  // =========================================================
  const layout = getEngineBayLayout(variant);
  const engineMountPivot = new THREE.Group();
  const engineCenterZ = isBike ? 0.02 : hoodZCenter + 0.04;
  const engineMountY = bayFloorY + (isBike ? 0.06 : 0.12);
  engineMountPivot.position.set(0, engineMountY, engineCenterZ);
  if (isBike) {
    engineMountPivot.scale.setScalar(0.62);
  }
  bayGroup.add(engineMountPivot);

  const createOilCap = (px: number, py: number, pz: number) => {
    const cap = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 12)), darkMetalMat);
    cap.position.set(px, py, pz);
    engineMountPivot.add(cap);
  };

  if (layout === 'I4') {
    const isTransverse = variant !== 'F20C-VTEC';
    const blockLen = 0.44;
    const blockW = 0.24;
    const blockH = 0.26;

    const blockMesh = new THREE.Mesh(
      regGeo(
        isTransverse
          ? new THREE.BoxGeometry(blockLen, blockH, blockW)
          : new THREE.BoxGeometry(blockW, blockH, blockLen)
      ),
      castBlockMat
    );
    blockMesh.position.set(0, blockH * 0.5, 0);
    blockMesh.castShadow = true;

    const coverMesh = new THREE.Mesh(
      regGeo(
        isTransverse
          ? new THREE.BoxGeometry(blockLen * 0.96, 0.065, blockW * 0.92)
          : new THREE.BoxGeometry(blockW * 0.92, 0.065, blockLen * 0.96)
      ),
      valveCoverMat
    );
    coverMesh.position.set(0, blockH + 0.032, 0);
    engineMountPivot.add(blockMesh, coverMesh);
    createOilCap(isTransverse ? -0.14 : 0.04, blockH + 0.07, isTransverse ? 0.04 : -0.14);

    // Intake Runners (4 distinct pipes) + Plenum
    const runnerGeo = regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10));
    for (let r = 0; r < 4; r++) {
      const offset = -0.135 + r * 0.09;
      const runner = new THREE.Mesh(runnerGeo, spec.isVtec ? darkMetalMat : castBlockMat);
      if (isTransverse) {
        runner.rotation.x = Math.PI / 3;
        runner.position.set(offset, blockH * 0.88, -0.14);
      } else {
        runner.rotation.z = Math.PI / 3;
        runner.position.set(-0.14, blockH * 0.88, offset);
      }
      engineMountPivot.add(runner);
    }

    // Cold-air intake duct + cone/box filter
    const intakePipe = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 12)),
      chromeMat
    );
    intakePipe.rotation.z = Math.PI / 2;
    intakePipe.position.set(isTransverse ? -0.22 : -0.18, blockH * 0.95, 0.08);
    engineMountPivot.add(intakePipe);
  } else if (layout === 'I6') {
    const blockMesh = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.24, 0.27, 0.62)),
      castBlockMat
    );
    blockMesh.position.set(0, 0.135, 0);
    blockMesh.castShadow = true;
    const coverMesh = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.22, 0.068, 0.6)),
      valveCoverMat
    );
    coverMesh.position.set(0, 0.3, 0);
    engineMountPivot.add(blockMesh, coverMesh);
    createOilCap(0.05, 0.34, -0.2);

    if (variant === 'S54-I6') {
      // 6 Individual Throttle Body (ITB) alloy velocity stacks + carbon plenum
      const trumpetGeo = regGeo(new THREE.CylinderGeometry(0.026, 0.018, 0.12, 10));
      for (let t = 0; t < 6; t++) {
        const stack = new THREE.Mesh(trumpetGeo, chromeMat);
        stack.rotation.z = Math.PI / 2.6;
        stack.position.set(-0.15, 0.25, -0.22 + t * 0.088);
        engineMountPivot.add(stack);
      }
      const cfrpAirbox = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.14, 0.12, 0.56)),
        darkMetalMat
      );
      cfrpAirbox.position.set(-0.22, 0.26, 0);
      engineMountPivot.add(cfrpAirbox);
    } else {
      // 2JZ-GTE Twin Sequential Turbos + Polished Over-Cover Intercooler Charge Pipe
      const turboHousing = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.055, 0.024, 10, 16)),
        chromeMat
      );
      turboHousing.rotation.y = Math.PI / 2;
      turboHousing.position.set(0.19, 0.18, -0.06);
      const turbo2 = turboHousing.clone();
      turbo2.position.z = 0.09;
      const chargePipe = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 12)),
        chromeMat
      );
      chargePipe.rotation.z = Math.PI / 2.15;
      chargePipe.position.set(-0.04, 0.35, -0.14);
      engineMountPivot.add(turboHousing, turbo2, chargePipe);
    }
  } else if (layout === 'V8') {
    const crankCase = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 0.22, 0.54)),
      castBlockMat
    );
    crankCase.position.set(0, 0.11, 0);
    engineMountPivot.add(crankCase);

    // Left & Right 45-degree V Cylinder Banks + Heads
    const bankGeo = regGeo(new THREE.BoxGeometry(0.16, 0.11, 0.52));
    const headL = new THREE.Mesh(bankGeo, valveCoverMat);
    headL.position.set(-0.16, 0.23, 0);
    headL.rotation.z = 0.56;
    const headR = new THREE.Mesh(bankGeo, valveCoverMat);
    headR.position.set(0.16, 0.23, 0);
    headR.rotation.z = -0.56;

    // Central V8 Intake Manifold Plenum
    const plenum = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.22, 0.095, 0.44)),
      variant === 'M156-V8' ? castBlockMat : darkMetalMat
    );
    plenum.position.set(0, 0.28, 0.02);

    const builderPlaque = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.11, 0.012, 0.07)),
      chromeMat
    );
    builderPlaque.position.set(0, 0.332, -0.05);

    // Exhaust Manifolds outer flank
    const headerGeo = regGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 10));
    headerGeo.rotateX(Math.PI / 2);
    const hdrL = new THREE.Mesh(headerGeo, exhaustMat);
    hdrL.position.set(-0.24, 0.14, 0);
    const hdrR = new THREE.Mesh(headerGeo, exhaustMat);
    hdrR.position.set(0.24, 0.14, 0);
    engineMountPivot.add(headL, headR, plenum, builderPlaque, hdrL, hdrR);
    createOilCap(0.14, 0.3, -0.18);
  } else if (layout === 'V6TT') {
    const coreBlock = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 0.21, 0.46)),
      castBlockMat
    );
    coreBlock.position.set(0, 0.105, 0);
    const bankL = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.15, 0.09, 0.44)), valveCoverMat);
    bankL.position.set(-0.15, 0.22, 0);
    bankL.rotation.z = 0.48;
    const bankR = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.15, 0.09, 0.44)), valveCoverMat);
    bankR.position.set(0.15, 0.22, 0);
    bankR.rotation.z = -0.48;

    // Twin Symmetric GT-R Plenums + Twin Aluminum Charge Pipes
    const plenL = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.095, 0.075, 0.36)), darkMetalMat);
    plenL.position.set(-0.075, 0.28, 0.02);
    const plenR = plenL.clone();
    plenR.position.x = 0.075;

    const pipeGeo = regGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 12));
    pipeGeo.rotateX(Math.PI / 2);
    const pipeL = new THREE.Mesh(pipeGeo, chromeMat);
    pipeL.position.set(-0.08, 0.29, -0.22);
    const pipeR = new THREE.Mesh(pipeGeo, chromeMat);
    pipeR.position.set(0.08, 0.29, -0.22);

    engineMountPivot.add(coreBlock, bankL, bankR, plenL, plenR, pipeL, pipeR);
    createOilCap(0.13, 0.28, -0.15);
  } else if (layout === 'BOXER') {
    // Subaru Horizontally-Opposed Flat-4 Heads + Top-Mount Intercooler
    const centerCase = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.24, 0.19, 0.36)),
      castBlockMat
    );
    centerCase.position.set(0, 0.1, 0.04);

    const flatHeadGeo = regGeo(new THREE.BoxGeometry(0.18, 0.14, 0.34));
    const bankL = new THREE.Mesh(flatHeadGeo, darkMetalMat);
    bankL.position.set(-0.21, 0.11, 0.04);
    const bankR = new THREE.Mesh(flatHeadGeo, darkMetalMat);
    bankR.position.set(0.21, 0.11, 0.04);

    // Signature Wrinkle-Red Spider Intake Manifold
    const spiderManifold = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 0.07, 0.22)),
      redAccentMat
    );
    spiderManifold.position.set(0, 0.22, -0.02);

    // Wide Silver Finned Top-Mount Intercooler (TMIC) right under the hood scoop!
    const tmic = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.38, 0.07, 0.22)),
      valveCoverMat
    );
    tmic.position.set(0, 0.31, 0.11);

    const blowOff = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.025, 0.03, 0.055, 10)),
      blueCapMat
    );
    blowOff.position.set(0.15, 0.35, 0.05);

    engineMountPivot.add(centerCase, bankL, bankR, spiderManifold, tmic, blowOff);
    createOilCap(-0.14, 0.24, -0.14);
  } else {
    // ROTARY (13B-REW): Compact Twin Rotor Housings tucked low + Curved Twin-Runner UIM
    const rotorHousing = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 12)),
      castBlockMat
    );
    rotorHousing.rotation.x = Math.PI / 2;
    rotorHousing.position.set(0, 0.14, 0.12);

    const curvedPlenum = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.26, 0.08, 0.28)),
      valveCoverMat
    );
    curvedPlenum.position.set(-0.03, 0.27, 0.08);

    const runnerGeo = regGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10));
    for (let r = 0; r < 3; r++) {
      const tube = new THREE.Mesh(runnerGeo, chromeMat);
      tube.rotation.z = -0.35;
      tube.position.set(0.09, 0.24, -0.01 + r * 0.07);
      engineMountPivot.add(tube);
    }

    const twinTurbo = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.05, 0.022, 8, 14)),
      exhaustMat
    );
    twinTurbo.rotation.y = Math.PI / 2;
    twinTurbo.position.set(0.17, 0.15, 0.1);
    engineMountPivot.add(rotorHousing, curvedPlenum, twinTurbo);
    createOilCap(-0.08, 0.32, -0.02);
  }

  // =========================================================
  // 3. FRONT ACCESSORY PULLEY TRAIN, A/C CLUTCH & SERPENTINE BELT
  // =========================================================
  const pulleyFrontZ = layout === 'I6' ? -0.325 : layout === 'ROTARY' ? -0.04 : -0.255;

  const makePulleyWheel = (r: number, px: number, py: number, rimColorHex = 0x94a3b8) => {
    const pGrp = new THREE.Group();
    pGrp.position.set(px, py, pulleyFrontZ);

    const wheel = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(r, r, 0.024, 18)),
      regMat(new THREE.MeshStandardMaterial({ color: rimColorHex, metalness: 0.82, roughness: 0.26 }))
    );
    wheel.rotation.x = Math.PI / 2;

    // Cross spokes / timing marks on pulley face so RPM spin is clearly readable!
    const bar = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(r * 1.65, r * 0.26, 0.028)),
      darkMetalMat
    );
    const bar2 = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(r * 0.26, r * 1.65, 0.028)),
      darkMetalMat
    );
    const bolt = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.032, 6)),
      chromeMat
    );
    bolt.rotation.x = Math.PI / 2;

    pGrp.add(wheel, bar, bar2, bolt);
    engineMountPivot.add(pGrp);
    pulleys.push(pGrp);
    return pGrp;
  };

  // Crank Harmonic Balancer (bottom-center), Water Pump (top-center), Alternator (top-left), Tensioner (mid)
  makePulleyWheel(0.072, 0, 0.09, 0x64748b);
  makePulleyWheel(0.046, -0.015, 0.21, 0xcbd5e1);
  makePulleyWheel(0.04, -0.14, 0.22, 0xdbe3ec);
  makePulleyWheel(0.03, 0.08, 0.18, 0x94a3b8);

  // Alternator Body behind alternator pulley
  const altBody = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.11, 14)),
    chromeMat
  );
  altBody.rotation.x = Math.PI / 2;
  altBody.position.set(-0.14, 0.22, pulleyFrontZ + 0.068);
  engineMountPivot.add(altBody);

  // A/C Compressor Housing + Freewheeling Outer Pulley + Electromagnetic Clutch Plate
  const acBody = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.12, 14)),
    castBlockMat
  );
  acBody.rotation.x = Math.PI / 2;
  acBody.position.set(0.14, 0.1, pulleyFrontZ + 0.072);
  engineMountPivot.add(acBody);

  // Outer AC pulley always spins with serpentine belt
  makePulleyWheel(0.046, 0.14, 0.1, 0x475569);

  // Inner A/C electromagnetic clutch disc ONLY spins when acCompressorEngaged === true!
  const acClutchDisc = new THREE.Group();
  acClutchDisc.position.set(0.14, 0.1, pulleyFrontZ - 0.015);
  const clutchFace = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.01, 12)),
    chromeMat
  );
  clutchFace.rotation.x = Math.PI / 2;
  const clutchRivetGeo = regGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.014, 6));
  clutchRivetGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const rivet = new THREE.Mesh(clutchRivetGeo, redAccentMat);
    rivet.position.set(Math.cos(a) * 0.018, Math.sin(a) * 0.018, -0.002);
    acClutchDisc.add(rivet);
  }
  acClutchDisc.add(clutchFace);
  engineMountPivot.add(acClutchDisc);

  // Continuous Closed-Loop Serpentine Belt Ribbon wrapping the pulley triangle
  const beltPts = [
    new THREE.Vector3(-0.145, 0.255, pulleyFrontZ),
    new THREE.Vector3(0.0, 0.252, pulleyFrontZ),
    new THREE.Vector3(0.105, 0.205, pulleyFrontZ),
    new THREE.Vector3(0.182, 0.1, pulleyFrontZ),
    new THREE.Vector3(0.135, 0.052, pulleyFrontZ),
    new THREE.Vector3(0.0, 0.02, pulleyFrontZ),
    new THREE.Vector3(-0.072, 0.088, pulleyFrontZ),
    new THREE.Vector3(-0.172, 0.21, pulleyFrontZ),
  ];
  const beltCurve = new THREE.CatmullRomCurve3(beltPts, true, 'catmullrom', 0.25);
  const beltTubeGeo = regGeo(new THREE.TubeGeometry(beltCurve, 44, 0.011, 6, true));
  const beltMesh = new THREE.Mesh(beltTubeGeo, beltMat);
  engineMountPivot.add(beltMesh);

  return {
    bayGroup,
    engineMountPivot,
    pulleys,
    acClutchDisc,
    beltTexture: beltTex,
    fanLeft,
    fanRight,
    pulleyAngle: 0,
    beltOffset: 0,
    fanSpeedNorm: 0,
    fanAngle: 0,
    rockAngleZ: 0,
    rockVelZ: 0,
    prevRpm: 0,
    geometries,
    materials,
    textures,
  };
}

export function updateEngineBayPhysics(
  handle: EngineBayHandle,
  sim: SimulatorState,
  drive3d: Drive3DState,
  dt: number
) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));

  // 1. Engine Mount Torque Rock + Starter Cranking Shudder + Thermal/Health Chop
  const rpmDelta = (sim.rpm - handle.prevRpm) / safeDt;
  handle.prevRpm = sim.rpm;

  let targetTorqueRock =
    THREE.MathUtils.clamp(rpmDelta * 0.000018, -0.055, 0.055) +
    sim.throttle * 0.028 * (sim.isRunning ? 1 : 0) +
    sim.shiftShock * 0.04;

  // Compression-stroke starter shudder while cranking
  if (sim.isCranking) {
    targetTorqueRock += Math.sin(sim.crankPhase * 2) * 0.052;
  }

  // Spring-damper physical rubber motor mount oscillation
  const mountStiffness = 220;
  const mountDamping = 14;
  const springAcc =
    (targetTorqueRock - handle.rockAngleZ) * mountStiffness -
    handle.rockVelZ * mountDamping;
  handle.rockVelZ += springAcc * safeDt;
  handle.rockAngleZ += handle.rockVelZ * safeDt;

  // High-frequency combustion & overheat/money-shift/misfire harmonic vibration
  const nowSec = performance.now() * 0.001;
  const misfireAmp =
    sim.engineHealth === 'MONEY_SHIFTED'
      ? 0.011
      : sim.isCranking
      ? 0.009
      : sim.isRunning
      ? (sim.coolantTempC >= 104 ? 0.007 : 0.0015) +
        sim.throttle * 0.0025 +
        (sim.idleInstability || 0) * 0.0085 +
        (sim.misfireActive ? 0.012 * (sim.misfireIntensity || 0.7) : 0)
      : 0;
  const unevenIdleRock =
    sim.isRunning && (sim.idleInstability || 0) > 0.08
      ? Math.sin(nowSec * 9.5) * 0.022 * sim.idleInstability +
        (sim.misfireActive ? -0.028 * (sim.misfireIntensity || 0.6) : 0)
      : 0;
  const microRoll = Math.sin(nowSec * 52) * misfireAmp;
  const microHeave = Math.cos(nowSec * 68) * misfireAmp * 0.12;

  handle.engineMountPivot.rotation.z = -(handle.rockAngleZ + unevenIdleRock + microRoll);
  handle.engineMountPivot.rotation.x = sim.isCranking ? Math.cos(sim.crankPhase * 2) * 0.012 : 0;
  handle.engineMountPivot.position.y =
    (handle.bayGroup.userData.baseMountY as number | undefined ?? handle.engineMountPivot.position.y) +
    microHeave;

  // Save base Y once
  if (handle.bayGroup.userData.baseMountY === undefined) {
    handle.bayGroup.userData.baseMountY = handle.engineMountPivot.position.y;
  }

  // 2. Crank, Alternator, Water Pump, A/C Pulleys & Scrolling Serpentine Belt
  if (sim.rpm > 8) {
    // Visual angular rate clearly proportional to live RPM without wagon-wheel strobe freeze
    const crankRadPerSec = (sim.rpm / 60) * Math.PI * 0.35;
    const dAngle = crankRadPerSec * safeDt;
    handle.pulleyAngle = (handle.pulleyAngle + dAngle) % (Math.PI * 200);
    handle.beltOffset = (handle.beltOffset + dAngle * 0.14) % 1;
    handle.beltTexture.offset.x = -handle.beltOffset;

    for (let i = 0; i < handle.pulleys.length; i++) {
      // Alternator & water pump spin faster than harmonic balancer
      const ratio = i === 0 ? 1.0 : i === 2 ? 1.7 : 1.35;
      handle.pulleys[i].rotation.z = -handle.pulleyAngle * ratio;
    }
    if (sim.acCompressorEngaged && sim.isRunning) {
      handle.acClutchDisc.rotation.z = -handle.pulleyAngle * 1.35;
    }
  }

  // 3. Thermostat & A/C-Driven Cooling Fans (smooth spin-up & coast-down)
  const isIgnOn = sim.ignition === 'ON' || sim.ignition === 'START';
  let targetFanNorm = 0;
  if (isIgnOn && sim.batteryVoltage > 9.5) {
    if (sim.coolantTempC >= 85) {
      targetFanNorm = Math.max(
        targetFanNorm,
        Math.min(1.0, (sim.coolantTempC - 84) / 16)
      );
    }
    if (sim.acCompressorEngaged || (sim.acEnabled && sim.isRunning)) {
      targetFanNorm = Math.max(targetFanNorm, sim.acCompressorEngaged ? 0.85 : 0.48);
    }
    if (sim.coolantTempC >= 102) {
      targetFanNorm = 1.0;
    }
  }
  // Subtle ram-air windmilling when cruising fast with fan off
  const ramAirNorm = Math.min(0.22, drive3d.worldSpeedKmh / 220);
  targetFanNorm = Math.max(targetFanNorm, ramAirNorm);

  const fanDamp = targetFanNorm > handle.fanSpeedNorm ? 5.5 : 2.2;
  handle.fanSpeedNorm += (targetFanNorm - handle.fanSpeedNorm) * (1 - Math.exp(-fanDamp * safeDt));

  if (handle.fanSpeedNorm > 0.003) {
    handle.fanAngle = (handle.fanAngle + handle.fanSpeedNorm * 24 * safeDt) % (Math.PI * 200);
    handle.fanLeft.rotation.z = -handle.fanAngle;
    handle.fanRight.rotation.z = -handle.fanAngle * 0.96;
  }
}
