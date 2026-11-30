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
import {
  WAREHOUSE_ZONES,
  WarehouseSimState,
} from '@/src/lib/mungoWarehouseSim';

export type SelectedAgentEntity = 'master' | 'Car 01' | 'Car 02' | 'Car 03' | 'Car 04';
export type MungoCameraPreset = 'overview' | 'follow' | 'master' | 'dispatch';

interface MungoWarehouse3DProps {
  simRef: React.MutableRefObject<WarehouseSimState>;
  selectedEntity: SelectedAgentEntity;
  cameraPreset: MungoCameraPreset;
  onSelectEntity: (entity: SelectedAgentEntity) => void;
  onTickSync: () => void;
}

interface ProjectedWarehouseLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
  highlight?: boolean;
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

function createWarehouseFloorTexture(
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b0b0d';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const tile = size / 16;
    for (let i = 0; i <= 16; i++) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * tile);
      ctx.lineTo(size, i * tile);
      ctx.stroke();
    }

    const wx = (x: number) => ((x + 10) / 20) * size;
    const wz = (z: number) => ((z + 8) / 16) * size;

    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);

    [-2.2, 2.2].forEach((laneZ) => {
      ctx.beginPath();
      ctx.moveTo(wx(-8.2), wz(laneZ));
      ctx.lineTo(wx(8.2), wz(laneZ));
      ctx.stroke();
    });

    [-2.6, 2.6].forEach((spineX) => {
      ctx.beginPath();
      ctx.moveTo(wx(spineX), wz(-4.4));
      ctx.lineTo(wx(spineX), wz(4.6));
      ctx.stroke();
    });
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    [-2.75, -1.65, 1.65, 2.75].forEach((borderZ) => {
      ctx.beginPath();
      ctx.moveTo(wx(-8.4), wz(borderZ));
      ctx.lineTo(wx(8.4), wz(borderZ));
      ctx.stroke();
    });

    // Central Command Hub perimeter
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(wx(0), wz(0), 104, 72, 0, 0, Math.PI * 2);
    ctx.stroke();

    const drawZonePad = (cx: number, cz: number, label: string, hatched = false) => {
      const px = wx(cx) - 82;
      const py = wz(cz) - 52;
      const pw = 164;
      const ph = 104;
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, pw, ph);

      if (hatched) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, pw, ph);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        for (let d = -ph; d < pw + ph; d += 18) {
          ctx.beginPath();
          ctx.moveTo(px + d, py);
          ctx.lineTo(px + d - 40, py + ph);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, wx(cx), wz(cz) + ph * 0.5 + 18);
    };

    drawZonePad(-5.2, -3.8, 'STORAGE ZONE 01');
    drawZonePad(0, -3.8, 'STORAGE ZONE 02');
    drawZonePad(5.2, -3.8, 'STORAGE ZONE 03');
    drawZonePad(-4.8, 4.1, 'LOADING ZONE', true);
    drawZonePad(4.8, 4.1, 'DELIVERY AREA', true);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildStorageRack(
  softwareGl: boolean,
  steelMat: THREE.Material,
  shelfMat: THREE.Material
): THREE.Group {
  const rack = new THREE.Group();
  const width = 3.2;
  const depth = 1.05;
  const height = 2.35;

  const postGeo = new THREE.BoxGeometry(0.08, height, 0.08);
  const corners = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
  ];
  corners.forEach(([cx, cz]) => {
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(cx, height / 2, cz);
    post.castShadow = !softwareGl;
    rack.add(post);
  });

  const shelfGeo = new THREE.BoxGeometry(width + 0.04, 0.05, depth + 0.04);
  [0.55, 1.32, 2.1].forEach((sy) => {
    const shelf = new THREE.Mesh(shelfGeo, shelfMat);
    shelf.position.y = sy;
    shelf.receiveShadow = true;
    shelf.castShadow = !softwareGl;
    rack.add(shelf);
  });

  return rack;
}

function buildDockGate(softwareGl: boolean, labelMat: THREE.Material): THREE.Group {
  const gate = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x3f3f46,
    roughness: 0.35,
    metalness: 0.78,
  });
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.18), frameMat);
  leftPillar.position.set(-1.35, 1.05, 0);
  leftPillar.castShadow = !softwareGl;
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.18), frameMat);
  rightPillar.position.set(1.35, 1.05, 0);
  rightPillar.castShadow = !softwareGl;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.22, 0.24), labelMat);
  beam.position.set(0, 2.16, 0);
  beam.castShadow = !softwareGl;
  gate.add(leftPillar, rightPillar, beam);
  return gate;
}

