import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getTrackData } from '../../engine/drive3dTrack';
import { getChassisProfile } from '../../engine/drive3dPhysics';
import {
  Drive3DCameraMode,
  Drive3DCameraSettings,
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
} from '../../types/simulator';
import { TRAFFIC_VEHICLE_COUNT } from '../../engine/drive3dTraffic';
import {
  EngineBayHandle,
  buildEngineBayAssembly,
  updateEngineBayPhysics,
} from './EngineBayBuilder';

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

function createAsphaltTexture(anisotropy: number, roadSurface: RoadSurface): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = roadSurface === 'SNOW' ? '#6e7b8b' : roadSurface === 'WET' ? '#1c2129' : '#262930';
  ctx.fillRect(0, 0, 512, 512);

  // Aggregate mineral speckle
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 199 + Math.floor(i / 7) * 13) % 512;
    const shade = roadSurface === 'SNOW' ? 140 + (i % 70) : 28 + (i % 42);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Snow patches if SNOW mode
  if (roadSurface === 'SNOW') {
    ctx.fillStyle = 'rgba(235, 244, 255, 0.36)';
    ctx.fillRect(0, 0, 120, 512);
    ctx.fillRect(392, 0, 120, 512);
    ctx.fillStyle = 'rgba(226, 238, 250, 0.22)';
    ctx.fillRect(216, 0, 80, 512);
  }

  // Left & Right white road edge lines
  ctx.fillStyle = 'rgba(238, 242, 246, 0.85)';
  ctx.fillRect(20, 0, 10, 512);
  ctx.fillRect(482, 0, 10, 512);

  // Center dashed yellow/white highway divider
  ctx.fillStyle = roadSurface === 'SNOW' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(250, 204, 21, 0.9)';
  ctx.fillRect(251, 32, 10, 196);
  ctx.fillRect(251, 288, 10, 196);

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
  private lampBulbs: THREE.MeshStandardMaterial[] = [];

  // Traffic 3D Vehicle Pool
  private trafficGroup: THREE.Group;
  private trafficEntries: {
    root: THREE.Group;
    bodyMat: THREE.MeshPhysicalMaterial;
    colorCached: number;
    wheels: THREE.Mesh[];
    headMat: THREE.MeshStandardMaterial;
    tailMat: THREE.MeshStandardMaterial;
  }[] = [];

  // Vehicle & Openable Hood / Engine Bay / Wipers hierarchy
  private carRoot: THREE.Group;
  private chassisGroup: THREE.Group;
  private exteriorShellGroup: THREE.Group;
  private hoodViewGroup: THREE.Group;
  private hoodPivot!: THREE.Group;
  private hoodStrutL!: THREE.Mesh;
  private hoodStrutR!: THREE.Mesh;
  private hoodOpenFrac = 0;
  private engineBayHandle: EngineBayHandle | null = null;
  private wiperLeftPivot!: THREE.Group;
  private wiperRightPivot!: THREE.Group;

  // 4-Corner Wheel Assemblies (FL=0, FR=1, RL=2, RR=3)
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

  constructor(
    container: HTMLElement,
    initialVariant: EngineVariant,
    roadSurface: RoadSurface,
    timeOfDay: Drive3DTimeOfDay,
    onContextStatusChange?: (lost: boolean) => void
  ) {
    this.container = container;
    this.profile = getChassisProfile(initialVariant);
    this.roadSurfaceCached = roadSurface;
    this.timeOfDayCached = timeOfDay;
    this.onContextStatusChange = onContextStatusChange;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

    // Procedural Atmospheric Sky Dome (2300m radius for sweeping long-distance horizon)
    const skyGeo = new THREE.SphereGeometry(2300, 24, 16);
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

    // Far render distance 2600m + crisp open-windshield FOV
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 2600);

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

    // Build World + Track
    this.buildWorldAndTrack(roadSurface);

    // Build Vehicle & Open Hood Hierarchy
    this.carRoot = new THREE.Group();
    this.chassisGroup = new THREE.Group();
    this.exteriorShellGroup = new THREE.Group();
    this.hoodViewGroup = new THREE.Group();
    this.chassisGroup.add(this.exteriorShellGroup, this.hoodViewGroup);
    this.carRoot.add(this.chassisGroup);
    this.scene.add(this.carRoot);

    this.rebuildVehicle(initialVariant);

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
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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

    // Update asphalt PBR & texture for Dry/Wet/Snow
    const newRoadTex = createAsphaltTexture(this.anisotropy, roadSurface);
    newRoadTex.repeat.set(1, 310);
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
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 0.05));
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
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 2.0));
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
      this.lampBulbs.forEach((m) => (m.emissiveIntensity = 3.2));
    }
  }

  private buildWorldAndTrack(roadSurface: RoadSurface) {
    const track = getTrackData();
    const samples = track.samples;
    const n = samples.length;

    // 1. Wide surrounding terrain plane (grass / snow countryside extending to horizon fog)
    const groundGeo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMat = new THREE.MeshStandardMaterial({
      color: roadSurface === 'SNOW' ? 0xcfdbe6 : 0x2f4b2c,
      roughness: 0.94,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    groundMesh.position.set(180, -0.35, -120);
    groundMesh.receiveShadow = true;
    this.scene.add(groundMesh);
    this.disposableGeometries.push(groundGeo);
    this.disposableMaterials.push(this.groundMat);

    // 2. Continuous Asphalt Ribbon Geometry (closed loop)
    const roadVerts: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const curbVerts: number[] = [];
    const curbUvs: number[] = [];
    const curbIndices: number[] = [];

    const shoulderVerts: number[] = [];
    const shoulderIndices: number[] = [];

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const vCoord = i / n;
      const hw = s.halfWidth;
      const cw = s.curbWidth;
      const sw = s.barrierHalfWidth + 0.6;

      // Road asphalt vertices (left, right)
      roadVerts.push(
        s.x - s.nx * hw,
        s.y + 0.02,
        s.z - s.nz * hw,
        s.x + s.nx * hw,
        s.y + 0.02,
        s.z + s.nz * hw
      );
      roadUvs.push(0, vCoord, 1, vCoord);

      // Left & Right Curbs (4 verts per slice)
      curbVerts.push(
        s.x - s.nx * (hw + cw),
        s.y + 0.04,
        s.z - s.nz * (hw + cw),
        s.x - s.nx * hw,
        s.y + 0.025,
        s.z - s.nz * hw,
        s.x + s.nx * hw,
        s.y + 0.025,
        s.z + s.nz * hw,
        s.x + s.nx * (hw + cw),
        s.y + 0.04,
        s.z + s.nz * (hw + cw)
      );
      curbUvs.push(0, vCoord * 240, 1, vCoord * 240, 0, vCoord * 240, 1, vCoord * 240);

      // Runoff grass/gravel apron sloping down smoothly to terrain
      shoulderVerts.push(
        s.x - s.nx * sw,
        s.y - 0.12,
        s.z - s.nz * sw,
        s.x - s.nx * (hw + cw),
        s.y + 0.02,
        s.z - s.nz * (hw + cw),
        s.x + s.nx * (hw + cw),
        s.y + 0.02,
        s.z + s.nz * (hw + cw),
        s.x + s.nx * sw,
        s.y - 0.12,
        s.z + s.nz * sw
      );

      if (i < n) {
        const b2 = i * 2;
        roadIndices.push(b2, b2 + 1, b2 + 2, b2 + 1, b2 + 3, b2 + 2);

        const b4 = i * 4;
        // Left curb
        curbIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
        // Right curb
        curbIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);

        // Left & Right apron
        shoulderIndices.push(b4, b4 + 1, b4 + 4, b4 + 1, b4 + 5, b4 + 4);
        shoulderIndices.push(b4 + 2, b4 + 3, b4 + 6, b4 + 3, b4 + 7, b4 + 6);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();

    const roadTex = createAsphaltTexture(this.anisotropy, roadSurface);
    roadTex.repeat.set(1, 310);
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
    this.scene.add(roadMesh);
    this.disposableGeometries.push(roadGeo);
    this.disposableMaterials.push(this.roadMat);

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
    this.scene.add(curbMesh);
    this.disposableGeometries.push(curbGeo);
    this.disposableMaterials.push(curbMat);
    this.disposableTextures.push(curbTex);

    // Apron shoulders
    const shoulderGeo = new THREE.BufferGeometry();
    shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
    shoulderGeo.setIndex(shoulderIndices);
    shoulderGeo.computeVertexNormals();
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x3b4a36, roughness: 0.92 });
    const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
    shoulderMesh.receiveShadow = true;
    this.scene.add(shoulderMesh);
    this.disposableGeometries.push(shoulderGeo);
    this.disposableMaterials.push(shoulderMat);

    // 3. Armco Steel Guardrails (Instanced panels + posts along both sides)
    const railStep = 3;
    const railCount = Math.floor(n / railStep) * 2;
    const railGeo = new THREE.BoxGeometry(0.16, 0.34, 4.2);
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
        const bx = s.x + s.nx * (s.barrierHalfWidth * side);
        const bz = s.z + s.nz * (s.barrierHalfWidth * side);
        dummy.position.set(bx, s.y + 0.56, bz);
        dummy.rotation.set(0, headingYaw, 0);
        dummy.updateMatrix();
        railInst.setMatrixAt(rIdx, dummy.matrix);

        dummy.position.set(bx, s.y + 0.36, bz);
        dummy.updateMatrix();
        postInst.setMatrixAt(rIdx, dummy.matrix);
        rIdx++;
      }
    }
    railInst.computeBoundingSphere();
    postInst.computeBoundingSphere();
    this.scene.add(railInst, postInst);
    this.disposableGeometries.push(railGeo, postGeo);
    this.disposableMaterials.push(railMat, postMat);

    // 4. Start / Finish Overhead Gantry Arch (at sample 4)
    const startS = samples[4];
    const startYaw = Math.atan2(-startS.tx, -startS.tz);
    const gantry = new THREE.Group();
    gantry.position.set(startS.x, startS.y, startS.z);
    gantry.rotation.y = startYaw;
    const pillarGeo = new THREE.BoxGeometry(0.45, 5.8, 0.45);
    const gantryMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.38,
    });
    const pLeft = new THREE.Mesh(pillarGeo, gantryMat);
    pLeft.position.set(-8.6, 2.9, 0);
    const pRight = new THREE.Mesh(pillarGeo, gantryMat);
    pRight.position.set(8.6, 2.9, 0);
    const crossBeamGeo = new THREE.BoxGeometry(17.8, 1.1, 0.7);
    const crossBeam = new THREE.Mesh(crossBeamGeo, gantryMat);
    crossBeam.position.set(0, 5.4, 0);
    const bannerGeo = new THREE.BoxGeometry(11.5, 0.72, 0.76);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 5.4, 0);
    gantry.add(pLeft, pRight, crossBeam, banner);
    this.scene.add(gantry);
    this.disposableGeometries.push(pillarGeo, crossBeamGeo, bannerGeo);
    this.disposableMaterials.push(gantryMat, bannerMat);

    // 5. Trackside Street Lamps (every ~28 samples)
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffd28a,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    this.lampBulbs.push(lampMat);
    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8);
    const lampHeadGeo = new THREE.BoxGeometry(1.1, 0.16, 0.38);
    const lampBulbGeo = new THREE.BoxGeometry(0.85, 0.1, 0.28);

    for (let i = 10; i < n; i += 24) {
      const s = samples[i];
      const side = (i / 24) % 2 === 0 ? 1 : -1;
      const lx = s.x + s.nx * (s.barrierHalfWidth + 0.9) * side;
      const lz = s.z + s.nz * (s.barrierHalfWidth + 0.9) * side;
      const pole = new THREE.Group();
      pole.position.set(lx, s.y, lz);
      pole.rotation.y = Math.atan2(-s.tx, -s.tz) + (side > 0 ? 0 : Math.PI);

      const post = new THREE.Mesh(lampPoleGeo, postMat);
      post.position.y = 3.1;
      const arm = new THREE.Mesh(lampHeadGeo, gantryMat);
      arm.position.set(-0.55, 6.15, 0);
      const bulb = new THREE.Mesh(lampBulbGeo, lampMat);
      bulb.position.set(-0.65, 6.06, 0);
      pole.add(post, arm, bulb);
      this.scene.add(pole);
    }
    this.disposableGeometries.push(lampPoleGeo, lampHeadGeo, lampBulbGeo);
    this.disposableMaterials.push(lampMat);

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
      const side = tPlaced % 2 === 0 ? 1 : -1;
      const lateral = (s.barrierHalfWidth + 6.5 + ((i * 17) % 34)) * side;
      const tx = s.x + s.nx * lateral;
      const tz = s.z + s.nz * lateral;
      // Ensure not overlapping another loop section (keep minimum clearance)
      const scale = 0.82 + ((i * 29) % 38) / 100;
      dummy.position.set(tx, Math.max(-0.35, s.y - 0.2), tz);
      dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale * (0.9 + ((i * 7) % 25) / 100), scale);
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
    this.scene.add(trunkInst, canopyInst);
    this.disposableGeometries.push(trunkGeo, canopyGeo);
    this.disposableMaterials.push(trunkMat, canopyMat);

    // Distant Perimeter Hills/Mountains (2 layered rings for sweeping alpine depth)
    const hillGeo = new THREE.ConeGeometry(165, 110, 7);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x2f4354,
      roughness: 0.94,
      flatShading: true,
    });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rad = 980 + (i % 3) * 180;
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(180 + Math.cos(ang) * rad, 45, -120 + Math.sin(ang) * rad);
      hill.scale.set(1.3 + (i % 3) * 0.4, 0.95 + (i % 4) * 0.35, 1.2);
      hill.rotation.y = ang;
      this.scene.add(hill);
    }
    this.disposableGeometries.push(hillGeo);
    this.disposableMaterials.push(hillMat);

    // Reflective Centerline Cat's-Eye Highway Studs (glow crisply at Dusk/Night)
    const studStep = 4;
    const studCount = Math.floor(n / studStep);
    const studGeo = new THREE.BoxGeometry(0.14, 0.035, 0.22);
    const studMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.65,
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
    this.scene.add(studInst);
    this.disposableGeometries.push(studGeo);
    this.disposableMaterials.push(studMat);
  }

  private buildTrafficPool() {
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.12,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.8 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.22 });
    this.disposableMaterials.push(winMat, darkMat, rimMat);

    const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16);
    wGeo.rotateZ(Math.PI / 2);

    // Sculpted sloped sedan profile extruded smoothly along X
    const profileShape = new THREE.Shape();
    profileShape.moveTo(-2.25, 0.22);
    profileShape.lineTo(2.22, 0.22);
    profileShape.lineTo(2.26, 0.76);
    profileShape.lineTo(1.66, 0.86);
    profileShape.lineTo(1.04, 1.36);
    profileShape.lineTo(-0.46, 1.38);
    profileShape.lineTo(-1.18, 0.92);
    profileShape.lineTo(-2.14, 0.76);
    profileShape.lineTo(-2.25, 0.45);
    profileShape.closePath();

    const sculptedBodyGeo = new THREE.ExtrudeGeometry(profileShape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    sculptedBodyGeo.translate(0, 0, -0.86);
    sculptedBodyGeo.rotateY(-Math.PI / 2); // +X side profile -> -Z forward nose

    const glassShape = new THREE.Shape();
    glassShape.moveTo(1.58, 0.88);
    glassShape.lineTo(1.0, 1.31);
    glassShape.lineTo(-0.44, 1.33);
    glassShape.lineTo(-1.12, 0.93);
    glassShape.closePath();
    const sculptedGlassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 1.56,
      bevelEnabled: false,
    });
    sculptedGlassGeo.translate(0, 0, -0.78);
    sculptedGlassGeo.rotateY(-Math.PI / 2);

    this.disposableGeometries.push(wGeo, sculptedBodyGeo, sculptedGlassGeo);

    for (let i = 0; i < TRAFFIC_VEHICLE_COUNT; i++) {
      const root = new THREE.Group();
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        metalness: 0.45,
        roughness: 0.24,
        clearcoat: 0.95,
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xfff3d1,
        emissiveIntensity: 1.8,
        roughness: 0.15,
      });
      const tailMat = new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        emissive: 0xef4444,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      this.disposableMaterials.push(bodyMat, headMat, tailMat);

      const shell = new THREE.Mesh(sculptedBodyGeo, bodyMat);
      shell.castShadow = true;
      shell.receiveShadow = true;
      const glass = new THREE.Mesh(sculptedGlassGeo, winMat);

      const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.08), darkMat);
      grille.position.set(0, 0.5, -2.26);

      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headMat);
      hlL.position.set(-0.62, 0.64, -2.26);
      const hlR = hlL.clone();
      hlR.position.x = 0.62;

      const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), tailMat);
      tlL.position.set(-0.62, 0.72, 2.26);
      const tlR = tlL.clone();
      tlR.position.x = 0.62;

      const wheels: THREE.Mesh[] = [];
      const wCoords: [number, number][] = [
        [-0.86, -1.35],
        [0.86, -1.35],
        [-0.86, 1.35],
        [0.86, 1.35],
      ];
      for (const [wx, wz] of wCoords) {
        const wm = new THREE.Mesh(wGeo, darkMat);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 12), rimMat);
        hub.rotation.z = Math.PI / 2;
        wm.add(hub);
        wm.position.set(wx, 0.34, wz);
        wheels.push(wm);
        root.add(wm);
      }

      root.add(shell, glass, grille, hlL, hlR, tlL, tlR);
      this.trafficGroup.add(root);
      this.trafficEntries.push({
        root,
        bodyMat,
        colorCached: 0xe2e8f0,
        wheels,
        headMat,
        tailMat,
      });
    }
  }

  public rebuildVehicle(variant: EngineVariant) {
    this.profile = getChassisProfile(variant);
    const p = this.profile;

    // Clean up previous engine bay GPU resources before clearing
    if (this.engineBayHandle) {
      this.chassisGroup.remove(this.engineBayHandle.bayGroup);
      this.engineBayHandle.geometries.forEach((g) => g.dispose());
      this.engineBayHandle.materials.forEach((m) => m.dispose());
      this.engineBayHandle.textures.forEach((t) => t.dispose());
      this.engineBayHandle = null;
    }

    // Clear previous vehicle / hood / wheels
    this.exteriorShellGroup.clear();
    this.hoodViewGroup.clear();
    this.wheelSteerPivots.forEach((w) => this.carRoot.remove(w));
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

    // =========================================================
    // 1. MULTI-PART EXTERIOR CAR BODY (Recessed Front Engine Bay)
    // =========================================================
    const L = p.bodyLengthM;
    const W = p.bodyWidthM;
    const H = p.bodyHeightM;
    const groundClear = p.isTruck ? 0.38 : 0.22;
    const cowlZ = -0.96;

    // Cabin + Rear Lower Body Tub (behind engine firewall)
    const rearTubLen = L * 0.5 - (-cowlZ);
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

    // Greenhouse Cabin Roof & Rear Deck (or Truck Bed)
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
    const wR = p.wheelRadiusM;
    const wW = p.wheelWidthM;

    const tireGeo = new THREE.CylinderGeometry(wR, wR, wW, 24);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wR * 0.68, wR * 0.68, wW + 0.015, 16);
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(wW + 0.025, wR * 1.18, 0.055);
    const discGeo = new THREE.CylinderGeometry(wR * 0.54, wR * 0.54, 0.035, 16);
    discGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.86 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.28 });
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

    // Pivot hinged cleanly at windshield cowl so +rotation.x swings front edge (-Z) up!
    this.hoodPivot = new THREE.Group();
    this.hoodPivot.position.set(0, hoodHingeY, hoodHingeZ);
    this.hoodViewGroup.add(this.hoodPivot);

    const hoodGeo = new THREE.BoxGeometry(W * 0.9, 0.055, hoodLen);
    const hoodMesh = new THREE.Mesh(hoodGeo, paintMat);
    hoodMesh.position.set(0, -0.025, -hoodLen * 0.5);
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    this.hoodPivot.add(hoodMesh);

    // Under-hood black thermal sound-deadening pad visible when open
    const underPad = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.78, 0.016, hoodLen * 0.84),
      darkTrimMat
    );
    underPad.position.set(0, -0.056, -hoodLen * 0.5);
    this.hoodPivot.add(underPad);

    // Subtle fender shoulder bevel ridges attached to hood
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

    // Build Car-Specific Under-Hood Engine Bay Assembly (I4 / I6 / V8 / V6TT / Boxer / Rotary)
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
    hoodOpen = false
  ) {
    if (this.disposed) return;

    this.updateAtmosphere(timeOfDay, roadSurface);

    // Keep sky dome centered on camera/car so horizon is infinite in every direction
    this.skyDome.position.set(drive3d.x, drive3d.y, drive3d.z);

    // 1. Update Car Root & Suspended Chassis Pitch / Roll / Heave
    this.carRoot.position.set(drive3d.x, drive3d.y, drive3d.z);
    this.carRoot.rotation.set(0, drive3d.yaw, 0);

    this.chassisGroup.position.set(0, drive3d.heaveM, 0);
    // Outward 4-wheel suspension roll (+rollRad lowers outside -X / raises inside +X on right turns)
    this.chassisGroup.rotation.set(drive3d.pitchRad, 0, drive3d.rollRad);

    // Animate Openable Hood & Twin Gas Struts + Live Engine Bay Physics
    const targetHoodOpen = hoodOpen ? 1 : 0;
    const safeHoodDt = Math.max(0.001, Math.min(0.05, dt));
    this.hoodOpenFrac += (targetHoodOpen - this.hoodOpenFrac) * (1 - Math.exp(-8.5 * safeHoodDt));
    if (this.hoodOpenFrac < 0.002 && targetHoodOpen === 0) this.hoodOpenFrac = 0;
    if (this.hoodPivot) {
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
        cameraMode === 'ENGINE_BAY' || this.hoodOpenFrac > 0.03;
      if (this.engineBayHandle.bayGroup.visible) {
        updateEngineBayPhysics(this.engineBayHandle, sim, drive3d, dt);
      }
    }

    void speedUnit;

    // Sync Traffic Vehicle Meshes
    this.trafficGroup.visible = trafficEnabled && Boolean(trafficVehicles && trafficVehicles.length > 0);
    if (this.trafficGroup.visible && trafficVehicles) {
      const darkLights = timeOfDay !== 'DAY';
      for (let i = 0; i < this.trafficEntries.length; i++) {
        const entry = this.trafficEntries[i];
        const tv = trafficVehicles[i];
        if (!tv) {
          entry.root.visible = false;
          continue;
        }
        entry.root.visible = true;
        entry.root.position.set(tv.x, tv.y, tv.z);
        entry.root.rotation.set(0, tv.yaw, 0);
        entry.root.scale.set(
          tv.widthM / 1.78,
          tv.heightM / 1.44,
          tv.lengthM / 4.55
        );
        if (entry.colorCached !== tv.colorHex) {
          entry.bodyMat.color.setHex(tv.colorHex);
          entry.colorCached = tv.colorHex;
        }
        entry.headMat.emissiveIntensity = darkLights ? 3.2 : 1.1;
        entry.tailMat.emissiveIntensity = tv.braking ? 3.4 : darkLights ? 1.5 : 0.45;
        for (let wi = 0; wi < entry.wheels.length; wi++) {
          entry.wheels[wi].rotation.x = -tv.wheelSpinRad;
        }
      }
    }

    // Sun shadow follows car tightly
    this.sunLight.target.position.set(drive3d.x, drive3d.y, drive3d.z);
    if (timeOfDay === 'DAY') {
      this.sunLight.position.set(drive3d.x + 80, drive3d.y + 120, drive3d.z + 60);
    } else if (timeOfDay === 'DUSK') {
      this.sunLight.position.set(drive3d.x - 110, drive3d.y + 32, drive3d.z - 70);
    } else {
      this.sunLight.position.set(drive3d.x + 40, drive3d.y + 85, drive3d.z - 55);
    }

    // 2. Articulate 4 Wheels (Steering on FL/FR, Wheel Spin, Suspension Vertical Travel)
    for (let i = 0; i < 4; i++) {
      const steerPivot = this.wheelSteerPivots[i];
      const spinGroup = this.wheelSpinGroups[i];
      const basePos = this.wheelBasePositions[i];
      if (!steerPivot || !spinGroup || !basePos) continue;

      steerPivot.position.y = basePos.y + drive3d.wheelCompressionM[i];
      if (i < 2) {
        // Left turn = steerAngleRad < 0 -> front wheel rotation.y = -steerAngleRad
        steerPivot.rotation.y = -drive3d.steerAngleRad;
      }
      // Forward spin around wheel X axle (forward -Z means wheel top rolls forward -> negative X rotation)
      spinGroup.rotation.x = -drive3d.wheelSpinRad;
    }

    // 3. Wipers sweep automatically on WET or SNOW when IGN ON
    const isIgnOn = sim.ignition === 'ON' || sim.ignition === 'START';
    if (roadSurface !== 'DRY' && isIgnOn) {
      this.wiperPhase = (this.wiperPhase + dt * (roadSurface === 'WET' ? 3.8 : 2.6)) % (Math.PI * 2);
      const wipeAngle = (Math.sin(this.wiperPhase) * 0.5 + 0.5) * 1.12;
      this.wiperLeftPivot.rotation.z = wipeAngle;
      this.wiperRightPivot.rotation.z = wipeAngle;
    } else {
      this.wiperLeftPivot.rotation.z = 0;
      this.wiperRightPivot.rotation.z = 0;
    }

    // 5. Working Headlights, High Beams, Brake Lights, Reverse Lights & Turn Signals
    const lowLit = sim.headlightMode === 'LOW' || (sim.headlightMode === 'AUTO' && isIgnOn);
    const highLit = lowLit && isIgnOn && sim.highBeam;
    const parkLit = sim.headlightMode === 'PARK' || lowLit;
    const beamIntensity = highLit ? 95 : lowLit ? 55 : parkLit ? 14 : 0;
    const beamDist = highLit ? 190 : 120;
    this.headlightSpotL.intensity = beamIntensity;
    this.headlightSpotR.intensity = beamIntensity;
    this.headlightSpotL.distance = beamDist;
    this.headlightSpotR.distance = beamDist;
    this.headlightSpotL.angle = highLit ? Math.PI / 4.2 : Math.PI / 5.5;
    this.headlightSpotR.angle = highLit ? Math.PI / 4.2 : Math.PI / 5.5;
    this.headlightLensMat.emissiveIntensity = highLit ? 3.2 : lowLit ? 2.2 : parkLit ? 0.9 : 0.05;

    const brakingNow = sim.brake > 0.08 || sim.brakeHold || sim.parkingBrake;
    this.brakeLightMat.emissiveIntensity = brakingNow ? 2.6 : parkLit ? 0.8 : 0.05;
    this.reverseLightMat.emissiveIntensity = isIgnOn && sim.gearSelector === 'R' ? 2.2 : 0;
    this.turnLeftMat.emissiveIntensity =
      sim.flasherPhaseOn && (sim.hazardOn || (isIgnOn && sim.turnSignal === 'LEFT')) ? 2.6 : 0;
    this.turnRightMat.emissiveIntensity =
      sim.flasherPhaseOn && (sim.hazardOn || (isIgnOn && sim.turnSignal === 'RIGHT')) ? 2.6 : 0;

    // 6. Tire Smoke / Wet Spray / Snow Particle Emitter & Simulation
    if (drive3d.tireSquealLevel > 0.14 || sim.tireSmokeAmount > 0.12) {
      const spawnProb = Math.min(1, (drive3d.tireSquealLevel + sim.tireSmokeAmount) * 0.75);
      if (Math.random() < spawnProb) {
        const isRearSpin = sim.wheelSlipRatio > 0.08 || drive3d.rearOversteerRatio > drive3d.frontUndersteerRatio;
        const startIdx = isRearSpin ? 2 : 0;
        const corner = this.wheelBasePositions[startIdx + (Math.random() > 0.5 ? 1 : 0)];
        if (corner) {
          _v1.copy(corner);
          _v1.y = 0.18;
          this.carRoot.localToWorld(_v1);
          const p = this.smokePool[this.smokeCursor];
          this.smokeCursor = (this.smokeCursor + 1) % SMOKE_POOL_SIZE;
          p.x = _v1.x + (Math.random() - 0.5) * 0.25;
          p.y = _v1.y;
          p.z = _v1.z + (Math.random() - 0.5) * 0.25;
          p.vx = (Math.random() - 0.5) * 1.4;
          p.vy = 0.8 + Math.random() * 1.1;
          p.vz = (Math.random() - 0.5) * 1.4;
          p.life = 0.001;
          p.maxLife = 0.55 + Math.random() * 0.45;
          p.scale = 0.35;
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

    // 7. Camera Rig (CABIN="Dash" / HOOD / CHASE) with live user-adjustable Drive3DCameraSettings
    const p = this.profile;
    const groundClear = p.isTruck ? 0.38 : 0.22;
    const camCfg = cameraSettings ?? {
      fovOffset: 0,
      seatZOffset: 0,
      seatYOffset: 0,
      lookPitchDeg: 0,
      chaseDistScale: 1,
    };

    if (cameraMode === 'CABIN') {
      this.exteriorShellGroup.visible = false;
      this.hoodViewGroup.visible = true;

      const aspect = Math.max(0.45, this.camera.aspect || 1.6);
      const isNarrow = aspect < 1.15;
      const camX = (p.isRhd ? 1 : -1) * 0.14;
      const camY = groundClear + (p.isTruck ? 1.16 : 0.94) + camCfg.seatYOffset;
      const camZ = -0.14 + camCfg.seatZOffset;

      _v1.set(camX, camY, camZ);
      this.chassisGroup.localToWorld(_v1);
      this.camera.position.copy(_v1);

      // Level horizon open windshield view placing painted hood sliver right above the 2D bottom dash deck
      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 26;
      const lookYawOffset = Math.max(-0.22, Math.min(0.22, drive3d.driftAngleDeg * 0.005));
      _v2.set(
        camX + Math.sin(lookYawOffset) * 26,
        camY - (isNarrow ? 1.15 : 1.65) + pitchOffsetY,
        -26
      );
      this.chassisGroup.localToWorld(_v2);
      this.camera.lookAt(_v2);

      const narrowFovBoost = isNarrow ? Math.min(18, (1.15 - aspect) * 24) : 0;
      const baseFov = 68 + narrowFovBoost + camCfg.fovOffset;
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

      _v1.set(0, groundClear + p.bodyHeightM * 0.52 + camCfg.seatYOffset * 0.5, -0.78);
      this.chassisGroup.localToWorld(_v1);
      this.camera.position.copy(_v1);

      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 28;
      _v2.set(0, groundClear + p.bodyHeightM * 0.36 + pitchOffsetY, -28);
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
      // ENGINE BAY INSPECTION CAMERA: Orbit smoothly around the front engine bay & radiator fans
      this.exteriorShellGroup.visible = true;
      this.hoodViewGroup.visible = true;

      const bayCenterZ = -0.96 - p.bodyLengthM * 0.18;
      const bayCenterY = groundClear + p.bodyHeightM * 0.28;
      _v2.set(0, bayCenterY, bayCenterZ);
      this.chassisGroup.localToWorld(_v2);

      const cosP = Math.cos(this.bayOrbitPitch);
      const sinP = Math.sin(this.bayOrbitPitch);
      const localCamX = Math.sin(this.bayOrbitYaw) * cosP * this.bayZoomDist;
      const localCamY = bayCenterY + sinP * this.bayZoomDist;
      const localCamZ = bayCenterZ - Math.cos(this.bayOrbitYaw) * cosP * this.bayZoomDist;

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
      // CHASE CAM: shows full exterior body + wheels + outward body roll + lights
      this.exteriorShellGroup.visible = true;
      this.hoodViewGroup.visible = true;

      const camDist = (p.isTruck ? 6.8 : 5.6) * camCfg.chaseDistScale;
      const camHeight = (p.isTruck ? 2.6 : 1.95) + camCfg.seatYOffset * 2.5;
      _v1.set(0, camHeight, camDist);
      this.carRoot.localToWorld(_v1);

      const pitchOffsetY = Math.tan((camCfg.lookPitchDeg * Math.PI) / 180) * 8;
      _v2.set(0, (p.isTruck ? 1.3 : 0.92) + pitchOffsetY, -6);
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

    if (!this.isSoftwareGl) {
      this.renderer.render(this.scene, this.camera);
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

    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
