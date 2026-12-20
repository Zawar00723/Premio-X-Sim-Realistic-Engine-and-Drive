import * as THREE from 'three';
import { Drive3DMapMeta, FuelStationZone, TrackSample } from '../../types/drive3d';

export interface WorldDisposableBag {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  lampBulbs: THREE.MeshStandardMaterial[];
  canopyLights: THREE.PointLight[];
}

export function createWorldDisposableBag(): WorldDisposableBag {
  return {
    geometries: [],
    materials: [],
    textures: [],
    lampBulbs: [],
    canopyLights: [],
  };
}

export function disposeWorldBag(bag: WorldDisposableBag): void {
  bag.geometries.forEach((g) => g.dispose());
  bag.materials.forEach((m) => m.dispose());
  bag.textures.forEach((t) => t.dispose());
  bag.geometries.length = 0;
  bag.materials.length = 0;
  bag.textures.length = 0;
  bag.lampBulbs.length = 0;
  bag.canopyLights.length = 0;
}

function makeTextTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Multi-part roadside Fuel Station positioned cleanly on the widened pull-off bay.
 * Includes concrete apron, safety zone markings, 4 canopy columns, lit canopy roof
 * with brand fascia & ceiling downlights, 2 dual-sided pump dispensers with hoses,
 * convenience kiosk with lit storefront, protective bollards, and tall highway pylon sign.
 */
