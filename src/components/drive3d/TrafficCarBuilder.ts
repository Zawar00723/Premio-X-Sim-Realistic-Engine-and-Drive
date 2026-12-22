import * as THREE from 'three';
import { TrafficVehicleKind } from '../../types/drive3d';

export interface TrafficCarMeshEntry {
  root: THREE.Group;
  kind: TrafficVehicleKind;
  bodyMat: THREE.MeshPhysicalMaterial;
  colorCached: number;
  wheels: THREE.Mesh[];
  headMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  blinkerLMat: THREE.MeshStandardMaterial;
  blinkerRMat: THREE.MeshStandardMaterial;
}

export interface TrafficCarPoolResources {
  entries: TrafficCarMeshEntry[];
  dispose: () => void;
}

interface ArchetypeShared {
  shadowGeo: THREE.PlaneGeometry;
  shadowMat: THREE.MeshBasicMaterial;
  winMat: THREE.MeshPhysicalMaterial;
  darkMat: THREE.MeshStandardMaterial;
  claddingMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  geometries: THREE.BufferGeometry[];
  textures: THREE.Texture[];
  materials: THREE.Material[];
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.62, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAlloyWheelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 128, 128);
  // Outer rim barrel
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.fillStyle = '#d1d5db';
  ctx.fill();
  // Dark brake cavity
  ctx.beginPath();
  ctx.arc(64, 64, 38, 0, Math.PI * 2);
  ctx.fillStyle = '#1e2430';
  ctx.fill();
  // 5 sculpted metallic spokes
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 10;
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + Math.cos(ang) * 40, 64 + Math.sin(ang) * 40);
    ctx.stroke();
  }
  // Center cap
  ctx.beginPath();
  ctx.arc(64, 64, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#475569';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(64, 64, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeExtrudedSideProfile(
  pts: [number, number][],
  width: number,
  bevelSize = 0.045
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2); // legacy profile orientation
  return geo;
}

function makeExtrudedProfileFacingNegZ(
  pts: [number, number][],
  width: number,
  bevelSize = 0.045
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2); // +X -> -Z (front nose forward, matching headlights at -Z)
  return geo;
}

function trackGeo<T extends THREE.BufferGeometry>(shared: ArchetypeShared, g: T): T {
  shared.geometries.push(g);
  return g;
}

function addWheelAtCoords(
  root: THREE.Group,
  shared: ArchetypeShared,
  radius: number,
  width: number,
  coords: [number, number][]
): THREE.Mesh[] {
  const tireGeo = trackGeo(shared, new THREE.CylinderGeometry(radius, radius, width, 18));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(shared, new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width + 0.025, 16));
  rimGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  for (const [wx, wz] of coords) {
    const tire = new THREE.Mesh(tireGeo, shared.tireMat);
    const rim = new THREE.Mesh(rimGeo, shared.rimMat);
    tire.add(rim);
    tire.position.set(wx, radius, wz);
    tire.castShadow = true;
    wheels.push(tire);
    root.add(tire);
  }
  return wheels;
}

function addWheelSet(
  root: THREE.Group,
  shared: ArchetypeShared,
  radius: number,
  width: number,
  halfTrack: number,
  frontZ: number,
  rearZ: number
): THREE.Mesh[] {
  return addWheelAtCoords(root, shared, radius, width, [
    [-halfTrack, frontZ],
    [halfTrack, frontZ],
    [-halfTrack, rearZ],
    [halfTrack, rearZ],
  ]);
}

function addSideMirrors(
  root: THREE.Group,
  shared: ArchetypeShared,
  bodyMat: THREE.Material,
  xOffset: number,
  y: number,
  z: number
): void {
  const mirrorGeo = trackGeo(shared, new THREE.BoxGeometry(0.18, 0.11, 0.13));
  const stalkGeo = trackGeo(shared, new THREE.BoxGeometry(0.1, 0.05, 0.06));
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(stalkGeo, shared.darkMat);
    stalk.position.set(s * (xOffset - 0.06), y - 0.02, z);
    const cap = new THREE.Mesh(mirrorGeo, bodyMat);
    cap.position.set(s * (xOffset + 0.05), y + 0.01, z + 0.02);
    root.add(stalk, cap);
  }
}

