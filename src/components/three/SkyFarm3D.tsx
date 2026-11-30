import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  applyStudioEnvironment,
  createContactShadowTexture,
  createMonochromeRenderer,
  createPacedRenderLoop,
  disposeSceneObjects,
  isSoftwareWebGL,
} from '@/src/lib/threeUtils';

export type SkyFarmSectorId = 'A' | 'B' | 'C' | 'D';
export type SkyFarmCameraPreset = 'overview' | 'drone' | 'crop' | 'station';
export type DroneFlightPhase =
  | 'Landed on Pad'
  | 'Taking Off'
  | 'Flying to Sector'
  | 'Hover & Image Capture'
  | 'Transmitting to Raspberry Pi'
  | 'Returning to Pad'
  | 'Paused';

export interface CropSectorTarget {
  id: SkyFarmSectorId;
  title: string;
  crop: string;
  x: number;
  z: number;
}

export const CROP_SECTORS: CropSectorTarget[] = [
  { id: 'A', title: 'Sector A', crop: 'Tomato Terrace', x: -1.8, z: -2.0 },
  { id: 'B', title: 'Sector B', crop: 'Pepper Ridge', x: 2.6, z: -2.0 },
  { id: 'C', title: 'Sector C', crop: 'Paddy Basin', x: -1.6, z: 1.8 },
  { id: 'D', title: 'Sector D', crop: 'Wheat Slope', x: 2.8, z: 1.8 },
];

export interface DroneTelemetrySnapshot {
  phase: DroneFlightPhase;
  altitudeM: number;
  speedMs: number;
  rotorPct: number;
  captureFlash: boolean;
}

interface SkyFarm3DProps {
  activeSectorId: SkyFarmSectorId;
  droneRunning: boolean;
  returnHomeSignal: number;
  captureSignal: number;
  resetSignal: number;
  cameraPreset: SkyFarmCameraPreset;
  onSelectSector: (id: SkyFarmSectorId) => void;
  onSelectStation: () => void;
  onTelemetry: (snap: DroneTelemetrySnapshot) => void;
  onCaptureComplete?: (sectorId: SkyFarmSectorId) => void;
}

interface ProjectedPin {
  id: string;
  label: string;
  x: number;
  y: number;
  visible: boolean;
  active?: boolean;
}

const PAD_POS = new THREE.Vector3(-5.6, 0.14, 3.2);
const STATION_POS = new THREE.Vector3(-5.6, 0.0, 0.4);
const _proj = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _pStart = new THREE.Vector3();
const _pEnd = new THREE.Vector3();
const _pMid = new THREE.Vector3();

function createHelipadTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Helipad "H"
    ctx.fillStyle = '#f4f4f5';
    ctx.fillRect(size * 0.34, size * 0.28, size * 0.07, size * 0.44);
    ctx.fillRect(size * 0.59, size * 0.28, size * 0.07, size * 0.44);
    ctx.fillRect(size * 0.34, size * 0.465, size * 0.32, size * 0.07);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAD 01', size / 2, size * 0.88);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function createFieldSoilTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c0c0e';
    ctx.fillRect(0, 0, size, size);

    // Subtle furrow striations
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, y, size, 8);
    }

    // Subtle metric survey grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const step = size / 16;
    for (let i = 0; i <= 16; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildMonitoringStationWithRaspberryPi(softwareGl: boolean): {
  group: THREE.Group;
  anemometer: THREE.Group;
  rpiLedMat: THREE.MeshBasicMaterial;
  rpiWorldAnchor: THREE.Vector3;
  hitProxy: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.copy(STATION_POS);

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1d,
    roughness: 0.55,
    metalness: 0.65,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    roughness: 0.25,
    metalness: 0.88,
  });
  const pcbMat = new THREE.MeshStandardMaterial({
    color: 0x26262a,
    roughness: 0.48,
    metalness: 0.35,
  });

  // Base platform plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 1.4), darkMat);
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  plinth.castShadow = !softwareGl;
  group.add(plinth);

  // Weather/telemetry mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.25, 14), alloyMat);
  mast.position.set(-0.45, 1.2, -0.3);
  mast.castShadow = !softwareGl;
  group.add(mast);

  // Solar panel wing
  const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.56), darkMat);
  solarPanel.position.set(-0.45, 1.55, -0.05);
  solarPanel.rotation.x = 0.52;
  solarPanel.castShadow = !softwareGl;
  group.add(solarPanel);

  const solarFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(solarPanel.geometry),
    new THREE.LineBasicMaterial({ color: 0xd4d4d8 })
  );
  solarPanel.add(solarFrame);

  // Rotating anemometer
  const anemometer = new THREE.Group();
  anemometer.position.set(-0.45, 2.38, -0.3);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.015), alloyMat);
    arm.position.set(Math.cos(ang) * 0.16, 0, Math.sin(ang) * 0.16);
    arm.rotation.y = -ang;
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), alloyMat);
    cup.position.set(Math.cos(ang) * 0.32, 0, Math.sin(ang) * 0.32);
    anemometer.add(arm, cup);
  }
  group.add(anemometer);

  //Telemetry receiver dish
  const dish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.08, 0.14, 20, 1, true),
    alloyMat
  );
  dish.position.set(-0.22, 1.95, -0.2);
  dish.rotation.z = -Math.PI * 0.25;
  dish.rotation.x = Math.PI * 0.25;
  group.add(dish);

  // Sculpted Raspberry Pi Compute Hardware Pedestal (Front of Station)
  const rpiStand = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.58), darkMat);
  rpiStand.position.set(0.28, 0.48, 0.18);
  rpiStand.castShadow = !softwareGl;
  group.add(rpiStand);

  const rpiBoardGroup = new THREE.Group();
  rpiBoardGroup.position.set(0.28, 0.88, 0.18);
  rpiBoardGroup.rotation.x = 0.26;
  group.add(rpiBoardGroup);

  // 1. PCB Board
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.44), pcbMat);
  pcb.castShadow = !softwareGl;
  rpiBoardGroup.add(pcb);

  const pcbEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(pcb.geometry),
    new THREE.LineBasicMaterial({ color: 0xe4e4e7 })
  );
  pcb.add(pcbEdges);

  // 2. Broadcom SoC Heatsink + Fin Array
  const socBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.22), alloyMat);
  socBase.position.set(-0.04, 0.04, 0.02);
  rpiBoardGroup.add(socBase);
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.018), alloyMat);
    fin.position.set(-0.04, 0.08, 0.02 + f * 0.042);
    rpiBoardGroup.add(fin);
  }

  // 3. 40-pin GPIO Header Array
  const gpioBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.06), darkMat);
  gpioBase.position.set(-0.05, 0.04, -0.15);
  rpiBoardGroup.add(gpioBase);
  const pinMat = alloyMat;
  for (let p = 0; p < 10; p++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.05, 0.015), pinMat);
    pin.position.set(-0.23 + p * 0.04, 0.07, -0.15);
    rpiBoardGroup.add(pin);
  }

  // 4. Ethernet & USB Port Blocks
  const ethPort = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), alloyMat);
  ethPort.position.set(0.26, 0.08, -0.11);
  const usbPort = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.11), alloyMat);
  usbPort.position.set(0.26, 0.075, 0.08);
  rpiBoardGroup.add(ethPort, usbPort);

  // 5. CSI Ribbon Port + Status LED
  const csiPort = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.16), alloyMat);
  csiPort.position.set(0.11, 0.045, 0.08);
  rpiBoardGroup.add(csiPort);

  const rpiLedMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const rpiLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.03), rpiLedMat);
  rpiLed.position.set(-0.28, 0.035, 0.16);
  rpiBoardGroup.add(rpiLed);

  // Clickable proxy hitbox
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.5, 1.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.25, 0);
  hitProxy.userData.target = 'station';
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return {
    group,
    anemometer,
    rpiLedMat,
    rpiWorldAnchor: new THREE.Vector3(STATION_POS.x + 0.28, 1.0, STATION_POS.z + 0.18),
    hitProxy,
  };
}

