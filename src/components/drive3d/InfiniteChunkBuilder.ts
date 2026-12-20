import * as THREE from 'three';
import {
  INFINITE_START_GLOBAL_IDX,
  InfiniteChunkData,
  InfiniteMapId,
  getInfiniteSampleByGlobalIdx,
} from '../../engine/drive3dInfiniteRoad';
import { RoadSurface } from '../../types/simulator';
import {
  WorldDisposableBag,
  buildFuelStationGroup,
  createWorldDisposableBag,
  disposeWorldBag,
} from './WorldPropsBuilder';

function freezeStatic(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  obj.traverse((child) => {
    child.matrixAutoUpdate = false;
  });
}

function makeHighwaySignTexture(
  line1: string,
  line2: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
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
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export interface InfiniteSharedAssets {
  mapId: InfiniteMapId;
  roadMat: THREE.MeshPhysicalMaterial;
  bayMat: THREE.MeshStandardMaterial;
  curbMat: THREE.MeshStandardMaterial;
  shoulderMat: THREE.MeshStandardMaterial;
  skirtMat: THREE.MeshStandardMaterial;
  railMat: THREE.MeshStandardMaterial;
  postMat: THREE.MeshStandardMaterial;
  medMat: THREE.MeshStandardMaterial;
  reflMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  gantryMat: THREE.MeshStandardMaterial;
  trunkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  studMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  chevMat: THREE.MeshStandardMaterial;
  chevPostMat: THREE.MeshStandardMaterial;
  curbTex: THREE.CanvasTexture;
  railGeo: THREE.BoxGeometry;
  postGeo: THREE.BoxGeometry;
  medGeo: THREE.BoxGeometry;
  reflGeo: THREE.BoxGeometry;
  lampPoleGeo: THREE.CylinderGeometry;
  lampHeadGeo: THREE.BoxGeometry;
  lampBulbGeo: THREE.BoxGeometry;
  trunkGeo: THREE.CylinderGeometry;
  canopyGeo: THREE.ConeGeometry;
  studGeo: THREE.BoxGeometry;
  rockGeo: THREE.DodecahedronGeometry;
  chevPostGeo: THREE.CylinderGeometry;
  chevSignGeo: THREE.BoxGeometry;
  pillarGeo: THREE.BoxGeometry;
  beamGeo: THREE.BoxGeometry;
  signGeo: THREE.BoxGeometry;
  dispose: () => void;
}

export interface InfiniteChunkMeshEntry {
  chunkIdx: number;
  group: THREE.Group;
  chunkGeos: THREE.BufferGeometry[];
  extraBag: WorldDisposableBag;
  dispose: () => void;
}

export function createInfiniteSharedAssets(
  mapId: InfiniteMapId,
  roadSurface: RoadSurface,
  anisotropy: number,
  roadMat: THREE.MeshPhysicalMaterial,
  curbTex: THREE.CanvasTexture
): InfiniteSharedAssets {
  const isHighway = mapId === 'HIGHWAY';

  const bayMat = new THREE.MeshStandardMaterial({
    color: roadSurface === 'SNOW' ? 0x64748b : 0x323741,
    roughness: 0.84,
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.72 });
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: roadSurface === 'SNOW' ? 0xc8d5e3 : 0x3b4a36,
    roughness: 0.92,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: roadSurface === 'SNOW' ? 0xb4c2d1 : 0x4a5047,
    roughness: 0.95,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d0,
    metalness: 0.75,
    roughness: 0.35,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.6,
    roughness: 0.45,
  });
  const medMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.85,
    metalness: 0.05,
  });
  const reflMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffd28a,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.38,
  });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x264b2c, roughness: 0.85 });
  const studMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x575c66,
    roughness: 0.94,
    flatShading: true,
  });
  const chevMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  const chevPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  const lampHeight = isHighway ? 7.8 : 6.2;
  const railGeo = new THREE.BoxGeometry(0.16, 0.34, 6.4);
  const postGeo = new THREE.BoxGeometry(0.12, 0.8, 0.12);
  const medGeo = new THREE.BoxGeometry(1.15, 0.92, 6.3);
  const reflGeo = new THREE.BoxGeometry(1.22, 0.14, 0.28);
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, lampHeight, 8);
  const lampHeadGeo = new THREE.BoxGeometry(1.2, 0.16, 0.38);
  const lampBulbGeo = new THREE.BoxGeometry(0.95, 0.1, 0.28);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const canopyGeo = new THREE.ConeGeometry(1.9, 5.8, 7);
  canopyGeo.translate(0, 4.6, 0);
  const studGeo = new THREE.BoxGeometry(0.14, 0.035, 0.22);
  const rockGeo = new THREE.DodecahedronGeometry(12, 0);
  const chevPostGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6);
  const chevSignGeo = new THREE.BoxGeometry(0.75, 0.75, 0.06);
  const pillarGeo = new THREE.BoxGeometry(0.55, 7.2, 0.55);
  const beamGeo = new THREE.BoxGeometry(31.5, 0.65, 0.65);
  const signGeo = new THREE.BoxGeometry(9.6, 2.4, 0.22);

  void anisotropy;

  const allMats = [
    bayMat,
    curbMat,
    shoulderMat,
    skirtMat,
    railMat,
    postMat,
    medMat,
    reflMat,
    lampMat,
    gantryMat,
    trunkMat,
    canopyMat,
    studMat,
    rockMat,
    chevMat,
    chevPostMat,
  ];
  const allGeos = [
    railGeo,
    postGeo,
    medGeo,
    reflGeo,
    lampPoleGeo,
    lampHeadGeo,
    lampBulbGeo,
    trunkGeo,
    canopyGeo,
    studGeo,
    rockGeo,
    chevPostGeo,
    chevSignGeo,
    pillarGeo,
    beamGeo,
    signGeo,
  ];

  return {
    mapId,
    roadMat,
    bayMat,
    curbMat,
    shoulderMat,
    skirtMat,
    railMat,
    postMat,
    medMat,
    reflMat,
    lampMat,
    gantryMat,
    trunkMat,
    canopyMat,
    studMat,
    rockMat,
    chevMat,
    chevPostMat,
    curbTex,
    railGeo,
    postGeo,
    medGeo,
    reflGeo,
    lampPoleGeo,
    lampHeadGeo,
    lampBulbGeo,
    trunkGeo,
    canopyGeo,
    studGeo,
    rockGeo,
    chevPostGeo,
    chevSignGeo,
    pillarGeo,
    beamGeo,
    signGeo,
    dispose: () => {
      allGeos.forEach((g) => g.dispose());
      allMats.forEach((m) => m.dispose());
      curbTex.dispose();
    },
  };
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export function buildInfiniteRoadChunk(
  chunk: InfiniteChunkData,
  shared: InfiniteSharedAssets,
  anisotropy: number
): InfiniteChunkMeshEntry {
  const group = new THREE.Group();
  const chunkGeos: THREE.BufferGeometry[] = [];
  const extraBag = createWorldDisposableBag();
  const isHighway = chunk.mapId === 'HIGHWAY';
  const rows = [...chunk.samples, chunk.endSample];
  const n = chunk.samples.length;

  const roadVerts: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const bayVerts: number[] = [];
  const bayIndices: number[] = [];

  const curbVerts: number[] = [];
  const curbUvs: number[] = [];
  const curbIndices: number[] = [];

  const shoulderVerts: number[] = [];
  const shoulderIndices: number[] = [];

  const skirtVerts: number[] = [];
  const skirtIndices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = rows[i];
    const vCoord = s.distFromStartM / 12.0; // world-space UV repeat -> seamless across chunk seams!
    const hw = s.halfWidth;
    const lhw = s.leftHalfWidth;
    const rhw = s.rightHalfWidth;
    const cw = s.curbWidth;
    const lsw = s.leftBarrierHalfWidth + 0.6;
    const rsw = s.rightBarrierHalfWidth + 0.6;

    roadVerts.push(
      s.x - s.nx * hw,
      s.y + 0.02,
      s.z - s.nz * hw,
      s.x + s.nx * hw,
      s.y + 0.02,
      s.z + s.nz * hw
    );
    roadUvs.push(0, vCoord, 1, vCoord);

    bayVerts.push(
      s.x - s.nx * lhw,
      s.y + 0.015,
      s.z - s.nz * lhw,
      s.x - s.nx * hw,
      s.y + 0.015,
      s.z - s.nz * hw,
      s.x + s.nx * hw,
      s.y + 0.015,
      s.z + s.nz * hw,
      s.x + s.nx * rhw,
      s.y + 0.015,
      s.z + s.nz * rhw
    );

    const curbDropL = lhw > hw + 0.4 ? -0.05 : 0.04;
    const curbDropR = rhw > hw + 0.4 ? -0.05 : 0.04;
    curbVerts.push(
      s.x - s.nx * (lhw + cw),
      s.y + curbDropL,
      s.z - s.nz * (lhw + cw),
      s.x - s.nx * lhw,
      s.y + 0.022,
      s.z - s.nz * lhw,
      s.x + s.nx * rhw,
      s.y + 0.022,
      s.z + s.nz * rhw,
      s.x + s.nx * (rhw + cw),
      s.y + curbDropR,
      s.z + s.nz * (rhw + cw)
    );
    curbUvs.push(0, vCoord * 0.65, 1, vCoord * 0.65, 0, vCoord * 0.65, 1, vCoord * 0.65);

    shoulderVerts.push(
      s.x - s.nx * lsw,
      s.y - 0.12,
      s.z - s.nz * lsw,
      s.x - s.nx * (lhw + cw),
      s.y + 0.015,
      s.z - s.nz * (lhw + cw),
      s.x + s.nx * (rhw + cw),
      s.y + 0.015,
      s.z + s.nz * (rhw + cw),
      s.x + s.nx * rsw,
      s.y - 0.12,
      s.z + s.nz * rsw
    );

    const skirtDropL = lsw + Math.max(4.5, (s.y + 3) * 1.25);
    const skirtDropR = rsw + Math.max(4.5, (s.y + 3) * 1.25);
    skirtVerts.push(
      s.x - s.nx * skirtDropL,
      -2.0,
      s.z - s.nz * skirtDropL,
      s.x - s.nx * lsw,
      s.y - 0.12,
      s.z - s.nz * lsw,
      s.x + s.nx * rsw,
      s.y - 0.12,
      s.z + s.nz * rsw,
      s.x + s.nx * skirtDropR,
      -2.0,
      s.z + s.nz * skirtDropR
    );

    if (i < n) {
      const b2 = i * 2;
      roadIndices.push(b2, b2 + 1, b2 + 2, b2 + 1, b2 + 3, b2 + 2);

      const b4 = i * 4;
      bayIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
      bayIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);

      curbIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
      curbIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);

      shoulderIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
      shoulderIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);

      skirtIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
      skirtIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();
  const roadMesh = new THREE.Mesh(roadGeo, shared.roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  chunkGeos.push(roadGeo);

  const bayGeo = new THREE.BufferGeometry();
  bayGeo.setAttribute('position', new THREE.Float32BufferAttribute(bayVerts, 3));
  bayGeo.setIndex(bayIndices);
  bayGeo.computeVertexNormals();
  const bayMesh = new THREE.Mesh(bayGeo, shared.bayMat);
  bayMesh.receiveShadow = true;
  group.add(bayMesh);
  chunkGeos.push(bayGeo);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbVerts, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIndices);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(curbGeo, shared.curbMat);
  curbMesh.receiveShadow = true;
  group.add(curbMesh);
  chunkGeos.push(curbGeo);

  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
  shoulderGeo.setIndex(shoulderIndices);
  shoulderGeo.computeVertexNormals();
  const shoulderMesh = new THREE.Mesh(shoulderGeo, shared.shoulderMat);
  shoulderMesh.receiveShadow = true;
  group.add(shoulderMesh);
  chunkGeos.push(shoulderGeo);

  // Always add embankment skirt on mountain passes or elevated highway sections
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtVerts, 3));
  skirtGeo.setIndex(skirtIndices);
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(skirtGeo, shared.skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);
  chunkGeos.push(skirtGeo);

  // Outer Armco Guardrails + Posts (1 per sample = seamless 6m segments)
  const railCount = n * 2;
  const railInst = new THREE.InstancedMesh(shared.railGeo, shared.railMat, railCount);
  const postInst = new THREE.InstancedMesh(shared.postGeo, shared.postMat, railCount);
  let rIdx = 0;
  for (let i = 0; i < n; i++) {
    const s = rows[i];
    const sNext = rows[i + 1];
    const midX = (s.x + sNext.x) * 0.5;
    const midY = (s.y + sNext.y) * 0.5;
    const midZ = (s.z + sNext.z) * 0.5;
    const yaw = Math.atan2(-(sNext.x - s.x), -(sNext.z - s.z));
    const pitch = Math.asin(Math.max(-0.32, Math.min(0.32, s.ty)));

    for (const side of [-1, 1]) {
      const bw = side > 0 ? (s.rightBarrierHalfWidth + sNext.rightBarrierHalfWidth) * 0.5 : (s.leftBarrierHalfWidth + sNext.leftBarrierHalfWidth) * 0.5;
      const bx = midX + s.nx * (bw * side);
      const bz = midZ + s.nz * (bw * side);
      _dummy.position.set(bx, midY + 0.56, bz);
      _dummy.rotation.order = 'YXZ';
      _dummy.rotation.set(pitch, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      railInst.setMatrixAt(rIdx, _dummy.matrix);

      _dummy.position.set(bx, midY + 0.36, bz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.updateMatrix();
      postInst.setMatrixAt(rIdx, _dummy.matrix);
      rIdx++;
    }
  }
  railInst.count = rIdx;
  postInst.count = rIdx;
  railInst.computeBoundingSphere();
  postInst.computeBoundingSphere();
  group.add(railInst, postInst);

  // Highway Central Concrete Jersey Divider + Amber Reflectors + Periodic Gantry Sign
  if (isHighway) {
    const medInst = new THREE.InstancedMesh(shared.medGeo, shared.medMat, n);
    const reflInst = new THREE.InstancedMesh(shared.reflGeo, shared.reflMat, Math.ceil(n / 4));
    let mIdx = 0;
    let rfIdx = 0;
    for (let i = 0; i < n; i++) {
      const s = rows[i];
      const sNext = rows[i + 1];
      const midX = (s.x + sNext.x) * 0.5;
      const midY = (s.y + sNext.y) * 0.5;
      const midZ = (s.z + sNext.z) * 0.5;
      const yaw = Math.atan2(-(sNext.x - s.x), -(sNext.z - s.z));
      const pitch = Math.asin(Math.max(-0.32, Math.min(0.32, s.ty)));
      _dummy.position.set(midX, midY + 0.46, midZ);
      _dummy.rotation.order = 'YXZ';
      _dummy.rotation.set(pitch, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      medInst.setMatrixAt(mIdx++, _dummy.matrix);

      if (i % 4 === 0 && rfIdx < reflInst.count) {
        _dummy.position.set(midX, midY + 0.9, midZ);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.updateMatrix();
        reflInst.setMatrixAt(rfIdx++, _dummy.matrix);
      }
    }
    medInst.count = mIdx;
    reflInst.count = rfIdx;
    medInst.computeBoundingSphere();
    reflInst.computeBoundingSphere();
    group.add(medInst, reflInst);

    // Overhead expressway sign gantry every 3 chunks
    if (chunk.chunkIdx >= 2 && chunk.chunkIdx % 3 === 0) {
      const gs = chunk.samples[Math.floor(n * 0.5)];
      const yaw = Math.atan2(-gs.tx, -gs.tz);
      const g = new THREE.Group();
      g.position.set(gs.x, gs.y, gs.z);
      g.rotation.y = yaw;
      const pL = new THREE.Mesh(shared.pillarGeo, shared.gantryMat);
      pL.position.set(-(gs.leftBarrierHalfWidth + 0.6), 3.6, 0);
      const pR = new THREE.Mesh(shared.pillarGeo, shared.gantryMat);
      pR.position.set(gs.rightBarrierHalfWidth + 0.6, 3.6, 0);
      const beam = new THREE.Mesh(shared.beamGeo, shared.gantryMat);
      beam.position.set(0, 7.1, 0);
      const kmMark = Math.max(1, Math.round(gs.distFromStartM / 1000));
      const tex = makeHighwaySignTexture(
        chunk.fuelStation ? 'SERVICE BAY AHEAD' : `HIGHWAY KM ${kmMark}`,
        chunk.fuelStation ? 'KEEP LEFT · EXPRESSWAY 24H' : 'LTV 120 · HTV 110 · KEEP LEFT',
        anisotropy
      );
      const sMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });
      extraBag.textures.push(tex);
      extraBag.materials.push(sMat);
      const sign = new THREE.Mesh(shared.signGeo, sMat);
      sign.position.set(-6.55, 6.2, 0.35);
      g.add(pL, pR, beam, sign);
      group.add(g);
    }
  } else {
    // Mountain Pass: Centerline studs + Rocky Cliff Boulders + Steep Curve Chevron Signs
    const studStep = 2;
    const studCount = Math.ceil(n / studStep);
    const studInst = new THREE.InstancedMesh(shared.studGeo, shared.studMat, studCount);
    let sIdx = 0;
    for (let i = 0; i < n && sIdx < studCount; i += studStep) {
      const s = chunk.samples[i];
      _dummy.position.set(s.x, s.y + 0.03, s.z);
      _dummy.rotation.set(0, Math.atan2(-s.tx, -s.tz), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      studInst.setMatrixAt(sIdx++, _dummy.matrix);
    }
    studInst.count = sIdx;
    studInst.computeBoundingSphere();
    group.add(studInst);

    // Cliff boulders framing slopes
    const rockCount = 12;
    const rockInst = new THREE.InstancedMesh(shared.rockGeo, shared.rockMat, rockCount);
    let rkPlaced = 0;
    for (let i = 0; i < n && rkPlaced < rockCount; i += 3) {
      const s = chunk.samples[i];
      if (s.inFuelBay) continue;
      const side = rkPlaced % 2 === 0 ? -1 : 1;
      const hash = Math.abs(chunk.chunkIdx * 73 + i * 19);
      const dist = (side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth) + 22 + (hash % 36);
      const sx = 1.0 + (hash % 15) / 10;
      const sy = 1.45 + ((hash * 3) % 24) / 10;
      const sz = 1.0 + ((hash * 7) % 15) / 10;
      _dummy.position.set(s.x + s.nx * side * dist, Math.max(-2, s.y - 6 + sy * 4.2), s.z + s.nz * side * dist);
      _dummy.rotation.set((hash % 3) * 0.25, hash * 0.7, (hash % 5) * 0.12);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      rockInst.setMatrixAt(rkPlaced++, _dummy.matrix);
    }
    rockInst.count = rkPlaced;
    rockInst.computeBoundingSphere();
    group.add(rockInst);

    // Hairpin & curve chevron warning boards on outer barrier edge
    const chevMats: THREE.Matrix4[] = [];
    const chevPostMats: THREE.Matrix4[] = [];
    for (let i = 0; i < n; i += 3) {
      const s = chunk.samples[i];
      if (s.inFuelBay || Math.abs(s.curvature) < 0.0046) continue;
      const outerSide = s.curvature > 0 ? -1 : 1;
      const bw = outerSide > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
      const cx = s.x + s.nx * outerSide * (bw + 0.5);
      const cz = s.z + s.nz * outerSide * (bw + 0.5);
      const yaw = Math.atan2(-s.tx, -s.tz);
      _dummy.position.set(cx, s.y + 0.75, cz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chevPostMats.push(_dummy.matrix.clone());
      _dummy.position.set(cx, s.y + 1.4, cz);
      _dummy.updateMatrix();
      chevMats.push(_dummy.matrix.clone());
    }
    if (chevMats.length > 0) {
      const cInst = new THREE.InstancedMesh(shared.chevSignGeo, shared.chevMat, chevMats.length);
      const cpInst = new THREE.InstancedMesh(shared.chevPostGeo, shared.chevPostMat, chevMats.length);
      for (let i = 0; i < chevMats.length; i++) {
        cInst.setMatrixAt(i, chevMats[i]);
        cpInst.setMatrixAt(i, chevPostMats[i]);
      }
      cInst.computeBoundingSphere();
      cpInst.computeBoundingSphere();
      group.add(cInst, cpInst);
    }

    // Steep Grade Warning Board at top of plunging mountain descents!
    if (chunk.hasSteepDescent && chunk.chunkIdx % 2 === 0) {
      const ws = chunk.samples[2];
      const tex = makeHighwaySignTexture(
        'STEEP DESCENT -18%',
        'USE LOW GEAR (L / 2) · BRAKE FADE RISK',
        anisotropy
      );
      const wMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xf59e0b,
        emissiveMap: tex,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      extraBag.textures.push(tex);
      extraBag.materials.push(wMat);
      const boardGeo = new THREE.BoxGeometry(4.4, 1.35, 0.16);
      chunkGeos.push(boardGeo);
      const sg = new THREE.Group();
      sg.position.set(ws.x - ws.nx * (ws.leftBarrierHalfWidth + 1.8), ws.y + 2.8, ws.z - ws.nz * (ws.leftBarrierHalfWidth + 1.8));
      sg.rotation.y = Math.atan2(-ws.tx, -ws.tz);
      const b = new THREE.Mesh(boardGeo, wMat);
      const p = new THREE.Mesh(shared.postGeo, shared.gantryMat);
      p.scale.set(1.5, 3.8, 1.5);
      p.position.y = -1.4;
      sg.add(b, p);
      group.add(sg);
    }
  }

  // Start Gantry Arch on Chunk 0 so the start line feels crisp & anchored
  if (chunk.chunkIdx === 0) {
    const startS = getInfiniteSampleByGlobalIdx(chunk.mapId, INFINITE_START_GLOBAL_IDX);
    const gantryHalfSpan = startS.barrierHalfWidth - 0.8;
    const gStart = new THREE.Group();
    gStart.position.set(startS.x, startS.y, startS.z);
    gStart.rotation.y = Math.atan2(-startS.tx, -startS.tz);
    const pGeo = new THREE.BoxGeometry(0.45, 6.2, 0.45);
    const cGeo = new THREE.BoxGeometry(gantryHalfSpan * 2 + 0.8, 1.1, 0.7);
    const bnGeo = new THREE.BoxGeometry(Math.min(18, gantryHalfSpan * 1.25), 0.72, 0.76);
    const bnMat = new THREE.MeshStandardMaterial({
      color: isHighway ? 0x059669 : 0x2563eb,
      emissive: isHighway ? 0x047857 : 0x1d4ed8,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    chunkGeos.push(pGeo, cGeo, bnGeo);
    extraBag.materials.push(bnMat);
    const pL = new THREE.Mesh(pGeo, shared.gantryMat);
    pL.position.set(-gantryHalfSpan, 3.1, 0);
    const pR = new THREE.Mesh(pGeo, shared.gantryMat);
    pR.position.set(gantryHalfSpan, 3.1, 0);
    const cb = new THREE.Mesh(cGeo, shared.gantryMat);
    cb.position.set(0, 5.8, 0);
    const bn = new THREE.Mesh(bnGeo, bnMat);
    bn.position.set(0, 5.8, 0);
    gStart.add(pL, pR, cb, bn);
    group.add(gStart);
  }

  // Street Lamps along chunk (skipping inside fuel bay)
  const lampHeight = isHighway ? 7.8 : 6.2;
  const lampStep = isHighway ? 8 : 10;
  for (let i = 4; i < n; i += lampStep) {
    const s = chunk.samples[i];
    if (s.inFuelBay) continue;
    const side = (Math.floor(i / lampStep) + chunk.chunkIdx) % 2 === 0 ? 1 : -1;
    const bw = side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
    const lx = s.x + s.nx * (bw + 0.9) * side;
    const lz = s.z + s.nz * (bw + 0.9) * side;
    const pole = new THREE.Group();
    pole.position.set(lx, s.y, lz);
    pole.rotation.y = Math.atan2(-s.tx, -s.tz) + (side > 0 ? 0 : Math.PI);
    const post = new THREE.Mesh(shared.lampPoleGeo, shared.postMat);
    post.position.y = lampHeight * 0.5;
    const arm = new THREE.Mesh(shared.lampHeadGeo, shared.gantryMat);
    arm.position.set(-0.6, lampHeight - 0.05, 0);
    const bulb = new THREE.Mesh(shared.lampBulbGeo, shared.lampMat);
    bulb.position.set(-0.72, lampHeight - 0.14, 0);
    pole.add(post, arm, bulb);
    group.add(pole);
  }

  // Instanced Pine Trees hugging both sides of this chunk
  const treeCount = isHighway ? 22 : 30;
  const trunkInst = new THREE.InstancedMesh(shared.trunkGeo, shared.trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(shared.canopyGeo, shared.canopyMat, treeCount);
  let tPlaced = 0;
  for (let i = 0; i < n && tPlaced < treeCount; i += 1) {
    const s = chunk.samples[i];
    if (s.inFuelBay) continue;
    if ((i + chunk.chunkIdx) % (isHighway ? 2 : 1) !== 0) continue;
    const side = (tPlaced + chunk.chunkIdx) % 2 === 0 ? 1 : -1;
    const bw = side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
    const hash = Math.abs(chunk.chunkIdx * 97 + i * 31);
    const lateral = (bw + 8.5 + (hash % 36)) * side;
    const scale = 0.8 + ((hash * 13) % 45) / 100;
    _dummy.position.set(s.x + s.nx * lateral, Math.max(-0.4, s.y - 0.4), s.z + s.nz * lateral);
    _dummy.rotation.set(0, (hash * 1.1) % (Math.PI * 2), 0);
    _dummy.scale.set(scale, scale * (0.9 + (hash % 30) / 100), scale);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(tPlaced, _dummy.matrix);
    canopyInst.setMatrixAt(tPlaced, _dummy.matrix);
    _color.setHSL(0.32 + (hash % 6) * 0.012, 0.42, 0.22 + (hash % 10) * 0.014);
    canopyInst.setColorAt(tPlaced, _color);
    tPlaced++;
  }
  trunkInst.count = tPlaced;
  canopyInst.count = tPlaced;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);

  // Periodic multi-part roadside Fuel Station on chunk midpoint!
  if (chunk.fuelStation) {
    const localIdx = chunk.fuelStation.sampleIdx - chunk.chunkIdx * n;
    const fuelS = chunk.samples[Math.max(0, Math.min(n - 1, localIdx))];
    const fuelGroup = buildFuelStationGroup(fuelS, chunk.fuelStation, anisotropy, extraBag);
    group.add(fuelGroup);
  }

  freezeStatic(group);

  return {
    chunkIdx: chunk.chunkIdx,
    group,
    chunkGeos,
    extraBag,
    dispose: () => {
      chunkGeos.forEach((g) => g.dispose());
      disposeWorldBag(extraBag);
    },
  };
}