export function buildFuelStationGroup(
  sample: TrackSample,
  fs: FuelStationZone,
  anisotropy: number,
  bag: WorldDisposableBag
): THREE.Group {
  const group = new THREE.Group();
  const side = fs.side;
  const padX = sample.x + sample.nx * (side * fs.bayCenterLatM);
  const padZ = sample.z + sample.nz * (side * fs.bayCenterLatM);
  const yaw = Math.atan2(-sample.tx, -sample.tz);

  group.position.set(padX, sample.y, padZ);
  group.rotation.y = yaw;

  const bayW = fs.bayHalfWidthM * 2 + 1.8;
  const bayL = fs.bayHalfLenM * 2 + 2.0;

  // Materials
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 });
  const padTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x854d0e,
    emissiveIntensity: 0.15,
    roughness: 0.5,
  });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.25 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    emissive: 0x0d9488,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const accentBandMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.95,
    roughness: 0.25,
  });
  const ceilingGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8e7,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const pumpBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.55 });
  const pumpScreenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const hoseMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
  const kioskWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.7,
    roughness: 0.15,
    metalness: 0.3,
  });

  bag.materials.push(
    concreteMat,
    padTrimMat,
    pillarMat,
    darkMetalMat,
    roofMat,
    fasciaMat,
    accentBandMat,
    ceilingGlowMat,
    pumpBodyMat,
    pumpScreenMat,
    hoseMat,
    bollardMat,
    kioskWallMat,
    glassMat
  );
  bag.lampBulbs.push(ceilingGlowMat, glassMat);

  // Branded fascia sign texture
  const signTex = makeTextTexture(
    512,
    128,
    (ctx) => {
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 96, 512, 32);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fs.brandName, 256, 50);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('STOP · ENGINE OFF · LIGHTS OFF', 256, 112);
    },
    anisotropy
  );
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  bag.textures.push(signTex);
  bag.materials.push(signMat);

  // Tall pylon price sign texture
  const pylonTex = makeTextTexture(
    256,
    384,
    (ctx) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 384);
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(10, 10, 236, 95);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FUEL', 128, 72);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(16, 125, 224, 52);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(fs.priceLabel, 128, 160);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('UNLEADED', 128, 225);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 28px monospace';
      ctx.fillText('OPEN 24H', 128, 275);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('NO ENGINE · NO LIGHTS', 128, 338);
    },
    anisotropy
  );
  const pylonFaceMat = new THREE.MeshStandardMaterial({
    map: pylonTex,
    emissive: 0xffffff,
    emissiveMap: pylonTex,
    emissiveIntensity: 0.6,
    roughness: 0.28,
  });
  bag.textures.push(pylonTex);
  bag.materials.push(pylonFaceMat);

  // 1. Concrete apron pad (flush over asphalt bay)
  const apronGeo = new THREE.BoxGeometry(bayW + 2.2, 0.08, bayL);
  const apron = new THREE.Mesh(apronGeo, concreteMat);
  apron.position.set(0.4 * side, 0.015, 0);
  apron.receiveShadow = true;
  group.add(apron);
  bag.geometries.push(apronGeo);

  // Painted yellow stop-box border marking the parking lane next to pumps
  const borderLongGeo = new THREE.BoxGeometry(0.18, 0.04, bayL - 8.5);
  const borderShortGeo = new THREE.BoxGeometry(4.4, 0.04, 0.18);
  const bInner = new THREE.Mesh(borderLongGeo, padTrimMat);
  bInner.position.set(-2.15 * side, 0.048, 0);
  const bOuter = new THREE.Mesh(borderLongGeo, padTrimMat);
  bOuter.position.set(2.15 * side, 0.048, 0);
  const bFront = new THREE.Mesh(borderShortGeo, padTrimMat);
  bFront.position.set(0, 0.048, -(bayL * 0.5 - 4.25));
  const bBack = new THREE.Mesh(borderShortGeo, padTrimMat);
  bBack.position.set(0, 0.048, bayL * 0.5 - 4.25);
  group.add(bInner, bOuter, bFront, bBack);
  bag.geometries.push(borderLongGeo, borderShortGeo);

  // 2. Canopy columns (placed outside the car drive-through lane so player never hits a pillar!)
  const canopyCenterX = 1.65 * side;
  const canopyWidth = 8.4;
  const canopyLen = 19.0;
  const canopyY = 4.95;

  const colGeo = new THREE.CylinderGeometry(0.24, 0.28, canopyY, 10);
  const plinthGeo = new THREE.BoxGeometry(0.85, 0.36, 0.85);
  const pumpSideX = 3.25 * side; // Island sits outboard of the parking lane
  const colPositions: [number, number][] = [
    [-2.8 * side, -7.2],
    [-2.8 * side, 7.2],
    [pumpSideX + 1.55 * side, -7.2],
    [pumpSideX + 1.55 * side, 7.2],
  ];
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(colGeo, pillarMat);
    col.position.set(cx, canopyY * 0.5, cz);
    col.castShadow = true;
    const plinth = new THREE.Mesh(plinthGeo, bollardMat);
    plinth.position.set(cx, 0.18, cz);
    group.add(col, plinth);
  }
  bag.geometries.push(colGeo, plinthGeo);

  // 3. Canopy roof + branded fascia bands + glowing ceiling panels
  const roofGeo = new THREE.BoxGeometry(canopyWidth, 0.88, canopyLen);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(canopyCenterX, canopyY + 0.4, 0);
  roof.castShadow = true;
  group.add(roof);

  const stripeXGeo = new THREE.BoxGeometry(canopyWidth + 0.16, 0.18, canopyLen + 0.16);
  const stripeX = new THREE.Mesh(stripeXGeo, accentBandMat);
  stripeX.position.set(canopyCenterX, canopyY + 0.14, 0);
  group.add(stripeX);

  const fasciaSideGeo = new THREE.BoxGeometry(0.14, 0.72, canopyLen - 0.6);
  const fRoad = new THREE.Mesh(fasciaSideGeo, fasciaMat);
  fRoad.position.set(canopyCenterX - side * (canopyWidth * 0.5 + 0.04), canopyY + 0.42, 0);
  const fBack = new THREE.Mesh(fasciaSideGeo, fasciaMat);
  fBack.position.set(canopyCenterX + side * (canopyWidth * 0.5 + 0.04), canopyY + 0.42, 0);
  group.add(fRoad, fBack);

  const endSignGeo = new THREE.PlaneGeometry(canopyWidth - 0.6, 0.82);
  const sFront = new THREE.Mesh(endSignGeo, signMat);
  sFront.position.set(canopyCenterX, canopyY + 0.42, canopyLen * 0.5 + 0.06);
  const sRear = new THREE.Mesh(endSignGeo, signMat);
  sRear.position.set(canopyCenterX, canopyY + 0.42, -(canopyLen * 0.5 + 0.06));
  sRear.rotation.y = Math.PI;
  group.add(sFront, sRear);

  // Side sign plaque facing oncoming drivers on the road
  const roadSignGeo = new THREE.PlaneGeometry(9.2, 0.82);
  const sSide = new THREE.Mesh(roadSignGeo, signMat);
  sSide.position.set(canopyCenterX - side * (canopyWidth * 0.5 + 0.12), canopyY + 0.42, 0);
  sSide.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  group.add(sSide);

  // Ceiling LED downlight strips
  const panelGeo = new THREE.BoxGeometry(1.1, 0.06, 2.8);
  for (const lz of [-5.2, 0, 5.2]) {
    for (const lx of [-1.4, 1.4]) {
      const panel = new THREE.Mesh(panelGeo, ceilingGlowMat);
      panel.position.set(canopyCenterX + lx, canopyY - 0.05, lz);
      group.add(panel);
    }
  }
  bag.geometries.push(roofGeo, stripeXGeo, fasciaSideGeo, endSignGeo, roadSignGeo, panelGeo);

  // Warm canopy downlight for dusk/night readability
  const canopyLight = new THREE.PointLight(0xfff4d6, 26, 28, 1.5);
  canopyLight.position.set(canopyCenterX, canopyY - 0.6, 0);
  group.add(canopyLight);
  bag.canopyLights.push(canopyLight);

  // 4. Two dual-sided fuel pump dispenser islands (set cleanly outside parking lane)
  const islandGeo = new THREE.BoxGeometry(1.5, 0.22, 3.6);
  const dispBodyGeo = new THREE.BoxGeometry(0.92, 1.65, 1.35);
  const dispCapGeo = new THREE.BoxGeometry(1.06, 0.28, 1.52);
  const screenGeo = new THREE.BoxGeometry(0.96, 0.42, 0.68);
  const hoseGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6);
  const bollardGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.92, 8);

  for (const pz of [-4.2, 4.2]) {
    const island = new THREE.Mesh(islandGeo, concreteMat);
    island.position.set(pumpSideX, 0.11, pz);
    group.add(island);

    const disp = new THREE.Mesh(dispBodyGeo, pumpBodyMat);
    disp.position.set(pumpSideX, 1.02, pz);
    disp.castShadow = true;
    const cap = new THREE.Mesh(dispCapGeo, fasciaMat);
    cap.position.set(pumpSideX, 1.98, pz);
    const scr = new THREE.Mesh(screenGeo, pumpScreenMat);
    scr.position.set(pumpSideX, 1.48, pz);
    const hoseL = new THREE.Mesh(hoseGeo, hoseMat);
    hoseL.position.set(pumpSideX - 0.48, 1.05, pz + 0.56);
    hoseL.rotation.z = 0.22;
    const hoseR = new THREE.Mesh(hoseGeo, hoseMat);
    hoseR.position.set(pumpSideX + 0.48, 1.05, pz - 0.56);
    hoseR.rotation.z = -0.22;
    group.add(disp, cap, scr, hoseL, hoseR);

    for (const bz of [-1.55, 1.55]) {
      const b = new THREE.Mesh(bollardGeo, bollardMat);
      b.position.set(pumpSideX - side * 0.65, 0.46, pz + bz);
      group.add(b);
    }
  }
  bag.geometries.push(islandGeo, dispBodyGeo, dispCapGeo, screenGeo, hoseGeo, bollardGeo);

  // 5. Small roadside convenience kiosk tucked behind the islands
  const kioskGeo = new THREE.BoxGeometry(3.4, 3.2, 11.0);
  const kioskX = pumpSideX + side * 4.8;
  const kiosk = new THREE.Mesh(kioskGeo, kioskWallMat);
  kiosk.position.set(kioskX, 1.6, 0);
  kiosk.castShadow = true;
  const kioskGlassGeo = new THREE.BoxGeometry(0.12, 1.9, 8.2);
  const kioskGlass = new THREE.Mesh(kioskGlassGeo, glassMat);
  kioskGlass.position.set(kioskX - side * 1.72, 1.35, 0);
  const kioskRoofGeo = new THREE.BoxGeometry(4.2, 0.38, 11.8);
  const kioskRoof = new THREE.Mesh(kioskRoofGeo, fasciaMat);
  kioskRoof.position.set(kioskX, 3.35, 0);
  group.add(kiosk, kioskGlass, kioskRoof);
  bag.geometries.push(kioskGeo, kioskGlassGeo, kioskRoofGeo);

  // 6. Tall roadside pylon sign placed ahead of entrance so players see it from 200m+
  const pylonPostGeo = new THREE.BoxGeometry(0.45, 7.6, 0.45);
  const pylonBoxGeo = new THREE.BoxGeometry(0.42, 3.8, 2.5);
  const pylonFaceGeo = new THREE.PlaneGeometry(2.4, 3.6);
  const pylonGroup = new THREE.Group();
  pylonGroup.position.set(pumpSideX + side * 1.6, 0, fs.bayHalfLenM - 1.5);
  const pylonPost = new THREE.Mesh(pylonPostGeo, darkMetalMat);
  pylonPost.position.y = 3.8;
  const pylonBox = new THREE.Mesh(pylonBoxGeo, darkMetalMat);
  pylonBox.position.y = 7.4;
  const pFaceA = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pFaceA.position.set(-0.22, 7.4, 0);
  pFaceA.rotation.y = -Math.PI / 2;
  const pFaceB = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pFaceB.position.set(0.22, 7.4, 0);
  pFaceB.rotation.y = Math.PI / 2;
  const pFaceFwd = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pFaceFwd.position.set(0, 7.4, 1.26);
  const pFaceBack = new THREE.Mesh(pylonFaceGeo, pylonFaceMat);
  pFaceBack.position.set(0, 7.4, -1.26);
  pFaceBack.rotation.y = Math.PI;
  pylonGroup.add(pylonPost, pylonBox, pFaceA, pFaceB, pFaceFwd, pFaceBack);
  group.add(pylonGroup);
  bag.geometries.push(pylonPostGeo, pylonBoxGeo, pylonFaceGeo);

  return group;
}