function buildCropPlotDetail(
  sector: CropSectorTarget,
  softwareGl: boolean
): { group: THREE.Group; ring: THREE.Mesh; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(sector.x, 0, sector.z);

  const stalkMat = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    roughness: 0.78,
    metalness: 0.1,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: sector.id === 'C' ? 0x52525b : 0xd4d4d8,
    roughness: 0.68,
    metalness: 0.08,
  });

  // 5 sculpted composite plants inside this sector bed
  const offsets: Array<[number, number, number]> = [
    [0, 0, 1.15],
    [-0.38, -0.25, 0.92],
    [0.36, -0.22, 0.96],
    [-0.32, 0.3, 0.88],
    [0.34, 0.28, 1.02],
  ];
  offsets.forEach(([ox, oz, sc], idx) => {
    const plant = new THREE.Group();
    plant.position.set(ox, 0.06, oz);
    plant.scale.setScalar(sc);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.36, 8), stalkMat);
    stem.position.y = 0.18;
    stem.castShadow = !softwareGl;
    plant.add(stem);

    for (let l = 0; l < 4; l++) {
      const ang = (l * Math.PI) / 2 + idx * 0.4;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), leafMat);
      leaf.scale.set(1.5, 0.32, 0.72);
      leaf.position.set(Math.cos(ang) * 0.12, 0.24 + (l % 2) * 0.06, Math.sin(ang) * 0.12);
      leaf.rotation.y = -ang;
      leaf.rotation.z = 0.28;
      leaf.castShadow = !softwareGl;
      plant.add(leaf);
    }
    group.add(plant);
  });

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.86, 40),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  group.add(ring);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.8, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.4;
  hitProxy.userData.sectorId = sector.id;
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return { group, ring, hitProxy };
}

