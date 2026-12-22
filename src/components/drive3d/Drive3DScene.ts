import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { getTrackData } from '../../engine/drive3dTrack';
import {
  INFINITE_CHUNK_SAMPLES,
  getInfiniteChunk,
  getInfiniteRoadVersion,
  isInfiniteMap,
} from '../../engine/drive3dInfiniteRoad';
import {
  InfiniteChunkMeshEntry,
  InfiniteSharedAssets,
  buildInfiniteRoadChunk,
  createInfiniteSharedAssets,
} from './InfiniteChunkBuilder';
import { getChassisProfile } from '../../engine/drive3dPhysics';
import {
  Drive3DCameraMode,
  Drive3DCameraSettings,
  Drive3DMapId,
  Drive3DState,
  Drive3DTimeOfDay,
  TrafficVehicleState,
  VehicleChassisProfile,
} from '../../types/drive3d';
import {
  EngineVariant,
  RoadSurface,
  SimulatorState,
  SpeedUnit,
  TruckCargoLoad,
} from '../../types/simulator';
import { getEngineSpec } from '../../engine/engineCatalog';
import { isSemiTruckVariant } from '../../engine/garageMods';
import { TRAFFIC_VEHICLE_COUNT } from '../../engine/drive3dTraffic';
import {
  EngineBayHandle,
  buildEngineBayAssembly,
  updateEngineBayPhysics,
} from './EngineBayBuilder';
import {
  WorldDisposableBag,
  buildDragStripProps,
  buildFuelStationGroup,
  createWorldDisposableBag,
  disposeWorldBag,
} from './WorldPropsBuilder';
import {
  TrafficCarMeshEntry,
  TrafficCarPoolResources,
  createTrafficCarPool,
} from './TrafficCarBuilder';

const VelocityMotionShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uBlurStrength: { value: 0.0 },
    uYawBlur: { value: 0.0 },
    uChroma: { value: 0.0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.45) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uBlurStrength;
    uniform float uYawBlur;
    uniform float uChroma;
    uniform vec2 uCenter;
    varying vec2 vUv;

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uBlurStrength <= 0.0002 && abs(uYawBlur) <= 0.0002 && uChroma <= 0.00005) {
        gl_FragColor = base;
        return;
      }

      vec2 offset = vUv - uCenter;
      float dist = length(offset);
      float radialMask = smoothstep(0.06, 0.72, dist);
      vec2 stepUv = offset * uBlurStrength * radialMask + vec2(uYawBlur, 0.0) * (0.42 + radialMask * 0.58);

      vec3 accum = base.rgb;
      float wSum = 1.0;

      // 10-tap directional radial & yaw velocity sample
      for (int i = 1; i <= 9; i++) {
        float fi = float(i) / 9.0;
        float w = 1.0 - fi * 0.42;
        vec2 sampleUv = clamp(vUv - stepUv * fi, 0.001, 0.999);
        accum += texture2D(tDiffuse, sampleUv).rgb * w;
        wSum += w;
      }

      vec3 col = accum / wSum;

      if (uChroma > 0.00005) {
        vec2 chromaShift = offset * uChroma * radialMask + vec2(uYawBlur * 0.22, 0.0);
        float rEdge = texture2D(tDiffuse, clamp(vUv + chromaShift, 0.001, 0.999)).r;
        float bEdge = texture2D(tDiffuse, clamp(vUv - chromaShift, 0.001, 0.999)).b;
        col.r = mix(col.r, rEdge, 0.54);
        col.b = mix(col.b, bEdge, 0.54);
      }

      gl_FragColor = vec4(col, base.a);
    }
  `,
};

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

interface SmokeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const SMOKE_POOL_SIZE = 72;

function getOptimalDpr(): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // On 1440p+ mobile OLEDs (e.g. S24 Ultra 3.0x DPR), 1.55x renders >1600px native detail while
  // cutting post-processing fragment fill rate ~40% vs 2.0x to prevent thermal throttling.
  return raw >= 2.5 ? 1.55 : Math.min(raw, 2);
}

function freezeStaticObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.updateMatrix();
    child.matrixAutoUpdate = false;
  });
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createAsphaltTexture(
  anisotropy: number,
  roadSurface: RoadSurface,
  mapId: Drive3DMapId = 'CIRCUIT'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = mapId === 'HIGHWAY' ? 1024 : 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const w = c.width;

  ctx.fillStyle = roadSurface === 'SNOW' ? '#6e7b8b' : roadSurface === 'WET' ? '#1c2129' : '#262930';
  ctx.fillRect(0, 0, w, 512);

  // Aggregate mineral speckle
  const speckles = mapId === 'HIGHWAY' ? 11000 : 6500;
  for (let i = 0; i < speckles; i++) {
    const x = (i * 73) % w;
    const y = (i * 199 + Math.floor(i / 7) * 13) % 512;
    const shade = roadSurface === 'SNOW' ? 140 + (i % 70) : 28 + (i % 42);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Snow patches if SNOW mode
  if (roadSurface === 'SNOW') {
    ctx.fillStyle = 'rgba(235, 244, 255, 0.34)';
    ctx.fillRect(0, 0, w * 0.16, 512);
    ctx.fillRect(w * 0.84, 0, w * 0.16, 512);
    ctx.fillStyle = 'rgba(226, 238, 250, 0.2)';
    ctx.fillRect(w * 0.42, 0, w * 0.16, 512);
  }

  if (mapId === 'HIGHWAY') {
    // 6-Lane Divided Highway: 3 oncoming lanes | median divider | 3 forward lanes
    // Base halfWidth = 11.95m, medianHalfWidth = 1.15m => median spans ±9.62% from center
    const medL = w * 0.452;
    const medR = w * 0.548;

    // Outer white edge lines
    ctx.fillStyle = 'rgba(238, 242, 246, 0.9)';
    ctx.fillRect(14, 0, 10, 512);
    ctx.fillRect(w - 24, 0, 10, 512);

    // Concrete median apron strip
    ctx.fillStyle = roadSurface === 'SNOW' ? '#94a3b8' : '#4b5563';
    ctx.fillRect(medL, 0, medR - medL, 512);

    // Twin yellow median edge lines
    ctx.fillStyle = roadSurface === 'SNOW' ? 'rgba(250, 204, 21, 0.65)' : 'rgba(250, 204, 21, 0.95)';
    ctx.fillRect(medL - 10, 0, 8, 512);
    ctx.fillRect(medR + 2, 0, 8, 512);

    // 2 dashed white lane dividers on LEFT side (3 forward LHT lanes)
    const leftSpan = medL - 24;
    ctx.fillStyle = roadSurface === 'SNOW' ? 'rgba(241, 245, 249, 0.6)' : 'rgba(241, 245, 249, 0.88)';
    for (let lane = 1; lane <= 2; lane++) {
      const lx = Math.round(24 + (leftSpan * lane) / 3) - 4;
      ctx.fillRect(lx, 24, 7, 175);
      ctx.fillRect(lx, 280, 7, 175);
    }

    // 2 dashed white lane dividers on RIGHT side (3 oncoming LHT lanes)
    const rightSpan = w - 24 - medR;
    for (let lane = 1; lane <= 2; lane++) {
      const rx = Math.round(medR + (rightSpan * lane) / 3) - 4;
      ctx.fillRect(rx, 24, 7, 175);
      ctx.fillRect(rx, 280, 7, 175);
    }
  } else if (mapId === 'DRAG_STRIP') {
    // Twin dark rubberized drag groove strips
    ctx.fillStyle = roadSurface === 'SNOW' ? 'rgba(90,100,115,0.28)' : 'rgba(10,12,16,0.52)';
    ctx.fillRect(92, 0, 128, 512);
    ctx.fillRect(292, 0, 128, 512);

    // Outer white lane edges
    ctx.fillStyle = 'rgba(238, 242, 246, 0.92)';
    ctx.fillRect(18, 0, 10, 512);
    ctx.fillRect(484, 0, 10, 512);

    // Crisp solid white double centerline
    ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.fillRect(247, 0, 6, 512);
    ctx.fillRect(259, 0, 6, 512);
  } else {
    // Standard 2-lane Circuit / Mountain Pass
    ctx.fillStyle = 'rgba(238, 242, 246, 0.85)';
    ctx.fillRect(20, 0, 10, 512);
    ctx.fillRect(482, 0, 10, 512);

    ctx.fillStyle = roadSurface === 'SNOW' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(250, 204, 21, 0.9)';
    ctx.fillRect(251, 32, 10, 196);
    ctx.fillRect(251, 288, 10, 196);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCurbTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}



function createSkyTexture(timeOfDay: Drive3DTimeOfDay): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (timeOfDay === 'DAY') {
    grad.addColorStop(0, '#1d4ed8');
    grad.addColorStop(0.45, '#5da3e8');
    grad.addColorStop(0.76, '#b7daf5');
    grad.addColorStop(1, '#dcebf7');
  } else if (timeOfDay === 'DUSK') {
    grad.addColorStop(0, '#131836');
    grad.addColorStop(0.42, '#432f62');
    grad.addColorStop(0.72, '#c25949');
    grad.addColorStop(0.88, '#f59e42');
    grad.addColorStop(1, '#31233a');
  } else {
    grad.addColorStop(0, '#02040a');
    grad.addColorStop(0.55, '#070f20');
    grad.addColorStop(0.88, '#101d36');
    grad.addColorStop(1, '#09111f');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (timeOfDay === 'NIGHT') {
    for (let i = 0; i < 240; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 53) % 145;
      ctx.fillStyle = `rgba(255,255,255,${0.35 + ((i % 5) * 0.14)})`;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
  } else if (timeOfDay === 'DAY') {
    // Soft horizon cloud wisps
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 12; i++) {
      const cx = ((i * 89) % 440) + 30;
      const cy = 110 + ((i * 19) % 40);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 42 + (i % 3) * 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Drive3DScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private anisotropy: number;
  private disposed = false;

  // Dynamic environment, sky dome & lighting
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private fog: THREE.FogExp2;
  private roadMat!: THREE.MeshPhysicalMaterial;
  private groundMat!: THREE.MeshStandardMaterial;
  private roadSurfaceCached: RoadSurface = 'DRY';
  private timeOfDayCached: Drive3DTimeOfDay = 'DAY';
  private mapIdCached: Drive3DMapId = 'CIRCUIT';
  private worldGroup: THREE.Group;
  private worldBag: WorldDisposableBag = createWorldDisposableBag();
  private lampBulbs: THREE.MeshStandardMaterial[] = [];
  private groundMesh: THREE.Mesh | null = null;
  private infiniteShared: InfiniteSharedAssets | null = null;
  private infiniteChunkEntries: Map<number, InfiniteChunkMeshEntry> = new Map();
  private infiniteRoadVersionCached = -1;
  private infiniteCenterChunkCached = -999999;

  // Traffic 3D Vehicle Pool (5 distinct multi-part archetypes: Sedan, Coupe, SUV, Pickup, Van)
  private trafficGroup: THREE.Group;
  private trafficPool: TrafficCarPoolResources | null = null;
  private trafficEntries: TrafficCarMeshEntry[] = [];

  // Vehicle & Openable Hood / Engine Bay / Wipers hierarchy
  private carRoot: THREE.Group;
  private chassisGroup: THREE.Group;
  private exteriorShellGroup: THREE.Group;
  private hoodViewGroup: THREE.Group;
  private hoodPivot?: THREE.Group;
  private hoodStrutL?: THREE.Mesh;
  private hoodStrutR?: THREE.Mesh;
  private hoodOpenFrac = 0;
  private smoothedRoadPitchRad = 0;
  private engineBayHandle: EngineBayHandle | null = null;
  private wiperLeftPivot?: THREE.Group;
  private wiperRightPivot?: THREE.Group;

  // Vehicle archetype & cargo cache
  private variantCached: EngineVariant = '1ZZ-FE';
  private cargoCached: TruckCargoLoad = 'BOBTAIL';
  private isBikeCached = false;
  private isSemiCached = false;
  private extraSpinWheels: THREE.Object3D[] = [];

  // 4-Corner (or 2-Wheel Bike) Assemblies
  private wheelSteerPivots: THREE.Group[] = [];
  private wheelSpinGroups: THREE.Group[] = [];
  private wheelBasePositions: THREE.Vector3[] = [];

  // Working vehicle lights
  private headlightSpotL!: THREE.SpotLight;
  private headlightSpotR!: THREE.SpotLight;
  private headlightLensMat!: THREE.MeshStandardMaterial;
  private brakeLightMat!: THREE.MeshStandardMaterial;
  private reverseLightMat!: THREE.MeshStandardMaterial;
  private turnLeftMat!: THREE.MeshStandardMaterial;
  private turnRightMat!: THREE.MeshStandardMaterial;

  // Tire Smoke / Spray Particle Pool
  private smokeInstancedMesh: THREE.InstancedMesh;
  private smokeMat: THREE.MeshBasicMaterial;
  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;

  // Smooth Chase & Engine Bay Inspection Camera state
  private profile: VehicleChassisProfile;
  private chaseCamPos = new THREE.Vector3();
  private chaseCamTarget = new THREE.Vector3();
  private chaseInitialized = false;
  private bayCamPos = new THREE.Vector3();
  private bayCamTarget = new THREE.Vector3();
  private bayCamInitialized = false;
  private bayOrbitYaw = 0.42;
  private bayOrbitPitch = 0.48;
  private bayZoomDist = 1.72;
  private wiperPhase = 0;

  // Track geometry textures for cleanup
  private disposableTextures: THREE.Texture[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];

  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onResizeBound: () => void;
  private containerResizeObserver: ResizeObserver | null = null;
  private onContextStatusChange?: (lost: boolean) => void;
  private swRenderBusy = false;
  private lastSwRenderMs = 0;
  private lastViewOffsetY = 0;
  private lastDockFrac = 0;
  private lastViewportW = 0;
  private lastViewportH = 0;

  // Post-processing HDR Bloom + Radial Speed Motion Blur (GPU path)
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private motionBlurPass: ShaderPass | null = null;
  private baseBloomStrength = 0.52;
  private baseBloomThreshold = 0.72;
  private baseBloomRadius = 0.62;
  private blurStrengthSmoothed = 0;
  private yawBlurSmoothed = 0;
  private backfireFlashLevel = 0;
  private exhaustFlameMeshes: THREE.Mesh[] = [];
  private exhaustFlameMat: THREE.MeshBasicMaterial | null = null;

  // Smart Shadow-Map Update State (zero visual loss, eliminates idle 2048px shadow pass overhead)
  private shadowDirty = true;
  private lastShadowX = NaN;
  private lastShadowY = NaN;
  private lastShadowZ = NaN;
  private lastShadowYaw = NaN;
  private shadowIdleSkip = 0;

  constructor(
    container: HTMLElement,
    initialVariant: EngineVariant,
    roadSurface: RoadSurface,
    timeOfDay: Drive3DTimeOfDay,
    onContextStatusChange?: (lost: boolean) => void,
    initialMapId: Drive3DMapId = 'CIRCUIT',
    initialCargoLoad: TruckCargoLoad = 'BOBTAIL'
  ) {
    this.container = container;
    this.profile = getChassisProfile(initialVariant);
    this.variantCached = initialVariant;
    this.cargoCached = initialCargoLoad;
    this.roadSurfaceCached = roadSurface;
    this.timeOfDayCached = timeOfDay;
    this.mapIdCached = initialMapId;
    this.onContextStatusChange = onContextStatusChange;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      // EffectComposer renders into HalfFloatType target and outputs via OutputPass;
      // keeping backbuffer antialias false avoids wasted tile MSAA memory bandwidth on mobile GPUs.
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const targetDpr = this.isSoftwareGl ? 1 : getOptimalDpr();
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xc4dff5, 0.00045);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x9bc4e8);

    // Procedural Atmospheric Sky Dome (3100m radius for sweeping long-distance horizon)
    const skyGeo = new THREE.SphereGeometry(3100, 24, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: createSkyTexture(timeOfDay),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);
    this.disposableGeometries.push(skyGeo);
    this.disposableMaterials.push(this.skyMat);

    // Studio & sky environment reflections (mandatory for car paint, chrome & glass)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposableTextures.push(envTex);
    pmrem.dispose();

    // Far render distance 3400m + crisp open-windshield FOV
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 3400);

    // 3-Point Outdoor Daylight Rig
    this.hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x3b4d36, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4de, 2.35);
    this.sunLight.position.set(120, 160, 80);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-100, 60, -120);
    this.scene.add(this.rimLight);

    // Build World + Track inside dedicated swappable group
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.buildWorldAndTrack(roadSurface, this.mapIdCached);

    // Build Vehicle & Open Hood Hierarchy
    this.carRoot = new THREE.Group();
    this.chassisGroup = new THREE.Group();
    this.exteriorShellGroup = new THREE.Group();
    this.hoodViewGroup = new THREE.Group();
    this.chassisGroup.add(this.exteriorShellGroup, this.hoodViewGroup);
    this.carRoot.add(this.chassisGroup);
    this.scene.add(this.carRoot);

    this.rebuildVehicle(initialVariant, initialCargoLoad);

    // Build 16-Vehicle Multi-Lane Traffic Pool
    this.trafficGroup = new THREE.Group();
    this.scene.add(this.trafficGroup);
    this.buildTrafficPool();

    // Tire Smoke / Spray Instanced Particle Pool
    const smokeGeo = new THREE.SphereGeometry(0.42, 8, 6);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokeInstancedMesh = new THREE.InstancedMesh(
      smokeGeo,
      this.smokeMat,
      SMOKE_POOL_SIZE
    );
    this.smokeInstancedMesh.frustumCulled = false;
    this.scene.add(this.smokeInstancedMesh);
    this.disposableGeometries.push(smokeGeo);
    this.disposableMaterials.push(this.smokeMat);

    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      this.smokePool.push({
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0.001,
      });
      _mat4.makeScale(0.001, 0.001, 0.001);
      _mat4.setPosition(0, -50, 0);
      this.smokeInstancedMesh.setMatrixAt(i, _mat4);
    }
    this.smokeInstancedMesh.instanceMatrix.needsUpdate = true;

    this.applyAtmosphere(timeOfDay, roadSurface);

    if (!this.isSoftwareGl) {
      const renderTarget = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
      this.composer = new EffectComposer(this.renderer, renderTarget);
      this.composer.setPixelRatio(targetDpr);
      this.composer.setSize(w, h);

      const renderPass = new RenderPass(this.scene, this.camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(160, Math.floor(w * 0.5)), Math.max(120, Math.floor(h * 0.5))),
        this.baseBloomStrength,
        this.baseBloomRadius,
        this.baseBloomThreshold
      );
      this.motionBlurPass = new ShaderPass(VelocityMotionShader);
      const outputPass = new OutputPass();

      this.composer.addPass(renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.motionBlurPass);
      this.composer.addPass(outputPass);

      this.applyAtmosphere(timeOfDay, roadSurface);
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
    if (typeof ResizeObserver !== 'undefined') {
      this.containerResizeObserver = new ResizeObserver(() => this.handleResize());
      this.containerResizeObserver.observe(this.container);
    }

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.onContextStatusChange?.(true);
    };
    this.onContextRestoredBound = () => {
      this.onContextStatusChange?.(false);
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound
    );
  }

  public getIsSoftwareGl(): boolean {
    return this.isSoftwareGl;
  }

  public getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  public handleResize() {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.lastViewportW = w;
    this.lastViewportH = h;
    if (this.lastViewOffsetY > 0) {
      const shiftPx = Math.round(h * this.lastDockFrac * 0.5);
      this.camera.setViewOffset(w, h, 0, shiftPx, w, h);
      this.lastViewOffsetY = shiftPx;
    } else {
      this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(160, Math.floor(w * 0.5)),
        Math.max(120, Math.floor(h * 0.5))
      );
    }
  }

  private applyCameraViewOffset(dockFrac: number, active: boolean) {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    const clampedFrac = active ? Math.max(0, Math.min(0.46, dockFrac)) : 0;
    const shiftPx = active ? Math.round(h * clampedFrac * 0.5) : 0;
    this.lastDockFrac = clampedFrac;
    if (
      shiftPx !== this.lastViewOffsetY ||
      w !== this.lastViewportW ||
      h !== this.lastViewportH
    ) {
      this.lastViewportW = w;
      this.lastViewportH = h;
      this.lastViewOffsetY = shiftPx;
      if (shiftPx > 0) {
        this.camera.setViewOffset(w, h, 0, shiftPx, w, h);
      } else {
        this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
      }
    }
  }

  public adjustEngineBayOrbit(dYawRad: number, dPitchRad: number, dZoom = 0) {
    this.bayOrbitYaw = Math.max(-1.65, Math.min(1.65, this.bayOrbitYaw + dYawRad));
    this.bayOrbitPitch = Math.max(0.18, Math.min(1.22, this.bayOrbitPitch + dPitchRad));
    if (dZoom !== 0) {
      this.bayZoomDist = Math.max(1.05, Math.min(2.85, this.bayZoomDist + dZoom));
    }
  }

  public resetEngineBayOrbit() {
    this.bayOrbitYaw = 0.42;
    this.bayOrbitPitch = 0.48;
    this.bayZoomDist = 1.72;
  }

  public rebuildWorld(mapId: Drive3DMapId, roadSurface: RoadSurface) {
    if (this.disposed) return;
    if (this.mapIdCached === mapId && this.roadSurfaceCached === roadSurface) return;
    this.mapIdCached = mapId;
    this.roadSurfaceCached = roadSurface;

    // Cleanly remove & dispose previous world meshes without touching WebGL context or vehicle
    this.clearInfiniteChunks();
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    disposeWorldBag(this.worldBag);
    this.lampBulbs = [];
    this.groundMesh = null;

    this.buildWorldAndTrack(roadSurface, mapId);
    this.applyAtmosphere(this.timeOfDayCached, roadSurface);
    this.chaseInitialized = false;
    this.shadowDirty = true;
  }

  private clearInfiniteChunks() {
    this.infiniteChunkEntries.forEach((entry) => {
      this.worldGroup.remove(entry.group);
      entry.dispose();
    });
    this.infiniteChunkEntries.clear();
    if (this.infiniteShared) {
      this.infiniteShared.dispose();
      this.infiniteShared = null;
    }
    this.infiniteCenterChunkCached = -999999;
  }

  private syncInfiniteChunks(centerChunk: number) {
    if (!isInfiniteMap(this.mapIdCached) || !this.infiniteShared) return;
    const minKeep = centerChunk - 3;
    const maxKeep = centerChunk + 7;
    const minLoad = centerChunk - 2;
    const maxLoad = centerChunk + 6;

    // Remove & dispose chunks outside keep window
    this.infiniteChunkEntries.forEach((entry, cIdx) => {
      if (cIdx < minKeep || cIdx > maxKeep) {
        this.worldGroup.remove(entry.group);
        entry.dispose();
        this.infiniteChunkEntries.delete(cIdx);
      }
    });

    // Build any newly entered chunks
    const dayOrNightIntensity =
      this.timeOfDayCached === 'NIGHT' ? 52 : this.timeOfDayCached === 'DUSK' ? 34 : 10;
    for (let c = minLoad; c <= maxLoad; c++) {
      if (this.infiniteChunkEntries.has(c)) continue;
      const data = getInfiniteChunk(this.mapIdCached, c);
      const entry = buildInfiniteRoadChunk(data, this.infiniteShared, this.anisotropy);
      entry.extraBag.canopyLights.forEach((l) => (l.intensity = dayOrNightIntensity));
      this.worldGroup.add(entry.group);
      this.infiniteChunkEntries.set(c, entry);
    }
    this.infiniteCenterChunkCached = centerChunk;
  }

  public updateAtmosphere(timeOfDay: Drive3DTimeOfDay, roadSurface: RoadSurface) {
    if (this.timeOfDayCached !== timeOfDay || this.roadSurfaceCached !== roadSurface) {
      this.timeOfDayCached = timeOfDay;
      this.roadSurfaceCached = roadSurface;
      this.applyAtmosphere(timeOfDay, roadSurface);
    }
  }

  private applyAtmosphere(timeOfDay: Drive3DTimeOfDay, roadSurface: RoadSurface) {
    // Update Sky Dome texture cleanly
    if (this.skyMat) {
      if (this.skyMat.map) this.skyMat.map.dispose();
      this.skyMat.map = createSkyTexture(timeOfDay);
      this.skyMat.needsUpdate = true;
    }

    // Update asphalt PBR & texture for Dry/Wet/Snow preserving active map lane markings
    const track = getTrackData(this.mapIdCached);
    const repeatLen = isInfiniteMap(this.mapIdCached)
      ? 1
      : Math.max(120, Math.round(track.totalLengthM / 12));
    const newRoadTex = createAsphaltTexture(this.anisotropy, roadSurface, this.mapIdCached);
    newRoadTex.repeat.set(1, repeatLen);
    if (this.roadMat.map) {
      this.roadMat.map.dispose();
    }
    this.roadMat.map = newRoadTex;
    this.roadMat.roughness = roadSurface === 'WET' ? 0.14 : roadSurface === 'SNOW' ? 0.85 : 0.74;
    this.roadMat.clearcoat = roadSurface === 'WET' ? 0.88 : 0.0;
    this.roadMat.clearcoatRoughness = roadSurface === 'WET' ? 0.1 : 0.6;
    this.roadMat.needsUpdate = true;

    // Ground terrain color (rich meadow green vs winter snow)
    this.groundMat.color.setHex(roadSurface === 'SNOW' ? 0xd5e0ec : 0x355930);
    this.smokeMat.color.setHex(
      roadSurface === 'SNOW' ? 0xf1f5f9 : roadSurface === 'WET' ? 0xcbd5e1 : 0xe2e8f0
    );

    if (timeOfDay === 'DAY') {
      const sky = roadSurface === 'SNOW' ? 0xd0e2f2 : 0xc5e1f7;
      (this.scene.background as THREE.Color).setHex(sky);
      this.fog.color.setHex(sky);
      this.fog.density = 0.00042;
      this.hemiLight.color.setHex(0xd4ebff);
      this.hemiLight.groundColor.setHex(roadSurface === 'SNOW' ? 0x9fb2c4 : 0x3b4e34);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.setHex(0xfff5e0);
      this.sunLight.intensity = 2.4;
      this.sunLight.position.set(120, 160, 80);
      this.rimLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 1.08;
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 0.25));
      this.worldBag.canopyLights.forEach((l) => (l.intensity = 10));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.canopyLights.forEach((l) => (l.intensity = 10)));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.lampBulbs.forEach((m) => (m.emissiveIntensity = 0.25)));
      this.baseBloomStrength = 0.52;
      this.baseBloomThreshold = 0.72;
      this.baseBloomRadius = 0.62;
    } else if (timeOfDay === 'DUSK') {
      const duskSky = 0x523750;
      (this.scene.background as THREE.Color).setHex(duskSky);
      this.fog.color.setHex(duskSky);
      this.fog.density = 0.00072;
      this.hemiLight.color.setHex(0xb48cc9);
      this.hemiLight.groundColor.setHex(0x232630);
      this.hemiLight.intensity = 0.62;
      this.sunLight.color.setHex(0xff9248);
      this.sunLight.intensity = 1.85;
      this.sunLight.position.set(-160, 42, -90);
      this.rimLight.intensity = 0.42;
      this.renderer.toneMappingExposure = 1.18;
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 3.8));
      this.worldBag.canopyLights.forEach((l) => (l.intensity = 34));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.canopyLights.forEach((l) => (l.intensity = 34)));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.lampBulbs.forEach((m) => (m.emissiveIntensity = 3.8)));
      this.baseBloomStrength = 0.78;
      this.baseBloomThreshold = 0.58;
      this.baseBloomRadius = 0.74;
    } else {
      const nightSky = 0x070d1a;
      (this.scene.background as THREE.Color).setHex(nightSky);
      this.fog.color.setHex(nightSky);
      this.fog.density = 0.00125;
      this.hemiLight.color.setHex(0x243b61);
      this.hemiLight.groundColor.setHex(0x0c1018);
      this.hemiLight.intensity = 0.42;
      this.sunLight.color.setHex(0x7ba2db);
      this.sunLight.intensity = 0.55;
      this.sunLight.position.set(60, 120, -80);
      this.rimLight.intensity = 0.28;
      this.renderer.toneMappingExposure = 1.32;
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 6.0));
      this.worldBag.canopyLights.forEach((l) => (l.intensity = 52));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.canopyLights.forEach((l) => (l.intensity = 52)));
      this.infiniteChunkEntries.forEach((e) => e.extraBag.lampBulbs.forEach((m) => (m.emissiveIntensity = 6.0)));
      this.baseBloomStrength = 1.05;
      this.baseBloomThreshold = 0.46;
      this.baseBloomRadius = 0.86;
    }
    this.shadowDirty = true;
    if (this.bloomPass) {
      this.bloomPass.threshold = this.baseBloomThreshold;
      this.bloomPass.strength = this.baseBloomStrength;
      this.bloomPass.radius = this.baseBloomRadius;
    }
  }

  private buildWorldAndTrack(roadSurface: RoadSurface, mapId: Drive3DMapId = 'CIRCUIT') {
    const bag = this.worldBag;

    // ── Infinite Chunk-Streamed World Mode (HIGHWAY & MOUNTAIN ONLY!) ──
    if (isInfiniteMap(mapId)) {
      const groundSize = 4200;
      const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize, 1, 1);
      groundGeo.rotateX(-Math.PI / 2);
      this.groundMat = new THREE.MeshStandardMaterial({
        color: roadSurface === 'SNOW' ? 0xcfdbe6 : 0x2f4b2c,
        roughness: 0.94,
        metalness: 0.0,
      });
      this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
      this.groundMesh.position.set(0, -0.4, 0);
      this.groundMesh.receiveShadow = true;
      this.worldGroup.add(this.groundMesh);
      bag.geometries.push(groundGeo);
      bag.materials.push(this.groundMat);

      const roadTex = createAsphaltTexture(this.anisotropy, roadSurface, mapId);
      roadTex.repeat.set(1, 1);
      this.roadMat = new THREE.MeshPhysicalMaterial({
        map: roadTex,
        roughness: roadSurface === 'WET' ? 0.16 : 0.78,
        metalness: 0.05,
        clearcoat: roadSurface === 'WET' ? 0.85 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      bag.materials.push(this.roadMat);

      const curbTex = createCurbTexture(this.anisotropy);
      this.infiniteShared = createInfiniteSharedAssets(
        mapId,
        roadSurface,
        this.anisotropy,
        this.roadMat,
        curbTex
      );
      this.lampBulbs.push(this.infiniteShared.lampMat, this.infiniteShared.reflMat);
      this.infiniteRoadVersionCached = getInfiniteRoadVersion(mapId);
      this.syncInfiniteChunks(0);
      return;
    }

    const track = getTrackData(mapId);
    const { samples, meta, bounds, startIdx } = track;
    const n = samples.length;
    const centerX = (bounds.minX + bounds.maxX) * 0.5;
    const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;
    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    const worldRadius = Math.max(spanX, spanZ) * 0.65 + 750;

    // Update skyDome position & size so far horizon always wraps the entire map
    if (this.skyDome) {
      this.skyDome.position.set(centerX, 0, centerZ);
    }

    // 1. Wide surrounding terrain plane (grass / snow countryside extending to horizon fog)
    const groundSize = Math.max(3000, worldRadius * 2.5);
    const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMat = new THREE.MeshStandardMaterial({
      color: roadSurface === 'SNOW' ? 0xcfdbe6 : 0x2f4b2c,
      roughness: 0.94,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    groundMesh.position.set(centerX, -0.35, centerZ);
    groundMesh.receiveShadow = true;
    freezeStaticObject(groundMesh);
    this.worldGroup.add(groundMesh);
    bag.geometries.push(groundGeo);
    bag.materials.push(this.groundMat);

    // 2. Continuous Asphalt Ribbon Geometry (closed loop with fuel-bay apron widening + embankment skirts)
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
      const s = samples[i % n];
      const vCoord = i / n;
      const hw = s.halfWidth;
      const lhw = s.leftHalfWidth;
      const rhw = s.rightHalfWidth;
      const cw = s.curbWidth;
      const lsw = s.leftBarrierHalfWidth + 0.6;
      const rsw = s.rightBarrierHalfWidth + 0.6;

      // Main fixed-width road ribbon (keeps lane markings crisp & parallel!)
      roadVerts.push(
        s.x - s.nx * hw,
        s.y + 0.02,
        s.z - s.nz * hw,
        s.x + s.nx * hw,
        s.y + 0.02,
        s.z + s.nz * hw
      );
      roadUvs.push(0, vCoord, 1, vCoord);

      // Widened fuel-bay pull-off asphalt strip flanking the main carriageway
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

      // Left & Right Curbs (skipping raised curb inside fuel station bay entry so car rolls smoothly in)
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
      curbUvs.push(0, vCoord * 240, 1, vCoord * 240, 0, vCoord * 240, 1, vCoord * 240);

      // Runoff grass/gravel apron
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

      // Embankment slope skirt anchoring elevated roads (Mountain Pass slopes!) down to ground
      const skirtDropL = lsw + Math.max(2.5, (s.y + 2) * 1.15);
      const skirtDropR = rsw + Math.max(2.5, (s.y + 2) * 1.15);
      skirtVerts.push(
        s.x - s.nx * skirtDropL,
        -1.2,
        s.z - s.nz * skirtDropL,
        s.x - s.nx * lsw,
        s.y - 0.12,
        s.z - s.nz * lsw,
        s.x + s.nx * rsw,
        s.y - 0.12,
        s.z + s.nz * rsw,
        s.x + s.nx * skirtDropR,
        -1.2,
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

    const repeatLen = Math.max(120, Math.round(track.totalLengthM / 12));
    const roadTex = createAsphaltTexture(this.anisotropy, roadSurface, mapId);
    roadTex.repeat.set(1, repeatLen);
    this.roadMat = new THREE.MeshPhysicalMaterial({
      map: roadTex,
      roughness: roadSurface === 'WET' ? 0.16 : 0.78,
      metalness: 0.05,
      clearcoat: roadSurface === 'WET' ? 0.85 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    roadMesh.receiveShadow = true;
    freezeStaticObject(roadMesh);
    this.worldGroup.add(roadMesh);
    bag.geometries.push(roadGeo);
    bag.materials.push(this.roadMat);

    // Fuel Bay widening tarmac skirt
    const bayGeo = new THREE.BufferGeometry();
    bayGeo.setAttribute('position', new THREE.Float32BufferAttribute(bayVerts, 3));
    bayGeo.setIndex(bayIndices);
    bayGeo.computeVertexNormals();
    const bayMat = new THREE.MeshStandardMaterial({
      color: roadSurface === 'SNOW' ? 0x64748b : 0x323741,
      roughness: 0.84,
    });
    const bayMesh = new THREE.Mesh(bayGeo, bayMat);
    bayMesh.receiveShadow = true;
    freezeStaticObject(bayMesh);
    this.worldGroup.add(bayMesh);
    bag.geometries.push(bayGeo);
    bag.materials.push(bayMat);

    // Curbs
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbVerts, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
    curbGeo.setIndex(curbIndices);
    curbGeo.computeVertexNormals();
    const curbTex = createCurbTexture(this.anisotropy);
    const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.72 });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    freezeStaticObject(curbMesh);
    this.worldGroup.add(curbMesh);
    bag.geometries.push(curbGeo);
    bag.materials.push(curbMat);
    bag.textures.push(curbTex);

    // Apron shoulders
    const shoulderGeo = new THREE.BufferGeometry();
    shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
    shoulderGeo.setIndex(shoulderIndices);
    shoulderGeo.computeVertexNormals();
    const shoulderMat = new THREE.MeshStandardMaterial({
      color: roadSurface === 'SNOW' ? 0xc8d5e3 : 0x3b4a36,
      roughness: 0.92,
    });
    const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
    shoulderMesh.receiveShadow = true;
    freezeStaticObject(shoulderMesh);
    this.worldGroup.add(shoulderMesh);
    bag.geometries.push(shoulderGeo);
    bag.materials.push(shoulderMat);

    // Embankment slope skirts for elevated mountain pass & hills
    if (bounds.maxY > 2.5) {
      const skirtGeo = new THREE.BufferGeometry();
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtVerts, 3));
      skirtGeo.setIndex(skirtIndices);
      skirtGeo.computeVertexNormals();
      const skirtMat = new THREE.MeshStandardMaterial({
        color: roadSurface === 'SNOW' ? 0xb4c2d1 : 0x454a42,
        roughness: 0.95,
      });
      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
      skirtMesh.receiveShadow = true;
      freezeStaticObject(skirtMesh);
      this.worldGroup.add(skirtMesh);
      bag.geometries.push(skirtGeo);
      bag.materials.push(skirtMat);
    }

    // 3. Outer Armco Steel Guardrails (curve cleanly behind fuel station apron!)
    const railStep = 3;
    const railCount = Math.floor(n / railStep) * 2;
    const railGeo = new THREE.BoxGeometry(0.16, 0.34, 4.6);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xbac4d0,
      metalness: 0.75,
      roughness: 0.35,
    });
    const railInst = new THREE.InstancedMesh(railGeo, railMat, railCount);
    const postGeo = new THREE.BoxGeometry(0.12, 0.8, 0.12);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.6,
      roughness: 0.45,
    });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, railCount);

    let rIdx = 0;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i += railStep) {
      const s = samples[i];
      const headingYaw = Math.atan2(-s.tx, -s.tz);
      for (const side of [-1, 1]) {
        if (rIdx >= railCount) break;
        const bw = side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
        const bx = s.x + s.nx * (bw * side);
        const bz = s.z + s.nz * (bw * side);
        dummy.position.set(bx, s.y + 0.56, bz);
        dummy.rotation.set(0, headingYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(rIdx, dummy.matrix);

        dummy.position.set(bx, s.y + 0.36, bz);
        dummy.updateMatrix();
        postInst.setMatrixAt(rIdx, dummy.matrix);
        rIdx++;
      }
    }
    railInst.count = rIdx;
    postInst.count = rIdx;
    railInst.computeBoundingSphere();
    postInst.computeBoundingSphere();
    freezeStaticObject(railInst);
    freezeStaticObject(postInst);
    this.worldGroup.add(railInst, postInst);
    bag.geometries.push(railGeo, postGeo);
    bag.materials.push(railMat, postMat);

    // 3b. 3D Concrete Jersey Central Divider Barrier on 6-Lane Divided Highway!
    if (meta.hasMedianDivider && meta.medianHalfWidth > 0) {
      const medStep = 2;
      const medCount = Math.ceil(n / medStep);
      const medGeo = new THREE.BoxGeometry(1.15, 0.92, 4.5);
      const medMat = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        roughness: 0.85,
        metalness: 0.05,
      });
      const medInst = new THREE.InstancedMesh(medGeo, medMat, medCount);

      const reflGeo = new THREE.BoxGeometry(1.22, 0.14, 0.28);
      const reflMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const reflCount = Math.ceil(n / 8);
      const reflInst = new THREE.InstancedMesh(reflGeo, reflMat, reflCount);

      let mIdx = 0;
      let rfIdx = 0;
      for (let i = 0; i < n; i += medStep) {
        const s = samples[i];
        const yaw = Math.atan2(-s.tx, -s.tz);
        dummy.position.set(s.x, s.y + 0.46, s.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (mIdx < medCount) medInst.setMatrixAt(mIdx++, dummy.matrix);

        if (i % 8 === 0 && rfIdx < reflCount) {
          dummy.position.set(s.x, s.y + 0.88, s.z);
          dummy.updateMatrix();
          reflInst.setMatrixAt(rfIdx++, dummy.matrix);
        }
      }
      medInst.count = mIdx;
      reflInst.count = rfIdx;
      medInst.computeBoundingSphere();
      reflInst.computeBoundingSphere();
      freezeStaticObject(medInst);
      freezeStaticObject(reflInst);
      this.worldGroup.add(medInst, reflInst);
      bag.geometries.push(medGeo, reflGeo);
      bag.materials.push(medMat, reflMat);
      this.lampBulbs.push(reflMat);
    }

    // 4. Start / Finish Overhead Gantry Arch (sized dynamically for 2-lane vs 6-lane highway!)
    const startS = samples[startIdx];
    const startYaw = Math.atan2(-startS.tx, -startS.tz);
    const gantryHalfSpan = startS.barrierHalfWidth - 0.8;
    const gantry = new THREE.Group();
    gantry.position.set(startS.x, startS.y, startS.z);
    gantry.rotation.y = startYaw;
    const pillarGeo = new THREE.BoxGeometry(0.45, 6.2, 0.45);
    const gantryMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.38,
    });
    const pLeft = new THREE.Mesh(pillarGeo, gantryMat);
    pLeft.position.set(-gantryHalfSpan, 3.1, 0);
    const pRight = new THREE.Mesh(pillarGeo, gantryMat);
    pRight.position.set(gantryHalfSpan, 3.1, 0);
    const crossBeamGeo = new THREE.BoxGeometry(gantryHalfSpan * 2 + 0.8, 1.1, 0.7);
    const crossBeam = new THREE.Mesh(crossBeamGeo, gantryMat);
    crossBeam.position.set(0, 5.8, 0);
    const bannerGeo = new THREE.BoxGeometry(Math.min(18, gantryHalfSpan * 1.25), 0.72, 0.76);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: meta.isDragStrip ? 0xf59e0b : meta.hasMedianDivider ? 0x059669 : 0xdc2626,
      emissive: meta.isDragStrip ? 0xb45309 : meta.hasMedianDivider ? 0x047857 : 0x991b1b,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 5.8, 0);
    gantry.add(pLeft, pRight, crossBeam, banner);
    freezeStaticObject(gantry);
    this.worldGroup.add(gantry);
    bag.geometries.push(pillarGeo, crossBeamGeo, bannerGeo);
    bag.materials.push(gantryMat, bannerMat);

    // 4b. Multi-part Roadside Fuel Station on EVERY map
    const fuelS = samples[meta.fuelStation.sampleIdx];
    const fuelGroup = buildFuelStationGroup(fuelS, meta.fuelStation, this.anisotropy, bag);
    this.worldGroup.add(fuelGroup);
    bag.lampBulbs.forEach((b) => this.lampBulbs.push(b));

    // 4c. Map-specific signature scenery & landmarks (fixed maps only; Highway & Mountain use infinite chunks)
    if (mapId === 'DRAG_STRIP') {
      const dg = buildDragStripProps(samples, startIdx, this.anisotropy, bag);
      freezeStaticObject(dg);
      this.worldGroup.add(dg);
    }

    // 5. Trackside Street Lamps (skipping inside fuel station zone)
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffd28a,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.lampBulbs.push(lampMat);
    const lampHeight = meta.hasMedianDivider ? 7.8 : 6.2;
    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, lampHeight, 8);
    const lampHeadGeo = new THREE.BoxGeometry(1.2, 0.16, 0.38);
    const lampBulbGeo = new THREE.BoxGeometry(0.95, 0.1, 0.28);

    const lampStep = meta.hasMedianDivider ? 20 : 24;
    for (let i = 10; i < n; i += lampStep) {
      const s = samples[i];
      if (s.inFuelBay) continue;
      const side = Math.floor(i / lampStep) % 2 === 0 ? 1 : -1;
      const bw = side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
      const lx = s.x + s.nx * (bw + 0.9) * side;
      const lz = s.z + s.nz * (bw + 0.9) * side;
      const pole = new THREE.Group();
      pole.position.set(lx, s.y, lz);
      pole.rotation.y = Math.atan2(-s.tx, -s.tz) + (side > 0 ? 0 : Math.PI);

      const post = new THREE.Mesh(lampPoleGeo, postMat);
      post.position.y = lampHeight * 0.5;
      const arm = new THREE.Mesh(lampHeadGeo, gantryMat);
      arm.position.set(-0.6, lampHeight - 0.05, 0);
      const bulb = new THREE.Mesh(lampBulbGeo, lampMat);
      bulb.position.set(-0.72, lampHeight - 0.14, 0);
      pole.add(post, arm, bulb);
      freezeStaticObject(pole);
      this.worldGroup.add(pole);
    }
    bag.geometries.push(lampPoleGeo, lampHeadGeo, lampBulbGeo);
    bag.materials.push(lampMat);

    // 6. Instanced Pine Trees + Distant Mountain Perimeter
    const treeCount = 260;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6);
    trunkGeo.translate(0, 1.1, 0);
    const canopyGeo = new THREE.ConeGeometry(1.9, 5.8, 7);
    canopyGeo.translate(0, 4.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x264b2c, roughness: 0.85 });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

    let tPlaced = 0;
    for (let i = 0; i < n && tPlaced < treeCount; i += 2) {
      const s = samples[i];
      if (s.inFuelBay) continue;
      const side = tPlaced % 2 === 0 ? 1 : -1;
      const bw = side > 0 ? s.rightBarrierHalfWidth : s.leftBarrierHalfWidth;
      const lateral = (bw + 8.0 + ((i * 17) % 36)) * side;
      const tx = s.x + s.nx * lateral;
      const tz = s.z + s.nz * lateral;
      const scale = 0.82 + ((i * 29) % 42) / 100;
      dummy.position.set(tx, Math.max(-0.35, s.y - 0.35), tz);
      dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale * (0.9 + ((i * 7) % 30) / 100), scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(tPlaced, dummy.matrix);
      canopyInst.setMatrixAt(tPlaced, dummy.matrix);
      _color.setHSL(0.32 + ((i * 11) % 6) * 0.012, 0.42, 0.22 + ((i * 13) % 10) * 0.014);
      canopyInst.setColorAt(tPlaced, _color);
      tPlaced++;
    }
    trunkInst.count = tPlaced;
    canopyInst.count = tPlaced;
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    freezeStaticObject(trunkInst);
    freezeStaticObject(canopyInst);
    this.worldGroup.add(trunkInst, canopyInst);
    bag.geometries.push(trunkGeo, canopyGeo);
    bag.materials.push(trunkMat, canopyMat);

    // Distant Perimeter Hills/Mountains scaled cleanly around track bounds
    const hillGeo = new THREE.ConeGeometry(185, 130, 7);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x2f4354,
      roughness: 0.94,
      flatShading: true,
    });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rad = worldRadius + 240 + (i % 3) * 180;
      const hill = new THREE.Mesh(hillGeo, hillMat);
      const heightScale = 1.0 + (i % 4) * 0.35;
      hill.position.set(centerX + Math.cos(ang) * rad, 55, centerZ + Math.sin(ang) * rad);
      hill.scale.set(1.4 + (i % 3) * 0.45, heightScale, 1.3);
      hill.rotation.y = ang;
      freezeStaticObject(hill);
      this.worldGroup.add(hill);
    }
    bag.geometries.push(hillGeo);
    bag.materials.push(hillMat);

    // Reflective Centerline Cat's-Eye Studs (only on undivided roads)
    if (!meta.hasMedianDivider) {
      const studStep = 4;
      const studCount = Math.floor(n / studStep);
      const studGeo = new THREE.BoxGeometry(0.14, 0.035, 0.22);
      const studMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.45,
        roughness: 0.25,
      });
      const studInst = new THREE.InstancedMesh(studGeo, studMat, studCount);
      let sIdx = 0;
      for (let i = 0; i < n && sIdx < studCount; i += studStep) {
        const s = samples[i];
        dummy.position.set(s.x, s.y + 0.03, s.z);
        dummy.rotation.set(0, Math.atan2(-s.tx, -s.tz), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        studInst.setMatrixAt(sIdx++, dummy.matrix);
      }
      studInst.count = sIdx;
      studInst.computeBoundingSphere();
      freezeStaticObject(studInst);
      this.worldGroup.add(studInst);
      bag.geometries.push(studGeo);
      bag.materials.push(studMat);
    }
  }

  private buildTrafficPool() {
    this.trafficPool = createTrafficCarPool(TRAFFIC_VEHICLE_COUNT, this.anisotropy);
    this.trafficEntries = this.trafficPool.entries;
    for (let i = 0; i < this.trafficEntries.length; i++) {
      this.trafficGroup.add(this.trafficEntries[i].root);
    }
  }

  public rebuildVehicle(variant: EngineVariant, truckCargoLoad: TruckCargoLoad = this.cargoCached) {
    this.variantCached = variant;
    this.cargoCached = truckCargoLoad;
    this.profile = getChassisProfile(variant);
    this.shadowDirty = true;
    const p = this.profile;
    const engSpec = getEngineSpec(variant);
    const isBike = engSpec.vehicleKind === 'BIKE';
    const isSemi = isSemiTruckVariant(variant);
    this.isBikeCached = isBike;
    this.isSemiCached = isSemi;

    // Clean up previous engine bay GPU resources before clearing
    if (this.engineBayHandle) {
      this.chassisGroup.remove(this.engineBayHandle.bayGroup);
      this.engineBayHandle.geometries.forEach((g) => g.dispose());
      this.engineBayHandle.materials.forEach((m) => m.dispose());
      this.engineBayHandle.textures.forEach((t) => t.dispose());
      this.engineBayHandle = null;
    }

    // Clear previous vehicle / hood / wheels / flames
    if (this.exhaustFlameMat) {
      this.exhaustFlameMat.dispose();
      this.exhaustFlameMat = null;
    }
    this.exhaustFlameMeshes = [];
    this.extraSpinWheels = [];
    this.hoodPivot = undefined;
    this.hoodStrutL = undefined;
    this.hoodStrutR = undefined;
    this.wiperLeftPivot = undefined;
    this.wiperRightPivot = undefined;
    this.exteriorShellGroup.clear();
    this.hoodViewGroup.clear();
    this.wheelSteerPivots.forEach((w) => {
      this.carRoot.remove(w);
      this.chassisGroup.remove(w);
    });
    this.wheelSteerPivots = [];
    this.wheelSpinGroups = [];
    this.wheelBasePositions = [];

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: p.paintHex,
      metalness: 0.45,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.65,
      metalness: 0.18,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.15,
      roughness: 0.1,
      transparent: true,
      opacity: 0.56,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: variant === 'EJ257-BOXER' ? 0xd9a832 : 0xd1d5db,
      metalness: 0.85,
      roughness: 0.22,
    });

    this.headlightLensMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff5d6,
      emissiveIntensity: 0.1,
      roughness: 0.12,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    this.reverseLightMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });
    this.turnLeftMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });
    this.turnRightMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });

    const L = p.bodyLengthM;
    const W = p.bodyWidthM;
    const H = p.bodyHeightM;
    const wR = p.wheelRadiusM;
    const wW = p.wheelWidthM;
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.86 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.28 });

    if (isBike) {
      // =========================================================
      // MOTORBIKE 3D ASSEMBLY (2 Centered Leaning Wheels, Tank, Saddle, Handlebars)
      // =========================================================
      const lf = p.wheelbaseM * (1 - p.frontWeightBias);
      const lr = p.wheelbaseM * p.frontWeightBias;
      const isCruiser = variant === 'HARLEY-VTWIN';
      const isCommuter = variant === 'CD70-SINGLE';

      // Steel Cradle Spine Frame
      const frameBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.26, p.wheelbaseM * 0.72),
        darkTrimMat
      );
      frameBeam.position.set(0, 0.56, 0.02);
      frameBeam.castShadow = true;
      this.exteriorShellGroup.add(frameBeam);

      // Fuel Tank (visible in Rider view & Chase view)
      const tankLen = isCruiser ? 0.58 : isCommuter ? 0.48 : 0.52;
      const tankW = isCruiser ? 0.34 : isCommuter ? 0.22 : 0.32;
      const tankMesh = new THREE.Mesh(
        new THREE.BoxGeometry(tankW, isCommuter ? 0.18 : 0.22, tankLen),
        paintMat
      );
      tankMesh.position.set(0, isCommuter ? 0.78 : 0.82, -0.18);
      tankMesh.rotation.x = isCommuter ? 0.04 : 0.12;
      tankMesh.castShadow = true;
      this.hoodViewGroup.add(tankMesh);

      // Saddle / Tail Section
      const seatMesh = new THREE.Mesh(
        new THREE.BoxGeometry(isCruiser ? 0.34 : 0.26, 0.12, isCommuter ? 0.62 : 0.52),
        darkTrimMat
      );
      seatMesh.position.set(0, isCruiser ? 0.68 : 0.76, 0.36);
      seatMesh.castShadow = true;
      this.exteriorShellGroup.add(seatMesh);

      if (!isCommuter && !isCruiser) {
        // Sportbike Aero Front Cowling & Windscreen + Side Fairings
        const fairingNose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.44), paintMat);
        fairingNose.position.set(0, 0.82, -lf * 0.72);
        fairingNose.rotation.x = 0.25;
        fairingNose.castShadow = true;
        const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.04), glassMat);
        windscreen.position.set(0, 1.03, -lf * 0.68);
        windscreen.rotation.x = -0.68;
        const sideFairL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.58), paintMat);
        sideFairL.position.set(-0.2, 0.6, -0.26);
        const sideFairR = sideFairL.clone();
        sideFairR.position.x = 0.2;
        this.hoodViewGroup.add(fairingNose, windscreen);
        this.exteriorShellGroup.add(sideFairL, sideFairR);

        // Tail cowl
        const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.52), paintMat);
        tailCowl.position.set(0, 0.84, lr * 0.72);
        tailCowl.rotation.x = -0.18;
        this.exteriorShellGroup.add(tailCowl);
      } else {
        // Chromed Front & Rear Fenders on CD 70 & Harley
        const fenderF = new THREE.Mesh(
          new THREE.BoxGeometry(isCruiser ? 0.2 : 0.12, 0.05, 0.38),
          alloyMat
        );
        fenderF.position.set(0, wR * 1.95, -lf);
        const fenderR = new THREE.Mesh(
          new THREE.BoxGeometry(isCruiser ? 0.26 : 0.14, 0.06, 0.48),
          isCruiser ? paintMat : alloyMat
        );
        fenderR.position.set(0, wR * 1.95, lr);
        this.exteriorShellGroup.add(fenderF, fenderR);
      }

      // Steerable Front Fork Assembly + Handlebars (mounted in front wheel steer pivot!)
      const barWidth = isCruiser ? 0.84 : isCommuter ? 0.68 : 0.62;
      const handlebarGroup = new THREE.Group();
      const forkLegGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.68, 10);
      const forkL = new THREE.Mesh(forkLegGeo, alloyMat);
      forkL.position.set(-0.1, 0.32, 0.08);
      forkL.rotation.x = -0.36;
      const forkR = forkL.clone();
      forkR.position.x = 0.1;

      const barTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, barWidth, 10),
        isCommuter || isCruiser ? alloyMat : darkTrimMat
      );
      barTube.rotation.z = Math.PI / 2;
      barTube.position.set(0, 0.64, 0.18);

      const gripGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10);
      gripGeo.rotateZ(Math.PI / 2);
      const gripL = new THREE.Mesh(gripGeo, darkTrimMat);
      gripL.position.set(-barWidth * 0.44, 0.64, 0.18);
      const gripR = new THREE.Mesh(gripGeo, darkTrimMat);
      gripR.position.set(barWidth * 0.44, 0.64, 0.18);

      const dashPod = new THREE.Mesh(
        new THREE.BoxGeometry(isCommuter ? 0.12 : 0.18, 0.06, 0.09),
        darkTrimMat
      );
      dashPod.position.set(0, 0.66, 0.07);
      handlebarGroup.add(forkL, forkR, barTube, gripL, gripR, dashPod);
      this.hoodViewGroup.add(handlebarGroup);

      // Chrome / Carbon Muffler Canisters & Exhaust Flame
      const exhLen = isCruiser ? 0.92 : isCommuter ? 0.78 : 0.48;
      const muffGeo = new THREE.CylinderGeometry(0.048, 0.042, exhLen, 12);
      muffGeo.rotateX(Math.PI / 2);
      const muffR = new THREE.Mesh(muffGeo, alloyMat);
      muffR.position.set(isCommuter ? 0.14 : 0.19, 0.34, lr * 0.52);
      this.exteriorShellGroup.add(muffR);
      if (isCruiser || variant === 'HAYABUSA-1340') {
        const muffL = muffR.clone();
        muffL.position.x = -0.19;
        this.exteriorShellGroup.add(muffL);
      }

      const flameGeo = new THREE.ConeGeometry(0.045, 0.34, 10);
      flameGeo.rotateX(Math.PI / 2);
      flameGeo.translate(0, 0, 0.17);
      this.exhaustFlameMat = new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameR = new THREE.Mesh(flameGeo, this.exhaustFlameMat);
      flameR.position.set(isCommuter ? 0.14 : 0.19, 0.34, lr * 0.52 + exhLen * 0.5);
      flameR.visible = false;
      this.exteriorShellGroup.add(flameR);
      this.exhaustFlameMeshes = [flameR];

      // Centered Headlight + Tail Light + Amber Signals
      const hlLens = new THREE.Mesh(
        isCommuter || isCruiser
          ? new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14)
          : new THREE.BoxGeometry(0.28, 0.09, 0.06),
        this.headlightLensMat
      );
      if (isCommuter || isCruiser) hlLens.rotation.x = Math.PI / 2;
      hlLens.position.set(0, 0.78, -lf * 0.92);
      const tlLens = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), this.brakeLightMat);
      tlLens.position.set(0, 0.78, lr + 0.14);
      const sigGeo = new THREE.BoxGeometry(0.07, 0.05, 0.06);
      const sigL = new THREE.Mesh(sigGeo, this.turnLeftMat);
      sigL.position.set(-0.18, 0.76, lr + 0.1);
      const sigR = new THREE.Mesh(sigGeo, this.turnRightMat);
      sigR.position.set(0.18, 0.76, lr + 0.1);
      this.exteriorShellGroup.add(hlLens, tlLens, sigL, sigR);

      // Dual-Spot Single-Headlamp Rig attached to chassisGroup so beam leans with bike
      this.headlightSpotL = new THREE.SpotLight(0xfff6e0, 0, 125, Math.PI / 5.0, 0.48, 1.4);
      this.headlightSpotL.position.set(0, 0.78, -lf * 0.9);
      this.headlightSpotL.target.position.set(0, 0.1, -lf - 30);
      this.chassisGroup.add(this.headlightSpotL, this.headlightSpotL.target);
      this.headlightSpotR = new THREE.SpotLight(0xfff6e0, 0, 1, Math.PI / 8, 0.5, 1.4);
      this.headlightSpotR.position.set(0, 0.78, -lf * 0.9);
      this.headlightSpotR.target.position.set(0, 0.1, -lf - 30);
      this.chassisGroup.add(this.headlightSpotR, this.headlightSpotR.target);

      // Mount Front & Rear Bike Wheels ON chassisGroup so they lean together with bike!
      const tireGeo = new THREE.CylinderGeometry(wR, wR, wW, 24);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(wR * 0.68, wR * 0.68, wW + 0.012, 16);
      rimGeo.rotateZ(Math.PI / 2);
      const spokeGeo = new THREE.BoxGeometry(wW + 0.02, wR * 1.18, 0.04);
      const bikeCorners: [number, number, number][] = [
        [0, wR, -lf],
        [0, wR, lr],
      ];
      bikeCorners.forEach(([cx, cy, cz]) => {
        const steerPivot = new THREE.Group();
        steerPivot.position.set(cx, cy, cz);
        const spinGroup = new THREE.Group();
        const tireMesh = new THREE.Mesh(tireGeo, tireMat);
        tireMesh.castShadow = true;
        const rimMesh = new THREE.Mesh(rimGeo, alloyMat);
        spinGroup.add(tireMesh, rimMesh);
        for (let sp = 0; sp < 5; sp++) {
          const spoke = new THREE.Mesh(spokeGeo, alloyMat);
          spoke.rotation.x = (sp * Math.PI) / 5;
          spinGroup.add(spoke);
        }
        steerPivot.add(spinGroup);
        this.chassisGroup.add(steerPivot);
        this.wheelSteerPivots.push(steerPivot);
        this.wheelSpinGroups.push(spinGroup);
        this.wheelBasePositions.push(new THREE.Vector3(cx, cy, cz));
      });
    } else if (isSemi) {
      // =========================================================
      // HEAVY SEMI-TRUCK TRACTOR + SELECTABLE TRAILER & ISO CONTAINERS
      // =========================================================
      const groundClear = 0.44;
      const isLongNose = variant === 'CUMMINS-ISX';
      const cabLen = isLongNose ? 2.8 : 2.55;
      const cabZ = isLongNose ? -0.45 : -L * 0.5 + cabLen * 0.5 + 0.15;

      // Twin Steel Chassis Frame Rails + Saddle Diesel Tanks
      const frameLen = L * 0.94;
      const frameMesh = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.46, 0.24, frameLen),
        darkTrimMat
      );
      frameMesh.position.set(0, groundClear + 0.28, 0.1);
      frameMesh.castShadow = true;
      this.exteriorShellGroup.add(frameMesh);

      const tankGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.5, 14);
      tankGeo.rotateX(Math.PI / 2);
      const tankL = new THREE.Mesh(tankGeo, alloyMat);
      tankL.position.set(-W * 0.38, groundClear + 0.24, 0.3);
      const tankR = tankL.clone();
      tankR.position.x = W * 0.38;
      this.exteriorShellGroup.add(tankL, tankR);

      // Sleeper Tractor Cab (tall Euro COE or Kenworth W900L Sleeper)
      const cabH = H - groundClear - 0.35;
      const cabMesh = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, cabH, cabLen), paintMat);
      cabMesh.position.set(0, groundClear + 0.35 + cabH * 0.5, cabZ);
      cabMesh.castShadow = true;
      cabMesh.receiveShadow = true;
      this.exteriorShellGroup.add(cabMesh);

      // Front Windshield & Grille
      const winGlass = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.88, cabH * 0.36, 0.08),
        glassMat
      );
      winGlass.position.set(0, groundClear + 0.35 + cabH * 0.64, cabZ - cabLen * 0.5 - 0.01);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.94, 0.18, 0.26),
        paintMat
      );
      visor.position.set(0, groundClear + 0.35 + cabH * 0.88, cabZ - cabLen * 0.5 - 0.1);
      this.exteriorShellGroup.add(winGlass, visor);

      if (isLongNose) {
        // Kenworth W900L Long Chrome-Grille Hood
        const noseLen = 2.15;
        const noseMesh = new THREE.Mesh(
          new THREE.BoxGeometry(W * 0.66, 1.38, noseLen),
          paintMat
        );
        noseMesh.position.set(0, groundClear + 1.05, cabZ - cabLen * 0.5 - noseLen * 0.5);
        noseMesh.castShadow = true;
        this.hoodViewGroup.add(noseMesh);

        const chromeGrille = new THREE.Mesh(
          new THREE.BoxGeometry(W * 0.58, 1.15, 0.1),
          alloyMat
        );
        chromeGrille.position.set(0, groundClear + 1.02, cabZ - cabLen * 0.5 - noseLen - 0.03);
        this.exteriorShellGroup.add(chromeGrille);
      } else {
        // Euro Cab-Over Slatted Grille
        const coeGrille = new THREE.Mesh(
          new THREE.BoxGeometry(W * 0.72, cabH * 0.34, 0.08),
          darkTrimMat
        );
        coeGrille.position.set(0, groundClear + 0.88, cabZ - cabLen * 0.5 - 0.03);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.44, 0.24), darkTrimMat);
        bumper.position.set(0, groundClear + 0.22, -L * 0.5 + 0.05);
        this.exteriorShellGroup.add(coeGrille, bumper);
      }

      // Dual Vertical Chrome Exhaust Stacks behind cab
      const stackGeo = new THREE.CylinderGeometry(0.085, 0.095, cabH * 0.92, 12);
      const stackL = new THREE.Mesh(stackGeo, alloyMat);
      stackL.position.set(-W * 0.44, groundClear + cabH * 0.55, cabZ + cabLen * 0.5 + 0.16);
      const stackR = stackL.clone();
      stackR.position.x = W * 0.44;
      this.exteriorShellGroup.add(stackL, stackR);

      // Flame cones muted/subtle at stack tips (not on road)
      const flameGeo = new THREE.ConeGeometry(0.08, 0.36, 10);
      this.exhaustFlameMat = new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameL = new THREE.Mesh(flameGeo, this.exhaustFlameMat);
      flameL.position.set(-W * 0.44, groundClear + cabH * 1.05, cabZ + cabLen * 0.5 + 0.16);
      flameL.visible = false;
      this.exteriorShellGroup.add(flameL);
      this.exhaustFlameMeshes = [flameL];

      // Fifth Wheel Plate
      const fifthWheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.12, 16),
        darkTrimMat
      );
      fifthWheel.position.set(0, groundClear + 0.48, L * 0.25);
      this.exteriorShellGroup.add(fifthWheel);

      // Tractor Headlights, Tail Lights, Signals
      const frontZ = -L * 0.5;
      const rearZ = L * 0.5;
      const hlGeo = new THREE.BoxGeometry(0.36, 0.16, 0.08);
      const hlL = new THREE.Mesh(hlGeo, this.headlightLensMat);
      hlL.position.set(-W * 0.36, groundClear + 0.32, frontZ);
      const hlR = new THREE.Mesh(hlGeo, this.headlightLensMat);
      hlR.position.set(W * 0.36, groundClear + 0.32, frontZ);
      const tlGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);
      const tlL = new THREE.Mesh(tlGeo, this.brakeLightMat);
      tlL.position.set(-W * 0.34, groundClear + 0.26, rearZ);
      const tlR = new THREE.Mesh(tlGeo, this.brakeLightMat);
      tlR.position.set(W * 0.34, groundClear + 0.26, rearZ);
      const sigGeo = new THREE.BoxGeometry(0.14, 0.12, 0.09);
      const sigL = new THREE.Mesh(sigGeo, this.turnLeftMat);
      sigL.position.set(-W * 0.45, groundClear + 0.26, rearZ);
      const sigR = new THREE.Mesh(sigGeo, this.turnRightMat);
      sigR.position.set(W * 0.45, groundClear + 0.26, rearZ);
      this.exteriorShellGroup.add(hlL, hlR, tlL, tlR, sigL, sigR);

      this.headlightSpotL = new THREE.SpotLight(0xfff6e0, 0, 140, Math.PI / 5.2, 0.48, 1.4);
      this.headlightSpotL.position.set(-W * 0.36, groundClear + 0.32, frontZ);
      this.headlightSpotL.target.position.set(-W * 0.28, 0.1, frontZ - 36);
      this.chassisGroup.add(this.headlightSpotL, this.headlightSpotL.target);
      this.headlightSpotR = new THREE.SpotLight(0xfff6e0, 0, 140, Math.PI / 5.2, 0.48, 1.4);
      this.headlightSpotR.position.set(W * 0.36, groundClear + 0.32, frontZ);
      this.headlightSpotR.target.position.set(W * 0.28, 0.1, frontZ - 36);
      this.chassisGroup.add(this.headlightSpotR, this.headlightSpotR.target);

      // Attachable 3D Semi-Trailer + ISO Shipping Containers!
      if (truckCargoLoad !== 'BOBTAIL') {
        const trailerLen = truckCargoLoad === 'CONTAINER_20FT' ? 8.2 : 12.2;
        const trailerStartZ = L * 0.12;
        const trailerCenterZ = trailerStartZ + trailerLen * 0.5;
        const deckY = groundClear + 0.62;

        // Skeletal trailer frame + landing gear + tandem axles
        const trailerDeck = new THREE.Mesh(
          new THREE.BoxGeometry(2.44, 0.22, trailerLen),
          darkTrimMat
        );
        trailerDeck.position.set(0, deckY, trailerCenterZ);
        trailerDeck.castShadow = true;
        trailerDeck.receiveShadow = true;
        this.exteriorShellGroup.add(trailerDeck);

        // Tandem Trailer Axles & Dual Tires
        const trWheelGeo = new THREE.CylinderGeometry(0.51, 0.51, 0.42, 20);
        trWheelGeo.rotateZ(Math.PI / 2);
        const trRimGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.44, 14);
        trRimGeo.rotateZ(Math.PI / 2);
        const axleOffsets = [trailerStartZ + trailerLen - 2.6, trailerStartZ + trailerLen - 1.3];
        for (const az of axleOffsets) {
          for (const side of [-1, 1]) {
            const wGrp = new THREE.Group();
            wGrp.position.set(side * 1.04, 0.51, az);
            const tMesh = new THREE.Mesh(trWheelGeo, tireMat);
            tMesh.castShadow = true;
            const rMesh = new THREE.Mesh(trRimGeo, alloyMat);
            wGrp.add(tMesh, rMesh);
            this.exteriorShellGroup.add(wGrp);
            this.extraSpinWheels.push(wGrp);
          }
        }

        // Rear Trailer Bumper + Trailer Brake & Signal Lamps
        const trailerRearZ = trailerStartZ + trailerLen;
        const iccBumper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.12), alloyMat);
        iccBumper.position.set(0, groundClear + 0.12, trailerRearZ - 0.06);
        const trBrkL = new THREE.Mesh(tlGeo, this.brakeLightMat);
        trBrkL.position.set(-0.88, deckY, trailerRearZ + 0.02);
        const trBrkR = new THREE.Mesh(tlGeo, this.brakeLightMat);
        trBrkR.position.set(0.88, deckY, trailerRearZ + 0.02);
        const trSigL = new THREE.Mesh(sigGeo, this.turnLeftMat);
        trSigL.position.set(-1.12, deckY, trailerRearZ + 0.02);
        const trSigR = new THREE.Mesh(sigGeo, this.turnRightMat);
        trSigR.position.set(1.12, deckY, trailerRearZ + 0.02);
        this.exteriorShellGroup.add(iccBumper, trBrkL, trBrkR, trSigL, trSigR);

        // Mounted ISO Container Box (for 20ft, 40ft & 44t Heavy Loads)
        if (truckCargoLoad !== 'EMPTY_TRAILER') {
          const boxLen = truckCargoLoad === 'CONTAINER_20FT' ? 6.1 : 11.75;
          const boxH = 2.68;
          const boxColor =
            truckCargoLoad === 'CONTAINER_20FT'
              ? 0x1d4ed8 // Deep Maersk/Shipping Cobalt Blue
              : truckCargoLoad === 'CONTAINER_40FT'
              ? 0xd97706 // High-Cube Industrial Cargo Orange
              : 0x7f1d1d; // Heavy 44t Freight Dark Crimson
          const boxMat = new THREE.MeshStandardMaterial({
            color: boxColor,
            roughness: 0.48,
            metalness: 0.25,
          });
          const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(2.44, boxH, boxLen), boxMat);
          boxMesh.position.set(0, deckY + 0.11 + boxH * 0.5, trailerStartZ + trailerLen - boxLen * 0.5 - 0.15);
          boxMesh.castShadow = true;
          boxMesh.receiveShadow = true;
          this.exteriorShellGroup.add(boxMesh);

          // Vertical corrugated container rib accents
          const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
          const ribGeo = new THREE.BoxGeometry(2.47, boxH * 0.88, 0.08);
          const numRibs = truckCargoLoad === 'CONTAINER_20FT' ? 6 : 11;
          const boxStartZ = boxMesh.position.z - boxLen * 0.44;
          const boxStepZ = (boxLen * 0.88) / Math.max(1, numRibs - 1);
          for (let ri = 0; ri < numRibs; ri++) {
            const rib = new THREE.Mesh(ribGeo, ribMat);
            rib.position.set(0, boxMesh.position.y, boxStartZ + ri * boxStepZ);
            this.exteriorShellGroup.add(rib);
          }
        }
      }

      // 4 Primary Articulated Tractor Wheels (+ extra tandem drive axle on heavy semis)
      const lf = p.wheelbaseM * (1 - p.frontWeightBias);
      const lr = p.wheelbaseM * p.frontWeightBias;
      const halfT = p.trackWidthM * 0.5;
      const tireGeo = new THREE.CylinderGeometry(wR, wR, wW, 24);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(wR * 0.64, wR * 0.64, wW + 0.015, 16);
      rimGeo.rotateZ(Math.PI / 2);
      const spokeGeo = new THREE.BoxGeometry(wW + 0.025, wR * 1.1, 0.065);

      const cornerPos: [number, number, number][] = [
        [-halfT, wR, -lf],
        [halfT, wR, -lf],
        [-halfT, wR, lr],
        [halfT, wR, lr],
      ];
      cornerPos.forEach(([cx, cy, cz]) => {
        const steerPivot = new THREE.Group();
        steerPivot.position.set(cx, cy, cz);
        const spinGroup = new THREE.Group();
        const tireMesh = new THREE.Mesh(tireGeo, tireMat);
        tireMesh.castShadow = true;
        const rimMesh = new THREE.Mesh(rimGeo, alloyMat);
        spinGroup.add(tireMesh, rimMesh);
        for (let sp = 0; sp < 5; sp++) {
          const spoke = new THREE.Mesh(spokeGeo, alloyMat);
          spoke.rotation.x = (sp * Math.PI) / 5;
          spinGroup.add(spoke);
        }
        steerPivot.add(spinGroup);
        this.carRoot.add(steerPivot);
        this.wheelSteerPivots.push(steerPivot);
        this.wheelSpinGroups.push(spinGroup);
        this.wheelBasePositions.push(new THREE.Vector3(cx, cy, cz));
      });
    } else {
      // =========================================================
      // 1. MULTI-PART EXTERIOR CAR / PICKUP BODY (Recessed Front Engine Bay)
      // =========================================================
      const groundClear = p.isTruck ? 0.38 : 0.22;
      const cowlZ = -0.96;

      // Cabin + Rear Lower Body Tub (behind engine firewall)
      const rearTubLen = Math.max(1.2, L * 0.5 - (-cowlZ));
      const rearTubGeo = new THREE.BoxGeometry(W, H * 0.42, rearTubLen);
      const rearTubMesh = new THREE.Mesh(rearTubGeo, paintMat);
      rearTubMesh.position.set(0, groundClear + H * 0.21, cowlZ + rearTubLen * 0.5);
      rearTubMesh.castShadow = true;
      rearTubMesh.receiveShadow = true;
      this.exteriorShellGroup.add(rearTubMesh);

      // Front Left & Right Painted Fenders framing the Engine Bay cavity
      const frontWingLen = Math.max(0.6, L * 0.5 + cowlZ - 0.14);
      const fenderWingGeo = new THREE.BoxGeometry(W * 0.16, H * 0.42, frontWingLen);
      const fenderWingL = new THREE.Mesh(fenderWingGeo, paintMat);
      fenderWingL.position.set(-W * 0.42, groundClear + H * 0.21, cowlZ - frontWingLen * 0.5);
      fenderWingL.castShadow = true;
      const fenderWingR = new THREE.Mesh(fenderWingGeo, paintMat);
      fenderWingR.position.set(W * 0.42, groundClear + H * 0.21, cowlZ - frontWingLen * 0.5);
      fenderWingR.castShadow = true;
      this.exteriorShellGroup.add(fenderWingL, fenderWingR);

      // Front Lower Bumper Nose & Core Fascia
      const frontNoseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(W, H * 0.38, 0.18),
        paintMat
      );
      frontNoseMesh.position.set(0, groundClear + H * 0.19, -L * 0.5 + 0.08);
      frontNoseMesh.castShadow = true;
      this.exteriorShellGroup.add(frontNoseMesh);

      // Front bumper / splitter & grille
      const grilleGeo = new THREE.BoxGeometry(W * 0.64, H * 0.18, 0.12);
      const grilleMesh = new THREE.Mesh(grilleGeo, darkTrimMat);
      grilleMesh.position.set(0, groundClear + H * 0.17, -L * 0.5 - 0.02);
      this.exteriorShellGroup.add(grilleMesh);

      // Rear bumper diffuser + twin exhaust pipes
      const diffGeo = new THREE.BoxGeometry(W * 0.88, H * 0.15, 0.14);
      const diffMesh = new THREE.Mesh(diffGeo, darkTrimMat);
      diffMesh.position.set(0, groundClear + H * 0.09, L * 0.5 + 0.02);
      this.exteriorShellGroup.add(diffMesh);

      const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10);
      pipeGeo.rotateX(Math.PI / 2);
      const pipeL = new THREE.Mesh(pipeGeo, alloyMat);
      pipeL.position.set(-W * 0.3, groundClear + 0.08, L * 0.5 + 0.06);
      const pipeR = new THREE.Mesh(pipeGeo, alloyMat);
      pipeR.position.set(W * 0.3, groundClear + 0.08, L * 0.5 + 0.06);
      this.exteriorShellGroup.add(pipeL, pipeR);

      // Blooming additive 3D exhaust backfire flame cones
      const flameGeo = new THREE.ConeGeometry(0.065, 0.44, 10);
      flameGeo.rotateX(Math.PI / 2);
      flameGeo.translate(0, 0, 0.22);
      this.exhaustFlameMat = new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameL = new THREE.Mesh(flameGeo, this.exhaustFlameMat);
      flameL.position.set(-W * 0.3, groundClear + 0.08, L * 0.5 + 0.15);
      flameL.visible = false;
      const flameR = new THREE.Mesh(flameGeo, this.exhaustFlameMat);
      flameR.position.set(W * 0.3, groundClear + 0.08, L * 0.5 + 0.15);
      flameR.visible = false;
      this.exteriorShellGroup.add(flameL, flameR);
      this.exhaustFlameMeshes = [flameL, flameR];

      // Greenhouse Cabin Roof & Rear Deck (or Pickup Truck Bed)
      if (p.isTruck) {
        const cabGeo = new THREE.BoxGeometry(W * 0.92, H * 0.42, L * 0.44);
        const cabMesh = new THREE.Mesh(cabGeo, paintMat);
        cabMesh.position.set(0, groundClear + H * 0.62, -L * 0.08);
        cabMesh.castShadow = true;
        this.exteriorShellGroup.add(cabMesh);

        const bedWalls = new THREE.BoxGeometry(W * 0.95, H * 0.24, L * 0.34);
        const bedMesh = new THREE.Mesh(bedWalls, paintMat);
        bedMesh.position.set(0, groundClear + H * 0.45, L * 0.31);
        bedMesh.castShadow = true;
        this.exteriorShellGroup.add(bedMesh);
      } else {
        const roofLen = p.isCoupe ? L * 0.42 : L * 0.48;
        const roofGeo = new THREE.BoxGeometry(W * 0.86, H * 0.34, roofLen);
        const roofMesh = new THREE.Mesh(roofGeo, paintMat);
        roofMesh.position.set(0, groundClear + H * 0.58, L * 0.05);
        roofMesh.castShadow = true;
        this.exteriorShellGroup.add(roofMesh);
      }

      // Rear GT Wing if applicable
      if (p.hasRearWing) {
        const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.05, 0.24), paintMat);
        wingBlade.position.set(0, groundClear + H * 0.58, L * 0.46);
        const stL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.16), darkTrimMat);
        stL.position.set(-W * 0.28, groundClear + H * 0.48, L * 0.46);
        const stR = stL.clone();
        stR.position.x = W * 0.28;
        this.exteriorShellGroup.add(wingBlade, stL, stR);
      }

      // Headlight & Taillight Lens Clusters
      const hlGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);
      const hlL = new THREE.Mesh(hlGeo, this.headlightLensMat);
      hlL.position.set(-W * 0.36, groundClear + H * 0.28, -L * 0.495);
      const hlR = new THREE.Mesh(hlGeo, this.headlightLensMat);
      hlR.position.set(W * 0.36, groundClear + H * 0.28, -L * 0.495);
      this.exteriorShellGroup.add(hlL, hlR);

      const tlGeo = new THREE.BoxGeometry(0.34, 0.14, 0.08);
      const tlL = new THREE.Mesh(tlGeo, this.brakeLightMat);
      tlL.position.set(-W * 0.36, groundClear + H * 0.3, L * 0.495);
      const tlR = new THREE.Mesh(tlGeo, this.brakeLightMat);
      tlR.position.set(W * 0.36, groundClear + H * 0.3, L * 0.495);
      this.exteriorShellGroup.add(tlL, tlR);

      const revGeo = new THREE.BoxGeometry(0.16, 0.09, 0.08);
      const revL = new THREE.Mesh(revGeo, this.reverseLightMat);
      revL.position.set(-W * 0.2, groundClear + H * 0.29, L * 0.496);
      const revR = revL.clone();
      revR.position.x = W * 0.2;
      this.exteriorShellGroup.add(revL, revR);

      const sigGeo = new THREE.BoxGeometry(0.11, 0.11, 0.09);
      const sigL = new THREE.Mesh(sigGeo, this.turnLeftMat);
      sigL.position.set(-W * 0.44, groundClear + H * 0.28, L * 0.496);
      const sigR = new THREE.Mesh(sigGeo, this.turnRightMat);
      sigR.position.set(W * 0.44, groundClear + H * 0.28, L * 0.496);
      this.exteriorShellGroup.add(sigL, sigR);

      // Real Three.js Working Headlight SpotLights (mounted to chassis so they pitch/roll with suspension!)
      this.headlightSpotL = new THREE.SpotLight(0xfff6e0, 0, 125, Math.PI / 5.5, 0.48, 1.4);
      this.headlightSpotL.position.set(-W * 0.34, groundClear + H * 0.28, -L * 0.48);
      this.headlightSpotL.target.position.set(-W * 0.28, 0.1, -L * 0.5 - 32);
      this.chassisGroup.add(this.headlightSpotL, this.headlightSpotL.target);

      this.headlightSpotR = new THREE.SpotLight(0xfff6e0, 0, 125, Math.PI / 5.5, 0.48, 1.4);
      this.headlightSpotR.position.set(W * 0.34, groundClear + H * 0.28, -L * 0.48);
      this.headlightSpotR.target.position.set(W * 0.28, 0.1, -L * 0.5 - 32);
      this.chassisGroup.add(this.headlightSpotR, this.headlightSpotR.target);

      // =========================================================
      // 2. 4 INDEPENDENT ARTICULATED WHEEL & BRAKE ASSEMBLIES
      // =========================================================
      const lf = p.wheelbaseM * (1 - p.frontWeightBias);
      const lr = p.wheelbaseM * p.frontWeightBias;
      const halfT = p.trackWidthM * 0.5;

      const tireGeo = new THREE.CylinderGeometry(wR, wR, wW, 24);
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(wR * 0.68, wR * 0.68, wW + 0.015, 16);
      rimGeo.rotateZ(Math.PI / 2);
      const spokeGeo = new THREE.BoxGeometry(wW + 0.025, wR * 1.18, 0.055);
      const discGeo = new THREE.CylinderGeometry(wR * 0.54, wR * 0.54, 0.035, 16);
      discGeo.rotateZ(Math.PI / 2);
      const caliperMat = new THREE.MeshStandardMaterial({
        color: p.accentHex === 0xef4444 || p.accentHex === 0xdc2626 ? 0xdc2626 : 0x475569,
        roughness: 0.35,
        metalness: 0.4,
      });
      const caliperGeo = new THREE.BoxGeometry(0.08, 0.14, 0.11);

      const cornerPos: [number, number, number][] = [
        [-halfT, wR, -lf], // FL
        [halfT, wR, -lf], // FR
        [-halfT, wR, lr], // RL
        [halfT, wR, lr], // RR
      ];

      cornerPos.forEach(([cx, cy, cz], idx) => {
        const steerPivot = new THREE.Group();
        steerPivot.position.set(cx, cy, cz);

        const spinGroup = new THREE.Group();
        const tireMesh = new THREE.Mesh(tireGeo, tireMat);
        tireMesh.castShadow = true;
        const rimMesh = new THREE.Mesh(rimGeo, alloyMat);
        const discMesh = new THREE.Mesh(discGeo, discMat);
        spinGroup.add(tireMesh, rimMesh, discMesh);

        for (let sp = 0; sp < 5; sp++) {
          const spoke = new THREE.Mesh(spokeGeo, alloyMat);
          spoke.rotation.x = (sp * Math.PI) / 5;
          spinGroup.add(spoke);
        }

        const caliper = new THREE.Mesh(caliperGeo, caliperMat);
        caliper.position.set(idx % 2 === 0 ? 0.04 : -0.04, 0.04, 0.14);

        steerPivot.add(spinGroup, caliper);
        this.carRoot.add(steerPivot);
        this.wheelSteerPivots.push(steerPivot);
        this.wheelSpinGroups.push(spinGroup);
        this.wheelBasePositions.push(new THREE.Vector3(cx, cy, cz));
      });

      // =========================================================
      // 3. HINGED OPENABLE HOOD + STRUTS + ENGINE BAY + WIPERS
      // =========================================================
      const hoodLen = L * 0.36;
      const hoodHingeY = groundClear + H * 0.455;
      const hoodHingeZ = -0.96;

      this.hoodPivot = new THREE.Group();
      this.hoodPivot.position.set(0, hoodHingeY, hoodHingeZ);
      this.hoodViewGroup.add(this.hoodPivot);

      const hoodGeo = new THREE.BoxGeometry(W * 0.9, 0.055, hoodLen);
      const hoodMesh = new THREE.Mesh(hoodGeo, paintMat);
      hoodMesh.position.set(0, -0.025, -hoodLen * 0.5);
      hoodMesh.castShadow = true;
      hoodMesh.receiveShadow = true;
      this.hoodPivot.add(hoodMesh);

      const underPad = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.78, 0.016, hoodLen * 0.84),
        darkTrimMat
      );
      underPad.position.set(0, -0.056, -hoodLen * 0.5);
      this.hoodPivot.add(underPad);

      const ridgeGeo = new THREE.BoxGeometry(0.055, 0.036, hoodLen * 0.94);
      const ridgeL = new THREE.Mesh(ridgeGeo, paintMat);
      ridgeL.position.set(-W * 0.42, -0.005, -hoodLen * 0.5);
      const ridgeR = ridgeL.clone();
      ridgeR.position.x = W * 0.42;
      this.hoodPivot.add(ridgeL, ridgeR);

      if (p.hasHoodScoop) {
        const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.48), paintMat);
        scoop.position.set(0, 0.032, -hoodLen * 0.4);
        const scoopMouth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.06), darkTrimMat);
        scoopMouth.position.set(0, 0.042, -hoodLen * 0.4 - 0.23);
        this.hoodPivot.add(scoop, scoopMouth);
      } else if (p.hasHoodVents) {
        const ventGeo = new THREE.BoxGeometry(0.24, 0.02, 0.28);
        const ventL = new THREE.Mesh(ventGeo, darkTrimMat);
        ventL.position.set(-0.34, 0.008, -hoodLen * 0.45);
        const ventR = ventL.clone();
        ventR.position.x = 0.34;
        this.hoodPivot.add(ventL, ventR);
      }

      // Twin Hood Gas Struts
      const strutGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.56, 8);
      const strutMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.75,
        roughness: 0.3,
      });
      this.hoodStrutL = new THREE.Mesh(strutGeo, strutMat);
      this.hoodStrutL.position.set(-W * 0.36, hoodHingeY + 0.18, hoodHingeZ - 0.34);
      this.hoodStrutL.rotation.x = 0.42;
      this.hoodStrutL.visible = false;
      this.hoodStrutR = this.hoodStrutL.clone();
      this.hoodStrutR.position.x = W * 0.36;
      this.hoodStrutR.visible = false;
      this.hoodViewGroup.add(this.hoodStrutL, this.hoodStrutR);

      // Subtle matte cowl grille at rear edge of hood + working animated wipers
      const cowlPanel = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, 0.035, 0.14), darkTrimMat);
      cowlPanel.position.set(0, hoodHingeY + 0.015, -0.92);

      const wiperBladeGeo = new THREE.BoxGeometry(0.54, 0.014, 0.016);
      this.wiperLeftPivot = new THREE.Group();
      this.wiperLeftPivot.position.set(-0.34, hoodHingeY + 0.038, -0.9);
      const wL = new THREE.Mesh(wiperBladeGeo, darkTrimMat);
      wL.position.x = 0.27;
      this.wiperLeftPivot.add(wL);

      this.wiperRightPivot = new THREE.Group();
      this.wiperRightPivot.position.set(0.06, hoodHingeY + 0.038, -0.9);
      const wRBlade = new THREE.Mesh(wiperBladeGeo, darkTrimMat);
      wRBlade.position.x = 0.27;
      this.wiperRightPivot.add(wRBlade);

      this.hoodViewGroup.add(cowlPanel, this.wiperLeftPivot, this.wiperRightPivot);
    }

    // Build Vehicle-Specific Engine Assembly
    this.engineBayHandle = buildEngineBayAssembly(variant, p, this.anisotropy);
    this.chassisGroup.add(this.engineBayHandle.bayGroup);
  }

  public updateAndRender(
    drive3d: Drive3DState,
    sim: SimulatorState,
    cameraMode: Drive3DCameraMode,
    timeOfDay: Drive3DTimeOfDay,
    roadSurface: RoadSurface,
    speedUnit: SpeedUnit,
    dt: number,
    trafficVehicles?: TrafficVehicleState[],
    trafficEnabled = true,
    cameraSettings?: Drive3DCameraSettings,
    hoodOpen = false,
    bloomIntensity = 1.25,
    motionBlurIntensity = 1.3,
    flashActive = false,
    bottomDockFrac = 0
  ) {
    if (this.disposed) return;

    this.updateAtmosphere(timeOfDay, roadSurface);

    // Keep sky dome & infinite terrain ground plane centered on player forever
    this.skyDome.position.set(drive3d.x, drive3d.y, drive3d.z);
    if (isInfiniteMap(this.mapIdCached)) {
      if (this.groundMesh) {
        this.groundMesh.position.set(drive3d.x, -0.4, drive3d.z);
      }
      const latestVer = getInfiniteRoadVersion(this.mapIdCached);
      if (latestVer !== this.infiniteRoadVersionCached) {
        this.infiniteRoadVersionCached = latestVer;
        this.infiniteChunkEntries.forEach((entry) => {
          this.worldGroup.remove(entry.group);
          entry.dispose();
        });
        this.infiniteChunkEntries.clear();
        this.infiniteCenterChunkCached = -999999;
      }
      const centerChunk = Math.floor(drive3d.nearestTrackIdx / INFINITE_CHUNK_SAMPLES);
      if (centerChunk !== this.infiniteCenterChunkCached) {
        this.syncInfiniteChunks(centerChunk);
      }
    }

    // 1. Update Car Root (including true road slope pitch) & Suspended Chassis Pitch / Roll / Heave
    const targetRoadPitch = drive3d.roadPitchRad ?? 0;
    const safePitchDt = Math.max(0.001, Math.min(0.05, dt));
    this.smoothedRoadPitchRad +=
      (targetRoadPitch - this.smoothedRoadPitchRad) * (1 - Math.exp(-10 * safePitchDt));
    this.carRoot.position.set(drive3d.x, drive3d.y, drive3d.z);
    this.carRoot.rotation.order = 'YXZ';
    this.carRoot.rotation.set(this.smoothedRoadPitchRad, drive3d.yaw, 0);

    this.chassisGroup.position.set(0, drive3d.heaveM, 0);
    // Outward 4-wheel suspension roll (+rollRad lowers outside -X / raises inside +X on right turns)
    this.chassisGroup.rotation.set(drive3d.pitchRad, 0, drive3d.rollRad);

    // Animate Openable Hood & Twin Gas Struts + Live Engine Bay Physics
    const targetHoodOpen = hoodOpen ? 1 : 0;
    const safeHoodDt = Math.max(0.001, Math.min(0.05, dt));
    this.hoodOpenFrac += (targetHoodOpen - this.hoodOpenFrac) * (1 - Math.exp(-8.5 * safeHoodDt));
    if (this.hoodOpenFrac < 0.002 && targetHoodOpen === 0) this.hoodOpenFrac = 0;
    if (this.hoodPivot && this.hoodStrutL && this.hoodStrutR) {
      // Closed resting rake = -0.075 rad (slopes toward nose); open swings upward to +0.76 rad
      this.hoodPivot.rotation.x = -0.075 + this.hoodOpenFrac * 0.835;
      const showStruts = this.hoodOpenFrac > 0.08;
      this.hoodStrutL.visible = showStruts;
      this.hoodStrutR.visible = showStruts;
      if (showStruts) {
        const strutScaleY = 0.35 + this.hoodOpenFrac * 0.72;
        this.hoodStrutL.scale.y = strutScaleY;
        this.hoodStrutR.scale.y = strutScaleY;
        this.hoodStrutL.position.y =
          this.hoodPivot.position.y + 0.02 + this.hoodOpenFrac * 0.21;
        this.hoodStrutR.position.y = this.hoodStrutL.position.y;
      }
    }

    if (this.engineBayHandle) {
      this.engineBayHandle.bayGroup.visible =
        this.isBikeCached || cameraMode === 'ENGINE_BAY' || this.hoodOpenFrac > 0.03;
      if (this.engineBayHandle.bayGroup.visible) {
        updateEngineBayPhysics(this.engineBayHandle, sim, drive3d, dt);
      }
    }

    void speedUnit;

    // Sync Traffic Vehicle Meshes (strict kind-matched pool binding + slope/brake pitch + hazard/turn blinkers)
    this.trafficGroup.visible = trafficEnabled && Boolean(trafficVehicles && trafficVehicles.length > 0);
    if (this.trafficGroup.visible && trafficVehicles) {
      const darkLights = timeOfDay !== 'DAY';
      const blinkOn = Math.floor(performance.now() / 240) % 2 === 0;
      const usedMask = new Uint8Array(this.trafficEntries.length);

      for (let ti = 0; ti < trafficVehicles.length; ti++) {
        const tv = trafficVehicles[ti];
        let matchedIdx = -1;
        for (let ei = 0; ei < this.trafficEntries.length; ei++) {
          if (usedMask[ei] === 0 && this.trafficEntries[ei].kind === tv.kind) {
            matchedIdx = ei;
            break;
          }
        }
        if (matchedIdx < 0) continue;
        usedMask[matchedIdx] = 1;
        const entry = this.trafficEntries[matchedIdx];
        entry.root.visible = true;
        entry.root.position.set(tv.x, tv.y, tv.z);
        entry.root.rotation.order = 'YXZ';
        entry.root.rotation.set(
          (tv.roadPitchRad ?? 0) + (tv.brakePitchRad ?? 0),
          tv.yaw,
          0
        );
        if (entry.colorCached !== tv.colorHex) {
          entry.bodyMat.color.setHex(tv.colorHex);
          entry.colorCached = tv.colorHex;
        }
        entry.headMat.emissiveIntensity = darkLights ? 3.2 : 1.35;
        entry.tailMat.emissiveIntensity = tv.braking ? 4.2 : darkLights ? 1.6 : 0.55;
        const leftBlink = Boolean((tv.hazardOn || tv.signalSide === -1) && blinkOn);
        const rightBlink = Boolean((tv.hazardOn || tv.signalSide === 1) && blinkOn);
        entry.blinkerLMat.emissiveIntensity = leftBlink ? 4.6 : 0;
        entry.blinkerRMat.emissiveIntensity = rightBlink ? 4.6 : 0;
        for (let wi = 0; wi < entry.wheels.length; wi++) {
          entry.wheels[wi].rotation.x = -tv.wheelSpinRad;
        }
      }

      for (let ei = 0; ei < this.trafficEntries.length; ei++) {
        if (usedMask[ei] === 0) {
          this.trafficEntries[ei].root.visible = false;
        }
      }
    }

    // Sun shadow follows car tightly — skip redundant 2048px shadow pass when completely parked
    const carMovedForShadow =
      this.shadowDirty ||
      Math.abs(drive3d.x - this.lastShadowX) > 0.04 ||
      Math.abs(drive3d.y - this.lastShadowY) > 0.04 ||
      Math.abs(drive3d.z - this.lastShadowZ) > 0.04 ||
      Math.abs(drive3d.yaw - this.lastShadowYaw) > 0.008 ||
      Math.abs(this.hoodOpenFrac - targetHoodOpen) > 0.015;
    if (carMovedForShadow || (this.trafficGroup.visible && ++this.shadowIdleSkip >= 6)) {
      this.sunLight.target.position.set(drive3d.x, drive3d.y, drive3d.z);
      if (timeOfDay === 'DAY') {
        this.sunLight.position.set(drive3d.x + 80, drive3d.y + 120, drive3d.z + 60);
      } else if (timeOfDay === 'DUSK') {
        this.sunLight.position.set(drive3d.x - 110, drive3d.y + 32, drive3d.z - 70);
      } else {
        this.sunLight.position.set(drive3d.x + 40, drive3d.y + 85, drive3d.z - 55);
      }
      if (!this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.lastShadowX = drive3d.x;
      this.lastShadowY = drive3d.y;
      this.lastShadowZ = drive3d.z;
      this.lastShadowYaw = drive3d.yaw;
      this.shadowDirty = false;
      this.shadowIdleSkip = 0;
    }

    // 2. Articulate Wheels (Steering, Wheel Spin, Suspension Travel) & Extra Trailer Axles
    if (this.isBikeCached) {
      const fSteer = this.wheelSteerPivots[0];
      const fSpin = this.wheelSpinGroups[0];
      const fBase = this.wheelBasePositions[0];
      if (fSteer && fSpin && fBase) {
        fSteer.position.y = fBase.y + drive3d.wheelCompressionM[0];
        fSteer.rotation.y = -drive3d.steerAngleRad;
        fSpin.rotation.x = -drive3d.wheelSpinRad;
      }
      const rSteer = this.wheelSteerPivots[1];
      const rSpin = this.wheelSpinGroups[1];
      const rBase = this.wheelBasePositions[1];
      if (rSteer && rSpin && rBase) {
        rSteer.position.y = rBase.y + drive3d.wheelCompressionM[2];
        rSpin.rotation.x = -drive3d.wheelSpinRad;
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const steerPivot = this.wheelSteerPivots[i];
        const spinGroup = this.wheelSpinGroups[i];
        const basePos = this.wheelBasePositions[i];
        if (!steerPivot || !spinGroup || !basePos) continue;

        steerPivot.position.y = basePos.y + drive3d.wheelCompressionM[i];
        if (i < 2) {
          steerPivot.rotation.y = -drive3d.steerAngleRad;
        }
        spinGroup.rotation.x = -drive3d.wheelSpinRad;
      }
      for (let ei = 0; ei < this.extraSpinWheels.length; ei++) {
        this.extraSpinWheels[ei].rotation.x = -drive3d.wheelSpinRad;
      }
    }

    // 3. Wipers sweep automatically on WET or SNOW when IGN ON (enclosed vehicles only)
    const isIgnOn = sim.ignition === 'ON' || sim.ignition === 'START';
    if (this.wiperLeftPivot && this.wiperRightPivot) {
      if (roadSurface !== 'DRY' && isIgnOn) {
        this.wiperPhase = (this.wiperPhase + dt * (roadSurface === 'WET' ? 3.8 : 2.6)) % (Math.PI * 2);
        const wipeAngle = (Math.sin(this.wiperPhase) * 0.5 + 0.5) * 1.12;
        this.wiperLeftPivot.rotation.z = wipeAngle;
        this.wiperRightPivot.rotation.z = wipeAngle;
      } else {
        this.wiperLeftPivot.rotation.z = 0;
        this.wiperRightPivot.rotation.z = 0;
      }
    }

    // 5. Working Headlights, High Beams (+ momentary Flash-to-Pass), Brake Lights, Reverse Lights & Turn Signals
    const lowLit = sim.headlightMode === 'LOW' || (sim.headlightMode === 'AUTO' && isIgnOn);
    const highLit = flashActive || (lowLit && isIgnOn && sim.highBeam);
    const parkLit = sim.headlightMode === 'PARK' || lowLit;
    const beamIntensity = flashActive ? 130 : highLit ? 95 : lowLit ? 55 : parkLit ? 14 : 0;
    const beamDist = highLit ? 205 : 120;
    this.headlightSpotL.intensity = beamIntensity;
    this.headlightSpotR.intensity = this.isBikeCached ? 0 : beamIntensity;
    this.headlightSpotL.distance = beamDist;
    this.headlightSpotR.distance = beamDist;
    this.headlightSpotL.angle = highLit ? Math.PI / 4.0 : Math.PI / 5.5;
    this.headlightSpotR.angle = highLit ? Math.PI / 4.0 : Math.PI / 5.5;
    this.headlightLensMat.emissiveIntensity = flashActive ? 5.6 : highLit ? 4.8 : lowLit ? 3.2 : parkLit ? 1.4 : 0.08;

    const brakingNow = sim.brake > 0.08 || sim.brakeHold || sim.parkingBrake || Boolean(sim.springBrakeApplied);
    this.brakeLightMat.emissiveIntensity = brakingNow ? 4.0 : parkLit ? 1.35 : 0.08;
    this.reverseLightMat.emissiveIntensity = !this.isBikeCached && isIgnOn && sim.gearSelector === 'R' ? 3.4 : 0;
    this.turnLeftMat.emissiveIntensity =
      sim.flasherPhaseOn && (sim.hazardOn || (isIgnOn && sim.turnSignal === 'LEFT')) ? 3.8 : 0;
    this.turnRightMat.emissiveIntensity =
      sim.flasherPhaseOn && (sim.hazardOn || (isIgnOn && sim.turnSignal === 'RIGHT')) ? 3.8 : 0;

    // 6. Tire Smoke / Wet Spray / Snow + Overheating Engine Bay Steam Plumes
    if (sim.engineSteamIntensity > 0.06 && Math.random() < Math.min(0.85, sim.engineSteamIntensity * 0.72)) {
      const bayP = this.smokePool[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % SMOKE_POOL_SIZE;
      _v1.set((Math.random() - 0.5) * 0.44, this.hoodOpenFrac > 0.15 ? 0.85 : 0.72, -1.62 + (Math.random() - 0.5) * 0.35);
      this.carRoot.localToWorld(_v1);
      bayP.x = _v1.x;
      bayP.y = _v1.y;
      bayP.z = _v1.z;
      bayP.vx = (Math.random() - 0.5) * 0.7;
      bayP.vy = 1.45 + sim.engineSteamIntensity * 1.9 + Math.random() * 0.8;
      bayP.vz = (Math.random() - 0.5) * 0.6 + (drive3d.worldSpeedKmh > 6 ? 0.5 : 0);
      bayP.life = 0.001;
      bayP.maxLife = 0.7 + Math.random() * 0.55;
      bayP.scale = 0.28 + sim.engineSteamIntensity * 0.24;
    }

    if (
      drive3d.tireSquealLevel > 0.14 ||
      sim.tireSmokeAmount > 0.12 ||
      ((drive3d.brakeTempC ?? 25) > 460 && sim.brake > 0.08 && drive3d.worldSpeedKmh > 12)
    ) {
      const hotBrakeSmoke = (drive3d.brakeTempC ?? 25) > 460 && sim.brake > 0.08;
      const spawnProb = Math.min(
        1,
        (drive3d.tireSquealLevel + sim.tireSmokeAmount + (hotBrakeSmoke ? 0.55 : 0)) * 0.75
      );
      if (Math.random() < spawnProb) {
        const isRearSpin =
          !hotBrakeSmoke &&
          (sim.wheelSlipRatio > 0.08 || drive3d.rearOversteerRatio > drive3d.frontUndersteerRatio);
        const corner = this.isBikeCached
          ? this.wheelBasePositions[isRearSpin ? 1 : 0]
          : this.wheelBasePositions[(isRearSpin ? 2 : 0) + (Math.random() > 0.5 ? 1 : 0)];
        if (corner) {
          _v1.copy(corner);
          _v1.y = hotBrakeSmoke ? 0.34 : 0.18;
          this.carRoot.localToWorld(_v1);
          const p = this.smokePool[this.smokeCursor];
          this.smokeCursor = (this.smokeCursor + 1) % SMOKE_POOL_SIZE;
          p.x = _v1.x + (Math.random() - 0.5) * 0.25;
          p.y = _v1.y;
          p.z = _v1.z + (Math.random() - 0.5) * 0.25;
          p.vx = (Math.random() - 0.5) * 1.4;
          p.vy = (hotBrakeSmoke ? 1.35 : 0.8) + Math.random() * 1.1;
          p.vz = (Math.random() - 0.5) * 1.4;
          p.life = 0.001;
          p.maxLife = hotBrakeSmoke ? 0.72 + Math.random() * 0.45 : 0.55 + Math.random() * 0.45;
          p.scale = this.isBikeCached ? 0.22 : hotBrakeSmoke ? 0.28 : 0.35;
        }
      }
    }

    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const p = this.smokePool[i];
      if (p.life > 0 && p.life < p.maxLife) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= 0.96;
        p.vz *= 0.96;
        const t = p.life / p.maxLife;
        const s = p.scale + t * 1.55;
        const shrink = t > 0.75 ? Math.max(0.01, (1 - t) * 4) : 1;
        _mat4.makeScale(s * shrink, s * 0.7 * shrink, s * shrink);
        _mat4.setPosition(p.x, p.y, p.z);
        this.smokeInstancedMesh.setMatrixAt(i, _mat4);
      } else {
        p.life = 0;
        _mat4.makeScale(0.001, 0.001, 0.001);
        _mat4.setPosition(0, -50, 0);
        this.smokeInstancedMesh.setMatrixAt(i, _mat4);
      }
    }
    this.smokeInstancedMesh.instanceMatrix.needsUpdate = true;

    // 7. Camera Rig (CABIN / HOOD / CHASE / ENGINE_BAY) tailored to Cars, Semis (+Trailers) & Bikes
    const p = this.profile;
    const groundClear = this.isBikeCached ? 0.24 : this.isSemiCached ? 0.44 : p.isTruck ? 0.38 : 0.22;
    const camCfg = cameraSettings ?? {
      fovOffset: 0,
      seatZOffset: 0,
      seatYOffset: 0,
      lookPitchDeg: 0,
      chaseDistScale: 1,
    };

    const viewShiftFrac =
      cameraMode === 'CABIN'
        ? bottomDockFrac
        : cameraMode === 'HOOD'
        ? bottomDockFrac * 0.85
        : cameraMode === 'CHASE'
        ? bottomDockFrac * 0.45
        : 0;
    this.applyCameraViewOffset(viewShiftFrac, cameraMode !== 'ENGINE_BAY' && viewShiftFrac > 0.01);

    if (cameraMode === 'CABIN') {
      this.exteriorShellGroup.visible = false;
      this.hoodViewGroup.visible = true;

      const aspect = Math.max(0.45, this.camera.aspect || 1.6);
      const isNarrow = aspect < 1.15;
      const camX = this.isBikeCached ? 0 : (p.isRhd ? 1 : -1) * (this.isSemiCached ? 0.56 : 0.14);
      const camY =
        groundClear +
        (this.isBikeCached ? 1.04 : this.isSemiCached ? 2.15 : p.isTruck ? 1.28 : 1.06) +
        camCfg.seatYOffset;
      const camZ = (this.isBikeCached ? 0.12 : this.isSemiCached ? -1.45 : -0.18) + camCfg.seatZOffset;

      _v1.set(camX, camY, camZ);
      this.chassisGroup.localToWorld(_v1);
      this.camera.position.copy(_v1);

      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 26;
      const lookYawOffset = Math.max(-0.22, Math.min(0.22, drive3d.driftAngleDeg * 0.005));
      _v2.set(
        camX + Math.sin(lookYawOffset) * 26,
        camY - (isNarrow ? 1.9 : 2.35) + pitchOffsetY,
        -26
      );
      this.chassisGroup.localToWorld(_v2);
      this.camera.lookAt(_v2);

      const narrowFovBoost = isNarrow ? Math.min(18, (1.15 - aspect) * 24) : 0;
      const baseFov = 70 + narrowFovBoost + camCfg.fovOffset;
      const targetFov = Math.max(
        50,
        Math.min(108, baseFov + Math.min(8, (drive3d.worldSpeedKmh / 240) * 8))
      );
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
    } else if (cameraMode === 'HOOD') {
      this.exteriorShellGroup.visible = false;
      this.hoodViewGroup.visible = true;

      const hoodCamY = this.isBikeCached
        ? groundClear + 0.85
        : this.isSemiCached
        ? groundClear + 1.85
        : groundClear + p.bodyHeightM * 0.62;
      const hoodCamZ = this.isBikeCached ? -0.25 : this.isSemiCached ? -p.bodyLengthM * 0.36 : -0.78;
      _v1.set(0, hoodCamY + camCfg.seatYOffset * 0.5, hoodCamZ);
      this.chassisGroup.localToWorld(_v1);
      this.camera.position.copy(_v1);

      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 28;
      _v2.set(0, (this.isBikeCached ? 0.68 : groundClear + p.bodyHeightM * 0.34) + pitchOffsetY, -28);
      this.chassisGroup.localToWorld(_v2);
      this.camera.lookAt(_v2);

      const targetFov = Math.max(
        50,
        Math.min(108, 72 + camCfg.fovOffset + Math.min(10, (drive3d.worldSpeedKmh / 240) * 10))
      );
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
    } else if (cameraMode === 'ENGINE_BAY') {
      this.exteriorShellGroup.visible = true;
      this.hoodViewGroup.visible = true;

      const bayCenterZ = this.isBikeCached ? 0.02 : this.isSemiCached ? -p.bodyLengthM * 0.25 : -0.96 - p.bodyLengthM * 0.18;
      const bayCenterY = this.isBikeCached ? 0.45 : groundClear + p.bodyHeightM * 0.28;
      const zoomDist = this.isBikeCached ? this.bayZoomDist * 0.68 : this.isSemiCached ? this.bayZoomDist * 1.45 : this.bayZoomDist;
      _v2.set(0, bayCenterY, bayCenterZ);
      this.chassisGroup.localToWorld(_v2);

      const cosP = Math.cos(this.bayOrbitPitch);
      const sinP = Math.sin(this.bayOrbitPitch);
      const localCamX = Math.sin(this.bayOrbitYaw) * cosP * zoomDist;
      const localCamY = bayCenterY + sinP * zoomDist;
      const localCamZ = bayCenterZ - Math.cos(this.bayOrbitYaw) * cosP * zoomDist;

      _v1.set(localCamX, localCamY, localCamZ);
      this.carRoot.localToWorld(_v1);

      if (!this.bayCamInitialized) {
        this.bayCamPos.copy(_v1);
        this.bayCamTarget.copy(_v2);
        this.bayCamInitialized = true;
      } else {
        const damp = 1 - Math.exp(-10 * dt);
        this.bayCamPos.lerp(_v1, damp);
        this.bayCamTarget.lerp(_v2, damp);
      }
      this.bayCamPos.y = Math.max(drive3d.y + 0.55, this.bayCamPos.y);
      this.camera.position.copy(this.bayCamPos);
      this.camera.lookAt(this.bayCamTarget);

      const targetFov = Math.max(38, Math.min(82, 54 + camCfg.fovOffset * 0.6));
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-9 * dt));
        this.camera.updateProjectionMatrix();
      }
    } else {
      // CHASE CAM
      this.exteriorShellGroup.visible = true;
      this.hoodViewGroup.visible = true;

      const baseChaseDist = this.isBikeCached
        ? 3.75
        : this.isSemiCached
        ? this.cargoCached === 'BOBTAIL'
          ? 8.8
          : this.cargoCached === 'CONTAINER_20FT'
          ? 14.5
          : 17.5
        : p.isTruck
        ? 6.8
        : 5.6;
      const baseChaseHeight = this.isBikeCached
        ? 1.48
        : this.isSemiCached
        ? this.cargoCached === 'BOBTAIL'
          ? 3.6
          : 4.8
        : p.isTruck
        ? 2.6
        : 1.95;

      const camDist = baseChaseDist * camCfg.chaseDistScale;
      const camHeight = baseChaseHeight + camCfg.seatYOffset * 2.5;
      _v1.set(0, camHeight, camDist);
      this.carRoot.localToWorld(_v1);

      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 8;
      _v2.set(0, (this.isBikeCached ? 0.78 : this.isSemiCached ? 2.1 : p.isTruck ? 1.3 : 0.92) + pitchOffsetY, -6);
      this.carRoot.localToWorld(_v2);

      if (!this.chaseInitialized) {
        this.chaseCamPos.copy(_v1);
        this.chaseCamTarget.copy(_v2);
        this.chaseInitialized = true;
      } else {
        const posDamp = 1 - Math.exp(-7.5 * dt);
        const tgtDamp = 1 - Math.exp(-11 * dt);
        this.chaseCamPos.lerp(_v1, posDamp);
        this.chaseCamTarget.lerp(_v2, tgtDamp);
      }

      this.chaseCamPos.y = Math.max(drive3d.y + 0.85, this.chaseCamPos.y);
      this.camera.position.copy(this.chaseCamPos);
      this.camera.lookAt(this.chaseCamTarget);

      const targetFov = Math.max(
        52,
        Math.min(112, 70 + camCfg.fovOffset + Math.min(14, (drive3d.worldSpeedKmh / 250) * 14))
      );
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
    }

    // Keep unused scratch refs referenced to satisfy strict checks
    void _v3;
    void _quat;

    // 8. Drive 3D Backfire Flame Bloom + Dynamic Radial Speed Motion Blur & Chroma
    const safePostDt = Math.max(0.001, Math.min(0.05, dt));
    const triggerFlame =
      sim.isRunning &&
      ((sim.shiftShock > 0.22 && sim.rpm > 3400) ||
        sim.turboFlutterAmount > 0.44 ||
        (sim.misfireActive && sim.misfireIntensity > 0.42 && sim.rpm > 1400) ||
        (sim.rpm > 6400 && sim.throttle < 0.08 && sim.combustionRichness > 0.15));
    const targetFlame = triggerFlame
      ? Math.min(
          1.25,
          Math.max(
            sim.shiftShock * 1.15,
            sim.turboFlutterAmount * 0.95,
            sim.rpm > 6400 && sim.throttle < 0.08 ? 0.78 : 0,
            sim.misfireActive ? sim.misfireIntensity * 0.9 : 0
          )
        )
      : 0;
    this.backfireFlashLevel = Math.max(
      targetFlame,
      this.backfireFlashLevel * Math.exp(-15 * safePostDt)
    );

    if (this.exhaustFlameMat && this.exhaustFlameMeshes.length > 0) {
      const showFlame = this.backfireFlashLevel > 0.05 && cameraMode === 'CHASE';
      const flicker = 0.8 + Math.random() * 0.45;
      const flameIntensity = this.backfireFlashLevel * flicker;
      // HDR color (>1.0) so UnrealBloomPass blooms exhaust pops cleanly
      this.exhaustFlameMat.color.setRGB(
        2.6 * Math.max(0.4, flameIntensity),
        1.15 * Math.max(0.3, flameIntensity),
        0.28 + Math.max(0, flameIntensity - 0.5) * 0.9
      );
      this.exhaustFlameMat.opacity = Math.min(1, flameIntensity * 0.95);
      for (let fi = 0; fi < this.exhaustFlameMeshes.length; fi++) {
        const fm = this.exhaustFlameMeshes[fi];
        fm.visible = showFlame;
        if (showFlame) {
          const zLen = 0.55 + flameIntensity * 1.25;
          const rScale = 0.72 + flameIntensity * 0.55;
          fm.scale.set(rScale, rScale, zLen);
        }
      }
    }

    const bloomScale = Math.max(0, Math.min(2.5, bloomIntensity));
    const blurScale = Math.max(0, Math.min(2.5, motionBlurIntensity));

    if (this.bloomPass) {
      this.bloomPass.enabled = bloomScale > 0.015;
      if (this.bloomPass.enabled) {
        const steamBloom = Math.min(0.24, (sim.engineSteamIntensity || 0) * 0.24);
        const speedBloom = Math.min(0.22, Math.max(0, drive3d.worldSpeedKmh - 70) / 850);
        this.bloomPass.threshold = Math.max(
          0.26,
          this.baseBloomThreshold - Math.max(0, bloomScale - 1.0) * 0.16
        );
        this.bloomPass.strength =
          (this.baseBloomStrength + this.backfireFlashLevel * 0.58 + steamBloom + speedBloom) *
          bloomScale;
        this.bloomPass.radius = Math.min(
          1.25,
          this.baseBloomRadius * (0.76 + Math.min(1.6, bloomScale) * 0.3)
        );
      }
    }

    if (this.motionBlurPass) {
      const isEngineBay = cameraMode === 'ENGINE_BAY';
      const camFactor = cameraMode === 'CHASE' ? 0.85 : cameraMode === 'HOOD' ? 1.12 : 1.0;
      const speedBlur =
        isEngineBay || blurScale <= 0.015
          ? 0
          : Math.pow(Math.max(0, drive3d.worldSpeedKmh - 14) / 175, 1.15) *
            0.056 *
            camFactor *
            blurScale;
      const throttlePunchBlur =
        isEngineBay || blurScale <= 0.015
          ? 0
          : sim.isRunning && sim.throttle > 0.25 && sim.clutch < 0.4
          ? (sim.throttle - 0.25) * 0.014 * Math.min(1.5, blurScale)
          : 0;
      const driftBlur =
        isEngineBay || blurScale <= 0.015
          ? 0
          : Math.min(0.022, Math.max(0, Math.abs(drive3d.driftAngleDeg) - 5) * 0.00075) * blurScale;
      const shiftKickBlur =
        isEngineBay || blurScale <= 0.015
          ? 0
          : (Math.min(0.02, sim.shiftShock * 0.018) + this.backfireFlashLevel * 0.012) * blurScale;
      const targetBlur = Math.min(0.15, speedBlur + throttlePunchBlur + driftBlur + shiftKickBlur);

      const targetYawBlur =
        isEngineBay || blurScale <= 0.015
          ? 0
          : Math.max(
              -0.055,
              Math.min(0.055, (drive3d.yawRate * 0.018 + (drive3d.driftAngleDeg / 55) * 0.02) * blurScale)
            );

      this.blurStrengthSmoothed +=
        (targetBlur - this.blurStrengthSmoothed) * (1 - Math.exp(-12 * safePostDt));
      if (this.blurStrengthSmoothed < 0.00015 && targetBlur === 0) {
        this.blurStrengthSmoothed = 0;
      }

      this.yawBlurSmoothed +=
        (targetYawBlur - this.yawBlurSmoothed) * (1 - Math.exp(-12 * safePostDt));
      if (Math.abs(this.yawBlurSmoothed) < 0.00015 && targetYawBlur === 0) {
        this.yawBlurSmoothed = 0;
      }

      const chromaTarget =
        isEngineBay || blurScale <= 0.015
          ? 0
          : Math.min(
              0.0065,
              (Math.max(0, drive3d.worldSpeedKmh - 55) * 0.000022 + sim.shiftShock * 0.0022) *
                blurScale
            );
      this.motionBlurPass.enabled =
        this.blurStrengthSmoothed > 0.00015 ||
        Math.abs(this.yawBlurSmoothed) > 0.00015 ||
        chromaTarget > 0.00005;
      this.motionBlurPass.uniforms.uBlurStrength.value = this.blurStrengthSmoothed;
      this.motionBlurPass.uniforms.uYawBlur.value = this.yawBlurSmoothed;
      this.motionBlurPass.uniforms.uChroma.value = chromaTarget;
      const centerUniform = this.motionBlurPass.uniforms.uCenter.value as THREE.Vector2;
      const baseCenterY = cameraMode === 'CHASE' ? 0.42 : 0.47;
      centerUniform.set(0.5, Math.min(0.8, baseCenterY + this.lastDockFrac * 0.42));
    }

    if (!this.isSoftwareGl) {
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      const nowMs = performance.now();
      if (!this.swRenderBusy && nowMs - this.lastSwRenderMs >= 65) {
        this.swRenderBusy = true;
        this.lastSwRenderMs = nowMs;
        this.renderer.render(this.scene, this.camera);
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        const fence = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        if (fence) {
          gl.flush();
          const pollFence = () => {
            if (this.disposed) return;
            const res = gl.clientWaitSync(fence, 0, 0);
            if (res === gl.ALREADY_SIGNALED || res === gl.CONDITION_SATISFIED || res === gl.WAIT_FAILED) {
              gl.deleteSync(fence);
              this.swRenderBusy = false;
            } else {
              window.setTimeout(pollFence, 16);
            }
          };
          window.setTimeout(pollFence, 16);
        } else {
          this.swRenderBusy = false;
        }
      }
    }
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;

    window.removeEventListener('resize', this.onResizeBound);
    if (this.containerResizeObserver) {
      this.containerResizeObserver.disconnect();
      this.containerResizeObserver = null;
    }
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.onContextRestoredBound
    );

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    if (this.engineBayHandle) {
      this.engineBayHandle.geometries.forEach((g) => g.dispose());
      this.engineBayHandle.materials.forEach((m) => m.dispose());
      this.engineBayHandle.textures.forEach((t) => t.dispose());
      this.engineBayHandle = null;
    }

    this.clearInfiniteChunks();
    disposeWorldBag(this.worldBag);
    if (this.trafficPool) {
      this.trafficPool.dispose();
      this.trafficPool = null;
    }
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
    if (this.exhaustFlameMat) {
      this.exhaustFlameMat.dispose();
      this.exhaustFlameMat = null;
    }
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.motionBlurPass = null;
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