function buildMasterCar(softwareGl: boolean): {
  group: THREE.Group;
  turret: THREE.Group;
  scanRing: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x161618,
    roughness: 0.25,
    metalness: 0.85,
  });
  const platinumMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f5,
    roughness: 0.18,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.22, 1.52), obsidianMat);
  base.position.y = 0.22;
  base.castShadow = !softwareGl;
  group.add(base);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 1.22), platinumMat);
  deck.position.y = 0.38;
  deck.castShadow = !softwareGl;
  group.add(deck);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.045), beaconMat);
  frontBar.position.set(0, 0.26, 0.77);
  group.add(frontBar);

  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.57, 0.16, 0.48],
    [0.57, 0.16, 0.48],
    [-0.57, 0.16, -0.48],
    [0.57, 0.16, -0.48],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(wheelGeo, obsidianMat);
    wheel.position.set(wx, wy, wz);
    wheel.castShadow = !softwareGl;
    group.add(wheel);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.13, 14).rotateZ(Math.PI / 2),
      platinumMat
    );
    hub.position.set(wx, wy, wz);
    group.add(hub);
  });

  const turret = new THREE.Group();
  turret.position.y = 0.56;

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 0.22, 16),
    obsidianMat
  );
  turret.add(mast);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 24), glassMat);
  dome.position.y = 0.16;
  turret.add(dome);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.02, 12, 40),
    platinumMat
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.16;
  turret.add(halo);

  // Forward directional scanner emitter on turret
  const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.28), platinumMat);
  emitter.position.set(0, 0.17, 0.22);
  turret.add(emitter);

  group.add(turret);

  const scanRing = new THREE.Mesh(
    new THREE.RingGeometry(0.98, 1.06, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    })
  );
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.position.y = 0.03;
  group.add(scanRing);

  return { group, turret, scanRing, beaconMat };
}

function buildSlaveCar(softwareGl: boolean): {
  group: THREE.Group;
  cargoBox: THREE.Mesh;
  wheels: THREE.Mesh[];
  beaconMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.36,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.24,
    metalness: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111113,
    roughness: 0.7,
    metalness: 0.2,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 1.12), bodyMat);
  chassis.position.y = 0.18;
  chassis.castShadow = !softwareGl;
  group.add(chassis);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.72), trimMat);
  tray.position.set(0, 0.28, -0.06);
  group.add(tray);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.28), trimMat);
  cab.position.set(0, 0.31, 0.4);
  cab.castShadow = !softwareGl;
  group.add(cab);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xa1a1aa });
  const frontLight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.035, 0.03), beaconMat);
  frontLight.position.set(0, 0.23, 0.56);
  group.add(frontLight);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.41, 0.12, 0.35],
    [0.41, 0.12, 0.35],
    [-0.41, 0.12, -0.35],
    [0.41, 0.12, -0.35],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = !softwareGl;
    group.add(w);
    wheels.push(w);
  });

  const cargoBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.34, 0.48),
    new THREE.MeshStandardMaterial({
      color: 0xf4f4f5,
      roughness: 0.45,
      metalness: 0.15,
    })
  );
  cargoBox.position.set(0, 0.48, -0.08);
  cargoBox.castShadow = !softwareGl;
  cargoBox.visible = false;
  group.add(cargoBox);

  const cargoEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(cargoBox.geometry),
    new THREE.LineBasicMaterial({ color: 0x18181b })
  );
  cargoBox.add(cargoEdges);

  return { group, cargoBox, wheels, beaconMat };
}