export function SkyFarm3D({
  activeSectorId,
  droneRunning,
  returnHomeSignal,
  captureSignal,
  resetSignal,
  cameraPreset,
  onSelectSector,
  onSelectStation,
  onTelemetry,
  onCaptureComplete,
}: SkyFarm3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [pins, setPins] = useState<ProjectedPin[]>([]);

  const sectorRef = useRef<SkyFarmSectorId>(activeSectorId);
  const runningRef = useRef(droneRunning);
  const presetRef = useRef<SkyFarmCameraPreset>(cameraPreset);
  const onSelectSectorRef = useRef(onSelectSector);
  const onSelectStationRef = useRef(onSelectStation);
  const onTelemetryRef = useRef(onTelemetry);
  const onCaptureCompleteRef = useRef(onCaptureComplete);

  const returnFlagRef = useRef(0);
  const captureFlagRef = useRef(0);
  const resetFlagRef = useRef(0);

  sectorRef.current = activeSectorId;
  runningRef.current = droneRunning;
  presetRef.current = cameraPreset;
  onSelectSectorRef.current = onSelectSector;
  onSelectStationRef.current = onSelectStation;
  onTelemetryRef.current = onTelemetry;
  onCaptureCompleteRef.current = onCaptureComplete;

  useEffect(() => {
    if (returnHomeSignal > 0) returnFlagRef.current = returnHomeSignal;
  }, [returnHomeSignal]);

  useEffect(() => {
    if (captureSignal > 0) captureFlagRef.current = captureSignal;
  }, [captureSignal]);

  useEffect(() => {
    if (resetSignal > 0) resetFlagRef.current = resetSignal;
  }, [resetSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060607);
    scene.fog = new THREE.FogExp2(0x060607, 0.032);

    const w = container.clientWidth || 960;
    const h = container.clientHeight || 580;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 140);
    camera.position.set(6.8, 5.4, 8.2);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.055;
    controls.maxPolarAngle = Math.PI * 0.465;
    controls.minDistance = 3.2;
    controls.maxDistance = 20;
    controls.target.set(-0.4, 0.45, 0.4);

    let userInteracting = false;
    let lastPresetApplied: SkyFarmCameraPreset = presetRef.current;
    let presetDampingActive = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
      presetDampingActive = false;
    });
    controls.addEventListener('end', () => {
      userInteracting = false;
    });

    // Balanced monochrome lighting rig
    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x18181b, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 2.3);
    sun.position.set(8, 12, 7);
    sun.castShadow = !softwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xd4d4d8, 1.05);
    rim.position.set(-8, 6, -8);
    scene.add(rim);

    // 1. Extended Contoured Agricultural Field
    const soilTex = createFieldSoilTexture(renderer);
    const groundGeo = new THREE.PlaneGeometry(54, 54, 60, 60);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Flatten pad & monitoring station corner, ridge the crop field
      const inPadZone = vx < -3.8 && vz > -0.8 && vz < 5.0;
      const ridge = inPadZone
        ? 0.0
        : Math.sin(vz * 2.1) * 0.07 + Math.cos(vx * 0.25) * 0.05;
      pos.setY(i, ridge);
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({
        map: soilTex,
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    ground.receiveShadow = true;
    scene.add(ground);

    // 2. Drone Landing & Takeoff Pad
    const padGroup = new THREE.Group();
    padGroup.position.set(PAD_POS.x, 0, PAD_POS.z);
    const padTex = createHelipadTexture(renderer);
    const padBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.32, 0.14, 8),
      new THREE.MeshStandardMaterial({
        color: 0x27272a,
        roughness: 0.45,
        metalness: 0.72,
      })
    );
    padBase.position.y = 0.07;
    padBase.receiveShadow = true;
    padBase.castShadow = !softwareGl;
    padGroup.add(padBase);

    const padDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.02, 32),
      new THREE.MeshStandardMaterial({
        map: padTex,
        roughness: 0.55,
        metalness: 0.22,
      })
    );
    padDeck.position.y = 0.145;
    padDeck.receiveShadow = true;
    padGroup.add(padDeck);

    // 4 Corner landing beacons
    [
      [-0.85, -0.85],
      [0.85, -0.85],
      [-0.85, 0.85],
      [0.85, 0.85],
    ].forEach(([bx, bz]) => {
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 0.08, 10),
        new THREE.MeshBasicMaterial({ color: 0xf4f4f5 })
      );
      beacon.position.set(bx, 0.17, bz);
      padGroup.add(beacon);
    });
    scene.add(padGroup);

    // 3. Agricultural Monitoring Station + Raspberry Pi Hardware
    const station = buildMonitoringStationWithRaspberryPi(softwareGl);
    scene.add(station.group);

    // 4. Instanced Crop Field Rows (10 rows x 16 plants = 160 plants)
    const cropRows = 10;
    const cropsPerRow = 16;
    const totalCrops = cropRows * cropsPerRow;
    const cropGeo = new THREE.DodecahedronGeometry(0.15, 1);
    const cropMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.08,
    });
    const cropInstanced = new THREE.InstancedMesh(cropGeo, cropMat, totalCrops);
    cropInstanced.castShadow = !softwareGl;
    cropInstanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const toneColor = new THREE.Color();
    let idx = 0;
    for (let r = 0; r < cropRows; r++) {
      const z = -3.8 + r * 0.82;
      for (let c = 0; c < cropsPerRow; c++) {
        const x = -3.3 + c * 0.58;
        const y = Math.sin(z * 2.1) * 0.07 + 0.13;
        dummy.position.set(x, y, z);
        const s = 0.85 + ((r * 5 + c * 11) % 8) * 0.04;
        dummy.scale.set(s, s * 1.18, s);
        dummy.rotation.y = (r + c) * 0.5;
        dummy.updateMatrix();
        cropInstanced.setMatrixAt(idx, dummy.matrix);

        const lum = 0.22 + ((r + c) % 4) * 0.05;
        toneColor.setRGB(lum, lum, lum);
        cropInstanced.setColorAt(idx, toneColor);
        idx++;
      }
    }
    cropInstanced.instanceMatrix.needsUpdate = true;
    if (cropInstanced.instanceColor) cropInstanced.instanceColor.needsUpdate = true;
    cropInstanced.computeBoundingSphere();
    scene.add(cropInstanced);

    // 5. Detailed Hero Crop Inspection Sectors (A, B, C, D)
    const clickables: THREE.Mesh[] = [station.hitProxy];
    const sectorRings: Record<string, THREE.Mesh> = {};
    CROP_SECTORS.forEach((sec) => {
      const plot = buildCropPlotDetail(sec, softwareGl);
      scene.add(plot.group);
      sectorRings[sec.id] = plot.ring;
      clickables.push(plot.hitProxy);
    });

    // 6. Composite 10-part Agricultural Drone + Contact Shadow + Data Link Beam
    const drone = new THREE.Group();
    drone.position.set(PAD_POS.x, 0.5, PAD_POS.z);
    scene.add(drone);

    const shadowTex = createContactShadowTexture();
    const droneShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    droneShadow.rotation.x = -Math.PI / 2;
    droneShadow.position.set(PAD_POS.x, 0.16, PAD_POS.z);
    scene.add(droneShadow);

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.42,
      metalness: 0.68,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      roughness: 0.2,
      metalness: 0.9,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.88), carbonMat);
    body.castShadow = !softwareGl;
    drone.add(body);

    const piBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.52), alloyMat);
    piBox.position.set(0, 0.11, -0.04);
    piBox.castShadow = !softwareGl;
    drone.add(piBox);

    for (let f = -2; f <= 2; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.024), carbonMat);
      fin.position.set(0, 0.17, f * 0.085);
      drone.add(fin);
    }

    const gimbal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.12, 14),
      alloyMat
    );
    gimbal.position.set(0, -0.12, 0.2);
    drone.add(gimbal);

    const camHousing = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), carbonMat);
    camHousing.position.set(0, -0.22, 0.2);
    drone.add(camHousing);

    const camLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.07, 18),
      lensMat
    );
    camLens.rotation.x = Math.PI * 0.3;
    camLens.position.set(0, -0.27, 0.25);
    drone.add(camLens);

    [-0.26, 0.26].forEach((sx) => {
      const skid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.82, 10),
        alloyMat
      );
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, -0.34, 0);
      drone.add(skid);

      const strutF = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.31, 8),
        carbonMat
      );
      strutF.position.set(sx, -0.18, 0.21);
      strutF.rotation.z = sx > 0 ? -0.18 : 0.18;
      drone.add(strutF);

      const strutB = strutF.clone();
      strutB.position.z = -0.21;
      drone.add(strutB);
    });

    const rotors: THREE.Group[] = [];
    [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75].forEach(
      (ang) => {
        const armLen = 0.82;
        const mx = Math.cos(ang) * armLen;
        const mz = Math.sin(ang) * armLen;

        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(armLen, 0.042, 0.052),
          carbonMat
        );
        arm.position.set(mx * 0.5, 0.02, mz * 0.5);
        arm.rotation.y = -ang;
        arm.castShadow = !softwareGl;
        drone.add(arm);

        const motor = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.08, 0.09, 14),
          alloyMat
        );
        motor.position.set(mx, 0.07, mz);
        drone.add(motor);

        const rotorGroup = new THREE.Group();
        rotorGroup.position.set(mx, 0.135, mz);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.01, 0.05),
          alloyMat
        );
        rotorGroup.add(blade);
        const disc = new THREE.Mesh(
          new THREE.RingGeometry(0.08, 0.37, 28),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
          })
        );
        disc.rotation.x = Math.PI / 2;
        rotorGroup.add(disc);
        drone.add(rotorGroup);
        rotors.push(rotorGroup);
      }
    );

    const scanConeGeo = new THREE.ConeGeometry(0.85, 2.0, 28, 1, true);
    const scanConeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scanCone = new THREE.Mesh(scanConeGeo, scanConeMat);
    scanCone.position.set(0, -1.25, 0.14);
    drone.add(scanCone);

    // Optical data-link arc between Drone & Raspberry Pi Monitoring Station
    const linkPts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const linkGeo = new THREE.BufferGeometry().setFromPoints(linkPts);
    const linkMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
    });
    const linkLine = new THREE.Line(linkGeo, linkMat);
    scene.add(linkLine);

    const linkPulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    linkPulse.visible = false;
    scene.add(linkPulse);

    if (!softwareGl) {
      renderer.compile(scene, camera);
    }

    // Flight state machine
    type InternalState =
      | 'landed'
      | 'takeoff'
      | 'cruise'
      | 'capture'
      | 'transmit'
      | 'returning';

    let flightState: InternalState = runningRef.current ? 'takeoff' : 'landed';
    let stateTimer = 0;
    let rotorSpinSpeed = runningRef.current ? 14 : 0;
    let lastSectorSeen = sectorRef.current;
    let lastReturnSeen = 0;
    let lastCaptureSeen = 0;
    let lastResetSeen = 0;
    let autoSweepIdx = CROP_SECTORS.findIndex((s) => s.id === sectorRef.current);
    if (autoSweepIdx < 0) autoSweepIdx = 0;

    // Raycasting for clicking Crop Sectors or Raspberry Pi Monitoring Station
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud.sectorId) {
          onSelectSectorRef.current(ud.sectorId as SkyFarmSectorId);
        } else if (ud.target === 'station') {
          onSelectStationRef.current();
        }
      }
    };
    renderer.domElement.addEventListener('click', onClick);

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove, {
      passive: true,
    });

    const resizeObs = new ResizeObserver(() => {
      const nw = container.clientWidth || 1;
      const nh = container.clientHeight || 1;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObs.observe(container);

    let uiSyncAccum = 0;

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      // Handle explicit reset
      if (resetFlagRef.current !== lastResetSeen) {
        lastResetSeen = resetFlagRef.current;
        drone.position.set(PAD_POS.x, 0.5, PAD_POS.z);
        drone.rotation.set(0, 0, 0);
        flightState = runningRef.current ? 'takeoff' : 'landed';
        stateTimer = 0;
        rotorSpinSpeed = runningRef.current ? 8 : 0;
      }

      // Handle explicit return-to-pad trigger
      if (returnFlagRef.current !== lastReturnSeen) {
        lastReturnSeen = returnFlagRef.current;
        if (flightState !== 'landed') {
          flightState = 'returning';
          stateTimer = 0;
        }
      }

      // Handle explicit capture trigger
      if (captureFlagRef.current !== lastCaptureSeen) {
        lastCaptureSeen = captureFlagRef.current;
        if (flightState === 'landed') {
          flightState = 'takeoff';
        } else {
          flightState = 'cruise';
        }
        stateTimer = 0;
      }

      // If sector changed while running, fly to newly selected sector
      if (sectorRef.current !== lastSectorSeen) {
        lastSectorSeen = sectorRef.current;
        if (runningRef.current) {
          flightState = flightState === 'landed' ? 'takeoff' : 'cruise';
          stateTimer = 0;
        }
      }

      // If user clicked Start while landed, launch takeoff
      if (runningRef.current && flightState === 'landed') {
        flightState = 'takeoff';
        stateTimer = 0;
      }

      // Camera Preset Transitions
      if (presetRef.current !== lastPresetApplied) {
        lastPresetApplied = presetRef.current;
        presetDampingActive = true;
      }

      const activeSec =
        CROP_SECTORS.find((s) => s.id === sectorRef.current) || CROP_SECTORS[0];

      // Anemometer ambient wind rotation
      station.anemometer.rotation.y += delta * 2.1;

      const prevX = drone.position.x;
      const prevZ = drone.position.z;
      let targetX = drone.position.x;
      let targetY = drone.position.y;
      let targetZ = drone.position.z;
      let phaseLabel: DroneFlightPhase = 'Paused';
      let captureFlash = false;

      if (!runningRef.current && flightState !== 'landed') {
        phaseLabel = 'Paused';
        rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 10, 4, delta);
      } else {
        stateTimer += delta;

        if (flightState === 'landed') {
          targetX = PAD_POS.x;
          targetY = 0.5;
          targetZ = PAD_POS.z;
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 0, 3.5, delta);
          phaseLabel = 'Landed on Pad';
        } else if (flightState === 'takeoff') {
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 28, 4.5, delta);
          targetX = PAD_POS.x;
          targetY = 2.6;
          targetZ = PAD_POS.z;
          phaseLabel = 'Taking Off';
          if (drone.position.y > 2.42) {
            flightState = 'cruise';
            stateTimer = 0;
          }
        } else if (flightState === 'cruise') {
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 28, 5, delta);
          targetX = activeSec.x;
          targetY = 2.55 + Math.sin(elapsed * 2.4) * 0.06;
          targetZ = activeSec.z;
          phaseLabel = 'Flying to Sector';
          if (Math.hypot(drone.position.x - activeSec.x, drone.position.z - activeSec.z) < 0.18) {
            flightState = 'capture';
            stateTimer = 0;
          }
        } else if (flightState === 'capture') {
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 26, 5, delta);
          targetX = activeSec.x;
          targetY = 1.92 + Math.sin(elapsed * 3.0) * 0.04;
          targetZ = activeSec.z;
          phaseLabel = 'Hover & Image Capture';
          captureFlash = stateTimer > 0.7 && stateTimer < 1.15;
          if (stateTimer > 1.65) {
            flightState = 'transmit';
            stateTimer = 0;
            onCaptureCompleteRef.current?.(activeSec.id);
          }
        } else if (flightState === 'transmit') {
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 26, 5, delta);
          targetX = activeSec.x;
          targetY = 2.3 + Math.sin(elapsed * 2.5) * 0.05;
          targetZ = activeSec.z;
          phaseLabel = 'Transmitting to Raspberry Pi';
          if (stateTimer > 1.75) {
            // Advance autonomous surveillance sweep or hold
            autoSweepIdx = (autoSweepIdx + 1) % CROP_SECTORS.length;
            const nextSec = CROP_SECTORS[autoSweepIdx];
            if (autoSweepIdx === 0) {
              flightState = 'returning';
            } else {
              onSelectSectorRef.current(nextSec.id);
              lastSectorSeen = nextSec.id;
              flightState = 'cruise';
            }
            stateTimer = 0;
          }
        } else if (flightState === 'returning') {
          rotorSpinSpeed = THREE.MathUtils.damp(rotorSpinSpeed, 26, 4, delta);
          const nearPad = Math.hypot(drone.position.x - PAD_POS.x, drone.position.z - PAD_POS.z) < 0.25;
          targetX = PAD_POS.x;
          targetZ = PAD_POS.z;
          targetY = nearPad ? 0.5 : 2.55;
          phaseLabel = 'Returning to Pad';
          if (nearPad && drone.position.y < 0.56) {
            flightState = 'landed';
            stateTimer = 0;
          }
        }

        drone.position.x = THREE.MathUtils.damp(drone.position.x, targetX, 2.7, delta);
        drone.position.z = THREE.MathUtils.damp(drone.position.z, targetZ, 2.7, delta);
        drone.position.y = THREE.MathUtils.damp(drone.position.y, targetY, 3.2, delta);
      }

      const vx = (drone.position.x - prevX) / Math.max(delta, 0.001);
      const vz = (drone.position.z - prevZ) / Math.max(delta, 0.001);
      const groundSpeed = Math.hypot(vx, vz);

      drone.rotation.z = THREE.MathUtils.damp(
        drone.rotation.z,
        THREE.MathUtils.clamp(-vx * 0.055, -0.24, 0.24),
        6,
        delta
      );
      drone.rotation.x = THREE.MathUtils.damp(
        drone.rotation.x,
        THREE.MathUtils.clamp(vz * 0.055, -0.24, 0.24),
        6,
        delta
      );

      rotors.forEach((r, i) => {
        r.rotation.y += (i % 2 === 0 ? 1 : -1) * delta * rotorSpinSpeed;
      });

      // Drone shadow tracks beneath UAV
      droneShadow.position.set(drone.position.x, 0.16, drone.position.z);
      const altRatio = THREE.MathUtils.clamp((drone.position.y - 0.5) / 2.2, 0, 1);
      droneShadow.scale.setScalar(0.85 + altRatio * 0.45);
      (droneShadow.material as THREE.MeshBasicMaterial).opacity = 0.58 - altRatio * 0.28;

      // Optical scan beam opacity
      scanConeMat.opacity =
        flightState === 'capture'
          ? captureFlash
            ? 0.42
            : 0.18 + Math.abs(Math.sin(elapsed * 9)) * 0.14
          : flightState === 'cruise'
          ? 0.05
          : 0.0;

      // Telemetry link arc between Drone & Raspberry Pi Monitoring Station
      const transmitting = flightState === 'transmit';
      linkMat.opacity = transmitting ? 0.65 : 0.14;
      _pStart.set(drone.position.x, drone.position.y + 0.12, drone.position.z);
      _pEnd.copy(station.rpiWorldAnchor);
      _pMid.addVectors(_pStart, _pEnd).multiplyScalar(0.5);
      _pMid.y += 1.35;
      const linkAttr = linkGeo.attributes.position as THREE.BufferAttribute;
      linkAttr.setXYZ(0, _pStart.x, _pStart.y, _pStart.z);
      linkAttr.setXYZ(1, _pMid.x, _pMid.y, _pMid.z);
      linkAttr.setXYZ(2, _pEnd.x, _pEnd.y, _pEnd.z);
      linkAttr.needsUpdate = true;

      if (transmitting) {
        linkPulse.visible = true;
        const pt = (stateTimer * 1.4) % 1;
        const inv = 1 - pt;
        linkPulse.position.set(
          inv * inv * _pStart.x + 2 * inv * pt * _pMid.x + pt * pt * _pEnd.x,
          inv * inv * _pStart.y + 2 * inv * pt * _pMid.y + pt * pt * _pEnd.y,
          inv * inv * _pStart.z + 2 * inv * pt * _pMid.z + pt * pt * _pEnd.z
        );
        station.rpiLedMat.color.setHex(Math.sin(elapsed * 20) > 0 ? 0xffffff : 0x52525b);
      } else {
        linkPulse.visible = false;
        station.rpiLedMat.color.setHex(0xa1a1aa);
      }

      // Highlight selected sector ring
      Object.entries(sectorRings).forEach(([id, ring]) => {
        const isSel = id === sectorRef.current;
        (ring.material as THREE.MeshBasicMaterial).opacity = isSel ? 0.9 : 0.25;
        ring.scale.setScalar(isSel ? 1.12 + Math.sin(elapsed * 4) * 0.05 : 1.0);
      });

      // Smooth Camera Preset Tracking (cancelled immediately if user drags)
      if (!userInteracting && (presetDampingActive || presetRef.current === 'drone')) {
        if (presetRef.current === 'drone') {
          _camGoal.set(
            drone.position.x + 3.2,
            drone.position.y + 1.8,
            drone.position.z + 3.8
          );
          _targetGoal.set(drone.position.x, drone.position.y - 0.4, drone.position.z);
        } else if (presetRef.current === 'crop') {
          _camGoal.set(activeSec.x + 2.6, 2.4, activeSec.z + 3.2);
          _targetGoal.set(activeSec.x, 0.35, activeSec.z);
        } else if (presetRef.current === 'station') {
          _camGoal.set(STATION_POS.x + 2.4, 2.2, STATION_POS.z + 2.8);
          _targetGoal.set(STATION_POS.x + 0.15, 0.9, STATION_POS.z + 0.1);
        } else {
          _camGoal.set(6.8, 5.4, 8.2);
          _targetGoal.set(-0.4, 0.45, 0.4);
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 3.6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 3.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 3.6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetGoal.x, 4.2, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, 4.2, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetGoal.z, 4.2, delta);

        if (
          presetRef.current !== 'drone' &&
          camera.position.distanceTo(_camGoal) < 0.08
        ) {
          presetDampingActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      uiSyncAccum += delta;
      if (uiSyncAccum >= 0.12) {
        uiSyncAccum = 0;
        onTelemetryRef.current({
          phase: phaseLabel,
          altitudeM: Math.max(0, Number(((drone.position.y - 0.5) * 3.1).toFixed(1))),
          speedMs: Number((groundSpeed * 2.2).toFixed(1)),
          rotorPct: Math.round((rotorSpinSpeed / 28) * 100),
          captureFlash,
        });

        const cw = container.clientWidth || 1;
        const ch = container.clientHeight || 1;
        const projectAnchor = (
          id: string,
          label: string,
          wx: number,
          wy: number,
          wz: number,
          active?: boolean
        ): ProjectedPin => {
          _proj.set(wx, wy, wz).project(camera);
          return {
            id,
            label,
            x: (_proj.x * 0.5 + 0.5) * cw,
            y: (-_proj.y * 0.5 + 0.5) * ch,
            visible: _proj.z < 1 && _proj.z > -1,
            active,
          };
        };

        const nextPins: ProjectedPin[] = [
          projectAnchor('pad', 'Landing Pad', PAD_POS.x, 0.55, PAD_POS.z),
          projectAnchor(
            'station',
            'Monitoring Station · Raspberry Pi',
            STATION_POS.x,
            2.65,
            STATION_POS.z
          ),
          projectAnchor(
            'uav',
            'UAV-01 Drone',
            drone.position.x,
            drone.position.y + 0.45,
            drone.position.z,
            true
          ),
          ...CROP_SECTORS.map((s) =>
            projectAnchor(
              s.id,
              `${s.title} · ${s.crop}`,
              s.x,
              0.85,
              s.z,
              s.id === sectorRef.current
            )
          ),
        ];
        setPins(nextPins);
      }
    });

    loop.start();

    return () => {
      loop.stop();
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      envTex.dispose();
      disposeSceneObjects(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#060607] overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D SkyFarm agricultural drone environment"
      />

      {/* Lightweight Projected 3D Spatial Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {pins.map(
          (pin) =>
            pin.visible && (
              <div
                key={pin.id}
                style={{
                  transform: `translate(${Math.round(pin.x)}px, ${Math.round(pin.y)}px) translate(-50%, -100%)`,
                }}
                className={`absolute top-0 left-0 px-2 py-0.5 text-[10px] font-mono whitespace-nowrap border transition-opacity ${
                  pin.active
                    ? 'bg-white text-black border-white font-medium'
                    : 'bg-[#08080A]/85 text-zinc-300 border-white/20'
                }`}
              >
                {pin.label}
              </div>
            )
        )}
      </div>
    </div>
  );
}