/**
 * Overhead green highway gantry signs spanning the 6-lane divided expressway.
 */
export function buildHighwaySignGantries(
  samples: TrackSample[],
  meta: Drive3DMapMeta,
  anisotropy: number,
  bag: WorldDisposableBag
): THREE.Group {
  const root = new THREE.Group();
  const n = samples.length;
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 });
  const pillarGeo = new THREE.CylinderGeometry(0.22, 0.28, 7.2, 8);
  const beamGeo = new THREE.BoxGeometry(28.5, 0.65, 0.65);
  bag.materials.push(pillarMat);
  bag.geometries.push(pillarGeo, beamGeo);

  const labels = [
    ['EXPRESSWAY NORTH', '3 LANES · FUEL 200m ←'],
    ['DIVIDED INTERSTATE', 'LTV 120 · HTV 110 KM/H'],
    ['ALPINE LOOP EAST', 'KEEP LEFT EXCEPT TO PASS'],
    ['SERVICE PLAZA AHEAD', 'TURN OFF ENGINE & LIGHTS'],
  ];

  const signGeo = new THREE.BoxGeometry(11.5, 2.5, 0.28);
  bag.geometries.push(signGeo);

  const step = Math.floor(n / 4);
  for (let k = 0; k < 4; k++) {
    const idx = (k * step + 18) % n;
    const s = samples[idx];
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = Math.atan2(-s.tx, -s.tz);

    const pL = new THREE.Mesh(pillarGeo, pillarMat);
    pL.position.set(-(s.leftBarrierHalfWidth + 0.6), 3.6, 0);
    const pR = new THREE.Mesh(pillarGeo, pillarMat);
    pR.position.set(s.rightBarrierHalfWidth + 0.6, 3.6, 0);
    const beam = new THREE.Mesh(beamGeo, pillarMat);
    beam.position.set(0, 7.1, 0);
    g.add(pL, pR, beam);

    const [line1, line2] = labels[k % labels.length];
    const tex = makeTextTexture(
      512,
      128,
      (ctx) => {
        ctx.fillStyle = '#065f46';
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, 496, 112);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(line1, 256, 52);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(line2, 256, 94);
      },
      anisotropy
    );
    const sMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    bag.textures.push(tex);
    bag.materials.push(sMat);

    const sign = new THREE.Mesh(signGeo, sMat);
    sign.position.set(-6.55, 6.2, 0.35);
    g.add(sign);
    root.add(g);
  }
  void meta;
  return root;
}