export function buildTrafficCarEntry(
  kind: TrafficVehicleKind,
  initialColor: number,
  shared: ArchetypeShared
): TrafficCarMeshEntry {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: initialColor,
    metalness: kind === 'VAN' || kind === 'TRUCK' || kind === 'COACH' ? 0.24 : 0.52,
    roughness: kind === 'VAN' || kind === 'TRUCK' || kind === 'COACH' ? 0.36 : 0.22,
    clearcoat: kind === 'TRUCK' ? 0.65 : 1.0,
    clearcoatRoughness: 0.1,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff4d6,
    emissiveIntensity: 1.5,
    roughness: 0.12,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const blinkerLMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.22,
  });
  const blinkerRMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.22,
  });
  shared.materials.push(bodyMat, headMat, tailMat, blinkerLMat, blinkerRMat);

  // Grounding contact shadow plane under every car
  const shadowPlane = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  let wheels: THREE.Mesh[];

  if (kind === 'COUPE') {
    shadowPlane.scale.set(2.15, 2.55, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [-2.14, 0.22],
          [2.16, 0.2],
          [2.21, 0.56],
          [2.02, 0.72],
          [1.06, 0.84],
          [0.42, 1.26],
          [-0.68, 1.25],
          [-1.55, 0.84],
          [-2.18, 0.76],
          [-2.2, 0.34],
        ],
        1.78,
        0.055
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [0.98, 0.84],
          [0.36, 1.22],
          [-0.64, 1.21],
          [-1.44, 0.85],
        ],
        1.64,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Front splitter & aggressive intake
    const splitter = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.88, 0.08, 0.28)), shared.claddingMat);
    splitter.position.set(0, 0.2, -2.14);
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.12, 0.2, 0.08)), shared.darkMat);
    grille.position.set(0, 0.42, -2.23);

    // Sculpted rear lip spoiler
    const wing = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.68, 0.06, 0.24)), bodyMat);
    wing.position.set(0, 0.88, 2.08);
    wing.rotation.x = 0.14;
    const diffuser = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.64, 0.18, 0.14)), shared.claddingMat);
    diffuser.position.set(0, 0.28, 2.18);

    // Dual sport exhaust tips
    const exhGeo = trackGeo(shared, new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10));
    exhGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.52, 0.52]) {
      const tip = new THREE.Mesh(exhGeo, shared.chromeMat);
      tip.position.set(ex, 0.26, 2.24);
      root.add(tip);
    }

    // Swept LED lights & front/rear blinkers
    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.42, 0.1, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.62, 0.58, -2.18);
    hlL.rotation.z = -0.08;
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.62, 0.58, -2.18);
    hlR.rotation.z = 0.08;

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.48, 0.11, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.58, 0.68, 2.22);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.58, 0.68, 2.22);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.14, 0.09, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.84, 0.68, 2.2);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.84, 0.68, 2.2);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.85, 0.56, -2.15);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.85, 0.56, -2.15);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.42, 0.13, 0.04)), shared.plateMat);
    plate.position.set(0, 0.44, 2.24);

    addSideMirrors(root, shared, bodyMat, 0.9, 0.86, -0.58);
    wheels = addWheelSet(root, shared, 0.34, 0.26, 0.88, -1.35, 1.32);
    root.add(shell, glass, splitter, grille, wing, diffuser, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  } else if (kind === 'SUV') {
    shadowPlane.scale.set(2.25, 2.75, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [-2.32, 0.32],
          [2.32, 0.32],
          [2.38, 0.84],
          [2.16, 1.0],
          [1.26, 1.06],
          [0.72, 1.68],
          [-1.82, 1.7],
          [-2.28, 1.12],
          [-2.36, 0.52],
        ],
        1.86,
        0.05
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [1.18, 1.08],
          [0.68, 1.64],
          [-1.76, 1.65],
          [-2.22, 1.12],
        ],
        1.78,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Lower matte black body cladding + silver skid plates
    const skirtL = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.1, 0.22, 4.4)), shared.claddingMat);
    skirtL.position.set(-0.96, 0.4, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.96;
    const skidF = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.18, 0.16, 0.14)), shared.chromeMat);
    skidF.position.set(0, 0.36, -2.35);
    const skidR = skidF.clone();
    skidR.position.z = 2.34;

    // Chrome roof rails
    const railGeo = trackGeo(shared, new THREE.BoxGeometry(0.06, 0.06, 2.15));
    const railL = new THREE.Mesh(railGeo, shared.chromeMat);
    railL.position.set(-0.7, 1.77, 0.52);
    const railR = railL.clone();
    railR.position.x = 0.7;

    // Upright SUV grille & LED bars
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.18, 0.34, 0.08)), shared.darkMat);
    grille.position.set(0, 0.72, -2.39);
    const gBar = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.14, 0.05, 0.1)), shared.chromeMat);
    gBar.position.set(0, 0.78, -2.4);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.36, 0.15, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.72, 0.78, -2.37);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.72, 0.78, -2.37);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.42, 0.16, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.72, 0.96, 2.37);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.72, 0.96, 2.37);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.14, 0.12, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.92, 0.96, 2.35);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.92, 0.96, 2.35);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.9, 0.78, -2.35);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.9, 0.78, -2.35);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.42, 0.14, 0.04)), shared.plateMat);
    plate.position.set(0, 0.66, 2.38);

    addSideMirrors(root, shared, bodyMat, 0.94, 1.08, -0.78);
    wheels = addWheelSet(root, shared, 0.4, 0.27, 0.92, -1.48, 1.46);
    root.add(shell, glass, skirtL, skirtR, skidF, skidR, railL, railR, grille, gBar, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  } else if (kind === 'PICKUP') {
    shadowPlane.scale.set(2.35, 3.05, 1);
    // Cab front + open pickup bed side profile
    const cabGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [-0.25, 0.36],
          [2.56, 0.36],
          [2.64, 0.98],
          [2.44, 1.12],
          [1.42, 1.18],
          [0.86, 1.84],
          [-0.25, 1.84],
        ],
        1.9,
        0.045
      )
    );
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.castShadow = true;
    cab.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [1.34, 1.2],
          [0.82, 1.78],
          [-0.18, 1.78],
          [-0.18, 1.2],
        ],
        1.84,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Open pickup cargo bed walls + dark bed liner floor + tailgate
    const bedFloor = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.9, 0.36, 2.38)), shared.claddingMat);
    bedFloor.position.set(0, 0.54, 1.46);
    const bedSideGeo = trackGeo(shared, new THREE.BoxGeometry(0.16, 0.52, 2.38));
    const bedL = new THREE.Mesh(bedSideGeo, bodyMat);
    bedL.position.set(-0.9, 0.92, 1.46);
    bedL.castShadow = true;
    const bedR = new THREE.Mesh(bedSideGeo, bodyMat);
    bedR.position.set(0.9, 0.92, 1.46);
    bedR.castShadow = true;
    const tailgate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.94, 0.56, 0.14)), bodyMat);
    tailgate.position.set(0, 0.9, 2.62);

    // Bold chrome front & rear bumpers + tall chrome grille slats
    const frontBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.04, 0.28, 0.22)), shared.chromeMat);
    frontBump.position.set(0, 0.48, -2.62);
    const rearBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.02, 0.22, 0.2)), shared.chromeMat);
    rearBump.position.set(0, 0.48, 2.66);
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.24, 0.42, 0.08)), shared.darkMat);
    grille.position.set(0, 0.88, -2.65);
    for (const gy of [0.76, 0.88, 1.0]) {
      const bar = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.18, 0.045, 0.1)), shared.chromeMat);
      bar.position.set(0, gy, -2.67);
      root.add(bar);
    }

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.32, 0.24, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.78, 0.88, -2.64);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.78, 0.88, -2.64);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.18, 0.34, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.88, 0.94, 2.71);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.88, 0.94, 2.71);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.14, 0.12, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.88, 1.15, 2.69);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.88, 1.15, 2.69);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.92, 0.72, -2.61);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.92, 0.72, -2.61);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.42, 0.14, 0.04)), shared.plateMat);
    plate.position.set(0, 0.49, 2.77);

    addSideMirrors(root, shared, shared.claddingMat, 0.98, 1.24, -0.94);
    wheels = addWheelSet(root, shared, 0.44, 0.3, 0.96, -1.78, 1.72);
    root.add(cab, glass, bedFloor, bedL, bedR, tailgate, frontBump, rearBump, grille, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  } else if (kind === 'VAN') {
    shadowPlane.scale.set(2.3, 3.0, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [-2.58, 0.28],
          [2.54, 0.28],
          [2.6, 0.92],
          [2.26, 1.16],
          [1.68, 2.08],
          [-2.5, 2.12],
          [-2.62, 0.95],
        ],
        1.88,
        0.05
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [2.2, 1.18],
          [1.66, 2.02],
          [-2.42, 2.04],
          [-2.54, 1.26],
        ],
        1.82,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Commercial bumpers, side molding & rear split seam
    const frontBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.0, 0.26, 0.2)), shared.claddingMat);
    frontBump.position.set(0, 0.36, -2.56);
    const rearBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.0, 0.24, 0.18)), shared.claddingMat);
    rearBump.position.set(0, 0.36, 2.58);
    const seam = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.03, 1.65, 0.04)), shared.darkMat);
    seam.position.set(0, 1.28, 2.63);
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.16, 0.3, 0.08)), shared.darkMat);
    grille.position.set(0, 0.7, -2.6);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.32, 0.2, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.74, 0.76, -2.58);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.74, 0.76, -2.58);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.18, 0.52, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.88, 1.05, 2.61);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.88, 1.05, 2.61);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.14, 0.14, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.88, 1.38, 2.59);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.88, 1.38, 2.59);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.9, 0.68, -2.56);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.9, 0.68, -2.56);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.42, 0.14, 0.04)), shared.plateMat);
    plate.position.set(0, 0.66, 2.62);

    addSideMirrors(root, shared, shared.claddingMat, 0.98, 1.24, -1.62);
    wheels = addWheelSet(root, shared, 0.37, 0.25, 0.92, -1.7, 1.72);
    root.add(shell, glass, frontBump, rearBump, seam, grille, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  } else if (kind === 'COMPACT') {
    // COMPACT: small low-power city hatchback
    shadowPlane.scale.set(1.92, 2.24, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [-1.82, 0.22],
          [1.82, 0.22],
          [1.86, 0.66],
          [1.68, 0.8],
          [1.04, 0.88],
          [0.52, 1.44],
          [-1.36, 1.45],
          [-1.8, 0.88],
          [-1.86, 0.42],
        ],
        1.58,
        0.045
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [0.98, 0.9],
          [0.5, 1.4],
          [-1.3, 1.4],
          [-1.72, 0.9],
        ],
        1.5,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.92, 0.2, 0.08)), shared.darkMat);
    grille.position.set(0, 0.48, -1.87);
    const frontBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.62, 0.16, 0.14)), shared.claddingMat);
    frontBump.position.set(0, 0.28, -1.83);
    const rearBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.62, 0.16, 0.14)), shared.claddingMat);
    rearBump.position.set(0, 0.28, 1.84);
    const hatchLip = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.26, 0.05, 0.16)), shared.claddingMat);
    hatchLip.position.set(0, 1.45, 1.48);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.32, 0.14, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.54, 0.62, -1.86);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.54, 0.62, -1.86);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.24, 0.22, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.62, 0.78, 1.86);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.62, 0.78, 1.86);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.11, 0.1, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.74, 0.88, 1.85);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.74, 0.88, 1.85);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.72, 0.56, -1.84);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.72, 0.56, -1.84);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.38, 0.12, 0.04)), shared.plateMat);
    plate.position.set(0, 0.44, 1.87);

    addSideMirrors(root, shared, bodyMat, 0.82, 0.9, -0.58);
    wheels = addWheelSet(root, shared, 0.29, 0.2, 0.78, -1.16, 1.16);
    root.add(shell, glass, grille, frontBump, rearBump, hatchLip, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  } else if (kind === 'COACH') {
    // COACH: sleek 6-wheel highway touring bus (~9.4m long)
    shadowPlane.scale.set(2.85, 5.2, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [-4.6, 0.4],
          [4.56, 0.4],
          [4.66, 1.38],
          [4.34, 2.94],
          [4.12, 3.04],
          [-4.46, 3.04],
          [-4.66, 2.86],
          [-4.66, 0.92],
        ],
        2.3,
        0.055
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    // Panoramic tinted window band along sides & raked front windshield
    const glassGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [4.56, 1.44],
          [4.28, 2.66],
          [-4.44, 2.66],
          [-4.54, 1.48],
        ],
        2.24,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Metallic beltline livery stripe along both sides
    const stripeGeo = trackGeo(shared, new THREE.BoxGeometry(2.43, 0.14, 8.95));
    const stripe = new THREE.Mesh(stripeGeo, shared.chromeMat);
    stripe.position.set(0, 1.32, 0.04);

    // Twin roof A/C condenser pods
    const acGeo = trackGeo(shared, new THREE.BoxGeometry(1.48, 0.24, 1.85));
    const acF = new THREE.Mesh(acGeo, shared.plateMat);
    acF.position.set(0, 3.16, -1.0);
    const acR = new THREE.Mesh(acGeo, shared.plateMat);
    acR.position.set(0, 3.16, 1.9);

    // Dark front destination header & heavy bumpers
    const destBand = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.72, 0.22, 0.08)), shared.darkMat);
    destBand.position.set(0, 2.74, -4.46);
    const frontBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.44, 0.34, 0.22)), shared.claddingMat);
    frontBump.position.set(0, 0.5, -4.6);
    const rearBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.44, 0.34, 0.22)), shared.claddingMat);
    rearBump.position.set(0, 0.5, 4.6);
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.36, 0.34, 0.08)), shared.darkMat);
    grille.position.set(0, 0.88, -4.69);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.42, 0.18, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.82, 0.88, -4.67);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.82, 0.88, -4.67);

    // Upper corner marker lights
    const mkGeo = trackGeo(shared, new THREE.BoxGeometry(0.18, 0.09, 0.08));
    const mkFL = new THREE.Mesh(mkGeo, headMat);
    mkFL.position.set(-0.98, 2.94, -4.34);
    const mkFR = new THREE.Mesh(mkGeo, headMat);
    mkFR.position.set(0.98, 2.94, -4.34);
    const mkRL = new THREE.Mesh(mkGeo, tailMat);
    mkRL.position.set(-1.02, 2.94, 4.62);
    const mkRR = new THREE.Mesh(mkGeo, tailMat);
    mkRR.position.set(1.02, 2.94, 4.62);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.26, 0.58, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-1.02, 1.08, 4.67);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(1.02, 1.08, 4.67);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.16, 0.14, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-1.02, 1.46, 4.66);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(1.02, 1.46, 4.66);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-1.06, 0.84, -4.65);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(1.06, 0.84, -4.65);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.46, 0.15, 0.04)), shared.plateMat);
    plate.position.set(0, 0.82, 4.71);

    addSideMirrors(root, shared, shared.claddingMat, 1.24, 1.88, -4.25);
    wheels = addWheelAtCoords(root, shared, 0.46, 0.32, [
      [-1.06, -2.82],
      [1.06, -2.82],
      [-1.06, 1.86],
      [1.06, 1.86],
      [-1.06, 2.98],
      [1.06, 2.98],
    ]);
    root.add(
      shell,
      glass,
      stripe,
      acF,
      acR,
      destBand,
      frontBump,
      rearBump,
      grille,
      hlL,
      hlR,
      mkFL,
      mkFR,
      mkRL,
      mkRR,
      tlL,
      tlR,
      blRL,
      blRR,
      blFL,
      blFR,
      plate
    );
  } else if (kind === 'TRUCK') {
    // TRUCK: heavy 6-wheel cab-over cargo box truck (~8.8m long)
    shadowPlane.scale.set(2.85, 4.95, 1);

    // Tall flat-nose cab-over tractor (painted in bodyMat)
    const cabGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [2.05, 0.5],
          [4.28, 0.5],
          [4.34, 1.48],
          [4.12, 2.66],
          [3.76, 2.78],
          [2.05, 2.78],
        ],
        2.18,
        0.045
      )
    );
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.castShadow = true;
    cab.receiveShadow = true;

    // Aerodynamic roof wind fairing bridging cab up to cargo box
    const fairingGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [2.06, 2.78],
          [3.42, 2.78],
          [2.26, 3.3],
          [2.06, 3.3],
        ],
        2.1,
        0.025
      )
    );
    const fairing = new THREE.Mesh(fairingGeo, bodyMat);
    fairing.castShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedProfileFacingNegZ(
        [
          [4.28, 1.62],
          [4.06, 2.52],
          [2.24, 2.52],
          [2.24, 1.62],
        ],
        2.12,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Twin chrome exhaust stacks behind cab
    const stackGeo = trackGeo(shared, new THREE.CylinderGeometry(0.06, 0.06, 2.15, 10));
    const stackL = new THREE.Mesh(stackGeo, shared.chromeMat);
    stackL.position.set(-1.12, 1.98, -1.94);
    const stackR = new THREE.Mesh(stackGeo, shared.chromeMat);
    stackR.position.set(1.12, 1.98, -1.94);

    // Dark chassis frame rails + side underrun guard bars
    const chassisRail = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.72, 0.34, 8.2)), shared.darkMat);
    chassisRail.position.set(0, 0.76, 0.1);
    const guardGeo = trackGeo(shared, new THREE.BoxGeometry(0.08, 0.14, 3.3));
    const guardL = new THREE.Mesh(guardGeo, shared.plateMat);
    guardL.position.set(-1.16, 0.56, -0.42);
    const guardR = new THREE.Mesh(guardGeo, shared.plateMat);
    guardR.position.set(1.16, 0.56, -0.42);

    // Large bright commercial cargo box (gives unmistakable HTV truck silhouette on highway)
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xe5e9f0,
      roughness: 0.42,
      metalness: 0.18,
    });
    shared.materials.push(boxMat);
    const cargoBox = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.38, 2.4, 6.12)), boxMat);
    cargoBox.position.set(0, 2.12, 1.28);
    cargoBox.castShadow = true;
    cargoBox.receiveShadow = true;

    // Subtle side ribs & rear roll-door lock bars
    for (const ribZ of [-0.6, 1.28, 3.15]) {
      const rib = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.43, 2.38, 0.06)), shared.chromeMat);
      rib.position.set(0, 2.12, ribZ);
      root.add(rib);
    }
    const lockBarGeo = trackGeo(shared, new THREE.CylinderGeometry(0.028, 0.028, 2.15, 8));
    for (const lx of [-0.36, 0.36]) {
      const lb = new THREE.Mesh(lockBarGeo, shared.chromeMat);
      lb.position.set(lx, 2.1, 4.38);
      root.add(lb);
    }
    const rearBand = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.36, 0.12, 0.06)), shared.claddingMat);
    rearBand.position.set(0, 0.96, 4.36);

    // Heavy front & rear bumpers + grille
    const frontBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.34, 0.36, 0.24)), shared.claddingMat);
    frontBump.position.set(0, 0.56, -4.3);
    const rearBump = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(2.36, 0.24, 0.16)), shared.claddingMat);
    rearBump.position.set(0, 0.56, 4.34);
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.48, 0.58, 0.08)), shared.darkMat);
    grille.position.set(0, 1.12, -4.36);
    const gBar = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.4, 0.07, 0.1)), shared.chromeMat);
    gBar.position.set(0, 1.24, -4.37);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.36, 0.2, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.88, 0.88, -4.35);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.88, 0.88, -4.35);

    const mkGeo = trackGeo(shared, new THREE.BoxGeometry(0.18, 0.09, 0.08));
    const mkRL = new THREE.Mesh(mkGeo, tailMat);
    mkRL.position.set(-1.05, 3.22, 4.36);
    const mkRR = new THREE.Mesh(mkGeo, tailMat);
    mkRR.position.set(1.05, 3.22, 4.36);
    const mkFL = new THREE.Mesh(mkGeo, blinkerLMat);
    mkFL.position.set(-0.92, 3.22, -1.78);
    const mkFR = new THREE.Mesh(mkGeo, blinkerRMat);
    mkFR.position.set(0.92, 3.22, -1.78);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.32, 0.18, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.88, 0.72, 4.38);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.88, 0.72, 4.38);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.16, 0.16, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-1.08, 0.72, 4.38);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(1.08, 0.72, 4.38);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-1.08, 0.88, -4.33);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(1.08, 0.88, -4.33);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.46, 0.15, 0.04)), shared.plateMat);
    plate.position.set(0, 0.72, 4.39);

    addSideMirrors(root, shared, shared.claddingMat, 1.18, 2.02, -3.95);
    wheels = addWheelAtCoords(root, shared, 0.49, 0.34, [
      [-1.08, -3.14],
      [1.08, -3.14],
      [-1.08, 1.62],
      [1.08, 1.62],
      [-1.08, 2.82],
      [1.08, 2.82],
    ]);
    root.add(
      cab,
      fairing,
      glass,
      stackL,
      stackR,
      chassisRail,
      guardL,
      guardR,
      cargoBox,
      rearBand,
      frontBump,
      rearBump,
      grille,
      gBar,
      hlL,
      hlR,
      mkRL,
      mkRR,
      mkFL,
      mkFR,
      tlL,
      tlR,
      blRL,
      blRR,
      blFL,
      blFR,
      plate
    );
  } else {
    // SEDAN: clean sleek 3-box executive sedan silhouette
    shadowPlane.scale.set(2.15, 2.68, 1);
    const bodyGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [-2.24, 0.24],
          [2.24, 0.24],
          [2.29, 0.72],
          [2.05, 0.84],
          [1.22, 0.9],
          [0.58, 1.4],
          [-0.68, 1.41],
          [-1.38, 0.94],
          [-2.14, 0.86],
          [-2.28, 0.42],
        ],
        1.74,
        0.05
      )
    );
    const shell = new THREE.Mesh(bodyGeo, bodyMat);
    shell.castShadow = true;
    shell.receiveShadow = true;

    const glassGeo = trackGeo(
      shared,
      makeExtrudedSideProfile(
        [
          [1.14, 0.92],
          [0.54, 1.36],
          [-0.64, 1.37],
          [-1.3, 0.95],
        ],
        1.64,
        0.015
      )
    );
    const glass = new THREE.Mesh(glassGeo, shared.winMat);

    // Subtle chrome grille trim, lower bumper lip & dual exhaust
    const grille = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.1, 0.24, 0.08)), shared.darkMat);
    grille.position.set(0, 0.52, -2.31);
    const gBar = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(1.06, 0.04, 0.1)), shared.chromeMat);
    gBar.position.set(0, 0.56, -2.32);
    const rearTrim = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.95, 0.04, 0.06)), shared.chromeMat);
    rearTrim.position.set(0, 0.76, 2.31);

    const hlGeo = trackGeo(shared, new THREE.BoxGeometry(0.38, 0.13, 0.08));
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-0.64, 0.64, -2.29);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(0.64, 0.64, -2.29);

    const tlGeo = trackGeo(shared, new THREE.BoxGeometry(0.46, 0.13, 0.08));
    const tlL = new THREE.Mesh(tlGeo, tailMat);
    tlL.position.set(-0.6, 0.72, 2.3);
    const tlR = new THREE.Mesh(tlGeo, tailMat);
    tlR.position.set(0.6, 0.72, 2.3);

    const blGeo = trackGeo(shared, new THREE.BoxGeometry(0.14, 0.1, 0.1));
    const blRL = new THREE.Mesh(blGeo, blinkerLMat);
    blRL.position.set(-0.84, 0.72, 2.28);
    const blRR = new THREE.Mesh(blGeo, blinkerRMat);
    blRR.position.set(0.84, 0.72, 2.28);
    const blFL = new THREE.Mesh(blGeo, blinkerLMat);
    blFL.position.set(-0.84, 0.62, -2.27);
    const blFR = new THREE.Mesh(blGeo, blinkerRMat);
    blFR.position.set(0.84, 0.62, -2.27);

    const plate = new THREE.Mesh(trackGeo(shared, new THREE.BoxGeometry(0.42, 0.13, 0.04)), shared.plateMat);
    plate.position.set(0, 0.46, 2.31);

    addSideMirrors(root, shared, bodyMat, 0.9, 0.92, -0.74);
    wheels = addWheelSet(root, shared, 0.34, 0.23, 0.86, -1.4, 1.38);
    root.add(shell, glass, grille, gBar, rearTrim, hlL, hlR, tlL, tlR, blRL, blRR, blFL, blFR, plate);
  }

  return {
    root,
    kind,
    bodyMat,
    colorCached: initialColor,
    wheels,
    headMat,
    tailMat,
    blinkerLMat,
    blinkerRMat,
  };
}