export function MungoWarehouse3D({
  simRef,
  selectedEntity,
  cameraPreset,
  onSelectEntity,
  onTickSync,
}: MungoWarehouse3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [labels, setLabels] = useState<ProjectedWarehouseLabel[]>([]);

  const selectedRef = useRef(selectedEntity);
  const presetRef = useRef(cameraPreset);
  const onSelectRef = useRef(onSelectEntity);
  const onSyncRef = useRef(onTickSync);

  selectedRef.current = selectedEntity;
  presetRef.current = cameraPreset;
  onSelectRef.current = onSelectEntity;
  onSyncRef.current = onTickSync;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060607);
    scene.fog = new THREE.FogExp2(0x060607, 0.025);

    const w = container.clientWidth || 960;
    const h = container.clientHeight || 580;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 130);
    camera.position.set(0, 10.6, 14.2);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.055;
    controls.minDistance = 5.5;
    controls.maxDistance = 26;
    controls.maxPolarAngle = Math.PI * 0.465;
    controls.target.set(0, 0.4, 0);

    let userInteracting = false;
    let lastPreset: MungoCameraPreset = presetRef.current;
    let presetDampingActive = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
      presetDampingActive = false;
    });
    controls.addEventListener('end', () => {
      userInteracting = false;
    });

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x18181b, 0.92));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(8, 15, 9);
    keyLight.castShadow = !softwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd4d4d8, 1.15);
    rimLight.position.set(-9, 7, -8);
    scene.add(rimLight);

    // 1. Warehouse Painted Concrete Floor
    const floorTex = createWarehouseFloorTexture(renderer);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 16),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.18,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(74, 74),
      new THREE.MeshStandardMaterial({
        color: 0x050506,
        roughness: 0.95,
        metalness: 0.05,
      })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    scene.add(apron);

    // 2. Industrial Storage Racks, Dock Gates & Instanced Inventory Packages
    const rackSteelMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.4,
      metalness: 0.8,
    });
    const rackShelfMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.65,
      metalness: 0.4,
    });
    const dockBeamMat = new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      roughness: 0.35,
      metalness: 0.75,
    });

    const loadGate = buildDockGate(softwareGl, dockBeamMat);
    loadGate.position.set(-4.8, 0, 5.4);
    scene.add(loadGate);

    const dispatchGate = buildDockGate(softwareGl, dockBeamMat);
    dispatchGate.position.set(4.8, 0, 5.4);
    scene.add(dispatchGate);

    const rackPositions: Array<[number, number]> = [
      [-5.2, -5.8],
      [0, -5.8],
      [5.2, -5.8],
      [-7.9, -1.8],
      [7.9, -1.8],
      [-7.9, 1.8],
      [7.9, 1.8],
    ];

    const boxGeo = new THREE.BoxGeometry(0.54, 0.42, 0.54);
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.12,
    });
    const maxBoxes = 84;
    const boxesInstanced = new THREE.InstancedMesh(boxGeo, boxMat, maxBoxes);
    boxesInstanced.castShadow = !softwareGl;
    boxesInstanced.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const boxColor = new THREE.Color();
    let boxIdx = 0;

    rackPositions.forEach(([rx, rz], rIdx) => {
      const rack = buildStorageRack(softwareGl, rackSteelMat, rackShelfMat);
      rack.position.set(rx, 0, rz);
      if (Math.abs(rx) > 6.5) {
        rack.rotation.y = Math.PI / 2;
      }
      scene.add(rack);

      const rotated = Math.abs(rx) > 6.5;
      [0.58, 1.35, 2.13].forEach((sy, sIdx) => {
        [-1.0, 0, 1.0].forEach((offset, bIdx) => {
          if (boxIdx >= maxBoxes) return;
          if ((rIdx + sIdx + bIdx) % 5 === 0) return;
          const bx = rotated ? rx : rx + offset;
          const bz = rotated ? rz + offset : rz;
          dummy.position.set(bx, sy + 0.22, bz);
          const sc = 0.85 + ((rIdx + bIdx) % 3) * 0.12;
          dummy.scale.set(sc, sc * 0.92, sc);
          dummy.rotation.y = ((rIdx + bIdx) % 4) * 0.08;
          dummy.updateMatrix();
          boxesInstanced.setMatrixAt(boxIdx, dummy.matrix);

          const shade = 0.26 + ((rIdx * 3 + sIdx + bIdx) % 5) * 0.14;
          boxColor.setRGB(shade, shade, shade);
          boxesInstanced.setColorAt(boxIdx, boxColor);
          boxIdx++;
        });
      });
    });

    [
      [-5.6, 4.7],
      [-4.1, 4.7],
      [4.1, 4.7],
      [5.6, 4.7],
    ].forEach(([sx, sz], i) => {
      if (boxIdx >= maxBoxes) return;
      dummy.position.set(sx, 0.24, sz);
      dummy.scale.set(1.1, 1.1, 1.1);
      dummy.rotation.y = i * 0.12;
      dummy.updateMatrix();
      boxesInstanced.setMatrixAt(boxIdx, dummy.matrix);
      boxColor.setRGB(0.84, 0.84, 0.86);
      boxesInstanced.setColorAt(boxIdx, boxColor);
      boxIdx++;
    });

    boxesInstanced.count = boxIdx;
    boxesInstanced.instanceMatrix.needsUpdate = true;
    if (boxesInstanced.instanceColor) boxesInstanced.instanceColor.needsUpdate = true;
    boxesInstanced.computeBoundingSphere();
    scene.add(boxesInstanced);

    Object.values(WAREHOUSE_ZONES).forEach((z) => {
      if (z.id === 'Command Hub') return;
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.52, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(z.x, 0.02, z.z);
      scene.add(pad);
    });

    // 3. Build Master Car + Contact Shadow + Hitbox
    const shadowTex = createContactShadowTexture();
    const masterRig = buildMasterCar(softwareGl);
    scene.add(masterRig.group);

    const masterShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.5),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    masterShadow.rotation.x = -Math.PI / 2;
    masterShadow.position.y = 0.015;
    masterRig.group.add(masterShadow);

    const clickables: THREE.Mesh[] = [];
    const masterHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.3, 1.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    masterHit.position.y = 0.55;
    masterHit.userData.entityId = 'master';
    masterHit.layers.set(1);
    masterRig.group.add(masterHit);
    clickables.push(masterHit);

    // 4. Build 4 Slave Cars + Communication Arcs + Assignment Pulse Spheres
    const slaveRigs: Record<
      string,
      ReturnType<typeof buildSlaveCar> & {
        commLine: THREE.Line;
        commMat: THREE.LineBasicMaterial;
        commGeo: THREE.BufferGeometry;
        pulseSphere: THREE.Mesh;
      }
    > = {};

    (['Car 01', 'Car 02', 'Car 03', 'Car 04'] as const).forEach((carId) => {
      const rig = buildSlaveCar(softwareGl);
      scene.add(rig.group);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 1.0, 1.45),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.45;
      hit.userData.entityId = carId;
      hit.layers.set(1);
      rig.group.add(hit);
      clickables.push(hit);

      const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const commGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const commMat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
      });
      const commLine = new THREE.Line(commGeo, commMat);
      scene.add(commLine);

      const pulseSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      scene.add(pulseSphere);

      slaveRigs[carId] = {
        ...rig,
        commLine,
        commMat,
        commGeo,
        pulseSphere,
      };
    });

    // 5. Selection Reticle Ring
    const selectReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
      })
    );
    selectReticle.rotation.x = -Math.PI / 2;
    selectReticle.position.y = 0.04;
    scene.add(selectReticle);

    if (!softwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0 && hits[0].object.userData.entityId) {
        onSelectRef.current(hits[0].object.userData.entityId);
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
      const sim = simRef.current;

      if (presetRef.current !== lastPreset) {
        lastPreset = presetRef.current;
        presetDampingActive = true;
      }

      // Sync Master Car transform & active assignment turret aim
      masterRig.group.position.set(sim.master.x, 0, sim.master.z);
      masterRig.group.rotation.y = sim.master.heading;
      masterRig.turret.rotation.y = sim.master.scanAngle - sim.master.heading;

      const isAllocating = sim.master.allocationTimer > 0;
      masterRig.beaconMat.color.setHex(
        isAllocating ? 0xffffff : sim.running ? 0xd4d4d8 : 0x52525b
      );
      const waveSpeed = isAllocating ? 1.55 : 0.72;
      const waveScale = 0.75 + ((elapsed * waveSpeed) % 1) * (isAllocating ? 1.75 : 1.15);
      masterRig.scanRing.scale.setScalar(waveScale);
      (masterRig.scanRing.material as THREE.MeshBasicMaterial).opacity = sim.running
        ? Math.max(0, (isAllocating ? 0.8 : 0.45) - ((elapsed * waveSpeed) % 1) * 0.55)
        : 0.15;

      // Sync Slave Cars & animated signal conduits
      sim.slaves.forEach((car, idx) => {
        const rig = slaveRigs[car.id];
        if (!rig) return;

        const movedDist = Math.hypot(
          car.x - rig.group.position.x,
          car.z - rig.group.position.z
        );
        rig.group.position.set(car.x, 0, car.z);
        rig.group.rotation.y = car.heading;
        rig.cargoBox.visible = car.carryingPackage;

        rig.wheels.forEach((wh) => {
          wh.rotation.x += movedDist * 5.2;
        });

        rig.beaconMat.color.setHex(car.phase === 'idle' ? 0x52525b : 0xffffff);

        _pA.set(sim.master.x, 0.75, sim.master.z);
        _pB.set(car.x, 0.45, car.z);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
        _mid.y = 1.75 + (idx % 2) * 0.25;

        const posAttr = rig.commGeo.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, _pA.x, _pA.y, _pA.z);
        posAttr.setXYZ(1, _mid.x, _mid.y, _mid.z);
        posAttr.setXYZ(2, _pB.x, _pB.y, _pB.z);
        posAttr.needsUpdate = true;

        const isAssignedNow = isAllocating && sim.master.targetCarId === car.id;
        rig.commMat.opacity = isAssignedNow
          ? 0.95
          : car.phase === 'idle'
          ? 0.14
          : 0.26 + car.signalPulse * 0.52;

        const t = (elapsed * (isAssignedNow ? 1.5 : car.phase === 'idle' ? 0.25 : 0.8) + idx * 0.23) % 1;
        const inv = 1 - t;
        rig.pulseSphere.position.set(
          inv * inv * _pA.x + 2 * inv * t * _mid.x + t * t * _pB.x,
          inv * inv * _pA.y + 2 * inv * t * _mid.y + t * t * _pB.y,
          inv * inv * _pA.z + 2 * inv * t * _mid.z + t * t * _pB.z
        );
        rig.pulseSphere.scale.setScalar(
          isAssignedNow ? 1.65 : car.phase === 'idle' ? 0.55 : 1.0 + car.signalPulse * 0.4
        );
      });

      const sel = selectedRef.current;
      if (sel === 'master') {
        selectReticle.position.set(sim.master.x, 0.04, sim.master.z);
        selectReticle.scale.setScalar(1.26 + Math.sin(elapsed * 4) * 0.05);
      } else {
        const car = sim.slaves.find((s) => s.id === sel);
        if (car) {
          selectReticle.position.set(car.x, 0.04, car.z);
          selectReticle.scale.setScalar(0.95 + Math.sin(elapsed * 4) * 0.05);
        }
      }

      // Smooth Camera Preset Transitions
      if (!userInteracting && (presetDampingActive || presetRef.current === 'follow')) {
        if (presetRef.current === 'follow') {
          const targetObj =
            sel === 'master'
              ? { x: sim.master.x, z: sim.master.z }
              : sim.slaves.find((s) => s.id === sel) || { x: sim.master.x, z: sim.master.z };
          _camGoal.set(targetObj.x + 3.6, 3.8, targetObj.z + 4.4);
          _targetGoal.set(targetObj.x, 0.45, targetObj.z);
        } else if (presetRef.current === 'master') {
          _camGoal.set(sim.master.x + 3.2, 3.5, sim.master.z + 3.9);
          _targetGoal.set(sim.master.x, 0.55, sim.master.z);
        } else if (presetRef.current === 'dispatch') {
          _camGoal.set(0.5, 6.2, 10.6);
          _targetGoal.set(0.0, 0.6, 3.6);
        } else {
          _camGoal.set(0, 10.6, 14.2);
          _targetGoal.set(0, 0.4, 0);
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 3.6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 3.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 3.6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetGoal.x, 4.2, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, 4.2, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetGoal.z, 4.2, delta);

        if (
          presetRef.current !== 'follow' &&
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
        onSyncRef.current();

        const cw = container.clientWidth || 1;
        const ch = container.clientHeight || 1;
        const projectPin = (
          id: string,
          text: string,
          wx: number,
          wy: number,
          wz: number,
          highlight?: boolean
        ): ProjectedWarehouseLabel => {
          _proj.set(wx, wy, wz).project(camera);
          return {
            id,
            text,
            x: (_proj.x * 0.5 + 0.5) * cw,
            y: (-_proj.y * 0.5 + 0.5) * ch,
            visible: _proj.z < 1 && _proj.z > -1,
            highlight,
          };
        };

        const nextLabels: ProjectedWarehouseLabel[] = [
          projectPin(
            'master',
            'Master Car',
            sim.master.x,
            1.15,
            sim.master.z,
            sel === 'master'
          ),
          ...sim.slaves.map((c) =>
            projectPin(c.id, c.id, c.x, 0.85, c.z, sel === c.id)
          ),
          projectPin('loading', 'Loading Zone', -4.8, 2.4, 5.4),
          projectPin('delivery', 'Delivery Area', 4.8, 2.4, 5.4),
        ];
        setLabels(nextLabels);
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
  }, [simRef]);

  return (
    <div className="relative w-full h-full bg-[#060607] overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Mungo multi-agent autonomous warehouse simulation"
      />

      {/* Projected 3D Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map(
          (lbl) =>
            lbl.visible && (
              <div
                key={lbl.id}
                style={{
                  transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -100%)`,
                }}
                className={`absolute top-0 left-0 px-2 py-0.5 text-[10px] font-mono whitespace-nowrap border ${
                  lbl.highlight
                    ? 'bg-white text-black border-white font-medium'
                    : 'bg-[#08080A]/85 text-zinc-300 border-white/20'
                }`}
              >
                {lbl.text}
              </div>
            )
        )}
      </div>
    </div>
  );
}