/**
 * Drag Strip Christmas Tree starting lights, distance boards (60ft, 1/8, 1/4, 1/2 MI),
 * bleachers, and floodlight towers.
 */
export function buildDragStripProps(
  samples: TrackSample[],
  startIdx: number,
  anisotropy: number,
  bag: WorldDisposableBag
): THREE.Group {
  const root = new THREE.Group();
  const s0 = samples[startIdx];
  const yaw = Math.atan2(-s0.tx, -s0.tz);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.36 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.2 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.4 });
  const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.3 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  bag.materials.push(metalMat, redMat, amberMat, greenMat, standMat, roofMat);

  // Christmas Tree Center Tower
  const tree = new THREE.Group();
  tree.position.set(s0.x, s0.y, s0.z - 8);
  tree.rotation.y = yaw;
  const mastGeo = new THREE.BoxGeometry(0.32, 3.6, 0.32);
  const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const mast = new THREE.Mesh(mastGeo, metalMat);
  mast.position.y = 1.8;
  tree.add(mast);

  const bulbHeights = [
    { y: 3.1, mat: amberMat },
    { y: 2.65, mat: amberMat },
    { y: 2.2, mat: amberMat },
    { y: 1.72, mat: greenMat },
    { y: 1.25, mat: redMat },
  ];
  for (const b of bulbHeights) {
    for (const bx of [-0.24, 0.24]) {
      const m = new THREE.Mesh(bulbGeo, b.mat);
      m.position.set(bx, b.y, 0.16);
      tree.add(m);
    }
  }
  root.add(tree);
  bag.geometries.push(mastGeo, bulbGeo);

  // Spectator grandstand on the right side so the left fuel bay stays completely clear
  const standGroup = new THREE.Group();
  standGroup.position.set(s0.x + 19.5, s0.y, s0.z - 42);
  standGroup.rotation.y = yaw;
  const tierGeo = new THREE.BoxGeometry(2.6, 0.9, 66);
  for (let t = 0; t < 4; t++) {
    const tier = new THREE.Mesh(tierGeo, standMat);
    tier.position.set(t * 2.2, 0.45 + t * 0.88, 0);
    standGroup.add(tier);
  }
  const awningGeo = new THREE.BoxGeometry(10.5, 0.4, 68);
  const awning = new THREE.Mesh(awningGeo, roofMat);
  awning.position.set(3.4, 6.2, 0);
  standGroup.add(awning);
  root.add(standGroup);
  bag.geometries.push(tierGeo, awningGeo);

  // Distance marker boards along the dead-straight strip
  const markers = [
    { distM: 18.3, label: '60 FT' },
    { distM: 201.17, label: '1/8 MI' },
    { distM: 402.34, label: '1/4 MI' },
    { distM: 804.67, label: '1/2 MI' },
    { distM: 1000, label: '1000 M' },
    { distM: 1200, label: 'BRAKE' },
  ];
  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6);
  const boardGeo = new THREE.BoxGeometry(2.8, 1.3, 0.14);
  bag.geometries.push(postGeo, boardGeo);

  for (const mk of markers) {
    const tex = makeTextTexture(
      256,
      128,
      (ctx) => {
        ctx.fillStyle = mk.label === 'BRAKE' ? '#991b1b' : '#111827';
        ctx.fillRect(0, 0, 256, 128);
        ctx.strokeStyle = mk.label === '1/4 MI' ? '#f59e0b' : '#ffffff';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, 244, 116);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 54px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mk.label, 128, 66);
      },
      anisotropy
    );
    const bMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    bag.textures.push(tex);
    bag.materials.push(bMat);

    // Put on right shoulder so left-side fuel bay isn't obstructed
    const mg = new THREE.Group();
    mg.position.set(s0.x + 10.6, s0.y, s0.z - mk.distM);
    const post = new THREE.Mesh(postGeo, metalMat);
    post.position.y = 1.4;
    const board = new THREE.Mesh(boardGeo, bMat);
    board.position.y = 2.6;
    board.rotation.y = -Math.PI / 5;
    mg.add(post, board);
    root.add(mg);
  }

  return root;
}