export function createTrafficCarPool(
  count: number,
  anisotropy: number
): TrafficCarPoolResources {
  const shadowTex = createContactShadowTexture();
  shadowTex.anisotropy = Math.min(4, anisotropy);
  const rimTex = createAlloyWheelTexture();
  rimTex.anisotropy = Math.min(4, anisotropy);

  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });

  const shared: ArchetypeShared = {
    shadowGeo,
    shadowMat,
    winMat: new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.65,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
    darkMat: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.82 }),
    claddingMat: new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.78 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.92, roughness: 0.16 }),
    plateMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.88 }),
    rimMat: new THREE.MeshStandardMaterial({
      map: rimTex,
      metalness: 0.84,
      roughness: 0.22,
    }),
    geometries: [shadowGeo],
    textures: [shadowTex, rimTex],
    materials: [],
  };
  shared.materials.push(
    shadowMat,
    shared.winMat,
    shared.darkMat,
    shared.claddingMat,
    shared.chromeMat,
    shared.plateMat,
    shared.tireMat,
    shared.rimMat
  );

  // Pre-allocate guaranteed per-kind pool so every spawned vehicle binds to an exact 3D mesh archetype
  const poolSpec: { kind: TrafficVehicleKind; count: number; color: number }[] = [
    { kind: 'SEDAN', count: Math.max(10, Math.ceil(count * 0.28)), color: 0xd8dee9 },
    { kind: 'COUPE', count: Math.max(8, Math.ceil(count * 0.2)), color: 0xc81e1e },
    { kind: 'SUV', count: Math.max(6, Math.ceil(count * 0.16)), color: 0x1f2937 },
    { kind: 'COMPACT', count: Math.max(9, Math.ceil(count * 0.22)), color: 0x3b82f6 },
    { kind: 'PICKUP', count: Math.max(5, Math.ceil(count * 0.12)), color: 0x1d4ed8 },
    { kind: 'VAN', count: Math.max(5, Math.ceil(count * 0.12)), color: 0xf1f5f9 },
    { kind: 'COACH', count: Math.max(7, Math.ceil(count * 0.18)), color: 0x0284c7 },
    { kind: 'TRUCK', count: Math.max(12, Math.ceil(count * 0.28)), color: 0x475569 },
  ];

  const entries: TrafficCarMeshEntry[] = [];
  for (const spec of poolSpec) {
    for (let i = 0; i < spec.count; i++) {
      const entry = buildTrafficCarEntry(spec.kind, spec.color, shared);
      entry.root.visible = false;
      entries.push(entry);
    }
  }

  return {
    entries,
    dispose: () => {
      shared.geometries.forEach((g) => g.dispose());
      shared.materials.forEach((m) => m.dispose());
      shared.textures.forEach((t) => t.dispose());
      shared.geometries.length = 0;
      shared.materials.length = 0;
      shared.textures.length = 0;
    },
  };
}