/**
 * Mountain Pass rocky cliff spires and hairpin chevron curve warning signs.
 */
export function buildMountainPassProps(
  samples: TrackSample[],
  bag: WorldDisposableBag
): THREE.Group {
  const root = new THREE.Group();
  const n = samples.length;
  const dummy = new THREE.Object3D();

  // Rocky cliff boulders / peaks hugging the winding slopes
  const rockGeo = new THREE.DodecahedronGeometry(12, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x575c66,
    roughness: 0.94,
    flatShading: true,
  });
  const rockCount = 110;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let placed = 0;
  for (let i = 0; i < n && placed < rockCount; i += 8) {
    const s = samples[i];
    if (s.inFuelBay) continue;
    const side = placed % 2 === 0 ? -1 : 1;
    const dist = (placed % 2 === 0 ? s.leftBarrierHalfWidth : s.rightBarrierHalfWidth) + 22 + ((i * 19) % 38);
    const rx = s.x + s.nx * side * dist;
    const rz = s.z + s.nz * side * dist;
    const sx = 1.0 + ((i * 13) % 16) / 10;
    const sy = 1.4 + ((i * 7) % 24) / 10;
    const sz = 1.0 + ((i * 11) % 15) / 10;
    dummy.position.set(rx, Math.max(-2, s.y - 6 + sy * 4.5), rz);
    dummy.rotation.set((i % 3) * 0.25, i * 0.7, (i % 5) * 0.12);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placed++, dummy.matrix);
  }
  rockInst.count = placed;
  rockInst.computeBoundingSphere();
  root.add(rockInst);
  bag.geometries.push(rockGeo);
  bag.materials.push(rockMat);

  // Yellow/Black hairpin chevron reflector boards along sharp corners
  const chevPostGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6);
  const chevSignGeo = new THREE.BoxGeometry(0.75, 0.75, 0.06);
  const chevMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  bag.geometries.push(chevPostGeo, chevSignGeo);
  bag.materials.push(chevMat, postMat);

  const chevPositions: THREE.Matrix4[] = [];
  const chevPostMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i += 6) {
    const s = samples[i];
    if (s.inFuelBay || Math.abs(s.curvature) < 0.011) continue;
    const outerSide = s.curvature > 0 ? -1 : 1; // place chevron on outer barrier edge of curve
    const bw = outerSide > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
    const cx = s.x + s.nx * outerSide * (bw + 0.5);
    const cz = s.z + s.nz * outerSide * (bw + 0.5);
    const yaw = Math.atan2(-s.tx, -s.tz);

    dummy.position.set(cx, s.y + 0.75, cz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevPostMatrices.push(dummy.matrix.clone());

    dummy.position.set(cx, s.y + 1.4, cz);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    chevPositions.push(dummy.matrix.clone());
  }

  if (chevPositions.length > 0) {
    const chevInst = new THREE.InstancedMesh(chevSignGeo, chevMat, chevPositions.length);
    const chevPostInst = new THREE.InstancedMesh(chevPostGeo, postMat, chevPositions.length);
    for (let i = 0; i < chevPositions.length; i++) {
      chevInst.setMatrixAt(i, chevPositions[i]);
      chevPostInst.setMatrixAt(i, chevPostMatrices[i]);
    }
    chevInst.computeBoundingSphere();
    chevPostInst.computeBoundingSphere();
    root.add(chevInst, chevPostInst);
  }

  return root;
}
