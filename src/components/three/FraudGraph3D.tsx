import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  applyStudioEnvironment,
  createContactShadowTexture,
  createGridFloorTexture,
  createMonochromeRenderer,
  createPacedRenderLoop,
  createVernierRingTexture,
  disposeSceneObjects,
  isSoftwareWebGL,
} from '@/src/lib/threeUtils';

export type BankId = 'BANK_A' | 'BANK_B' | 'BANK_C' | 'BANK_D';

export interface BankSpec {
  id: BankId;
  name: string;
  shortCode: string;
  position: [number, number, number];
}

export const BANK_SPECS: BankSpec[] = [
  { id: 'BANK_A', name: 'Bank A · Axis Clearing', shortCode: 'BANK A', position: [-4.4, 0, -3.4] },
  { id: 'BANK_B', name: 'Bank B · Crest Commercial', shortCode: 'BANK B', position: [4.4, 0, -3.4] },
  { id: 'BANK_C', name: 'Bank C · Deccan Reserve', shortCode: 'BANK C', position: [-4.4, 0, 3.4] },
  { id: 'BANK_D', name: 'Bank D · Bharat Merchant', shortCode: 'BANK D', position: [4.4, 0, 3.4] },
];

export interface CustomerNodeSpec {
  id: string;
  label: string;
  bankId: BankId;
  baselineAmount: number;
}

export const BANK_CUSTOMERS: CustomerNodeSpec[] = [
  { id: 'CUST-101', label: 'Customer 101', bankId: 'BANK_A', baselineAmount: 2000 },
  { id: 'CUST-102', label: 'Customer 102', bankId: 'BANK_A', baselineAmount: 3400 },
  { id: 'CUST-103', label: 'Customer 103', bankId: 'BANK_A', baselineAmount: 1850 },
  { id: 'CUST-205', label: 'Customer 205', bankId: 'BANK_B', baselineAmount: 4200 },
  { id: 'CUST-206', label: 'Customer 206', bankId: 'BANK_B', baselineAmount: 2750 },
  { id: 'CUST-207', label: 'Customer 207', bankId: 'BANK_B', baselineAmount: 5100 },
  { id: 'CUST-301', label: 'Customer 301', bankId: 'BANK_C', baselineAmount: 2900 },
  { id: 'CUST-302', label: 'Customer 302', bankId: 'BANK_C', baselineAmount: 1900 },
  { id: 'CUST-303', label: 'Customer 303', bankId: 'BANK_C', baselineAmount: 4600 },
  { id: 'CUST-401', label: 'Customer 401', bankId: 'BANK_D', baselineAmount: 3100 },
  { id: 'CUST-402', label: 'Customer 402', bankId: 'BANK_D', baselineAmount: 2400 },
  { id: 'CUST-403', label: 'Customer 403', bankId: 'BANK_D', baselineAmount: 3900 },
];

export interface NetworkTransferRenderItem {
  id: string;
  sourceCustomerId: string;
  sourceBankId: BankId;
  targetBankId: BankId;
  targetCustomerId: string;
  amount: number;
  status: 'in_transit' | 'completed' | 'flagged' | 'under_review' | 'blocked';
  progress: number; // 0..1
  suspicious: boolean;
}

interface FraudGraph3DProps {
  transfers: NetworkTransferRenderItem[];
  selectedTxId: string | null;
  selectedBankId: BankId | 'ALL';
  selectedCustomerId: string | 'ALL';
  followMoney: boolean;
  isRunning: boolean;
  onSelectTx?: (id: string) => void;
  onSelectBank?: (bankId: BankId) => void;
  onSelectCustomer?: (customerId: string) => void;
}

interface ProjectedLabel {
  id: string;
  text: string;
  sub?: string;
  x: number;
  y: number;
  visible: boolean;
  highlight?: boolean;
}

const _projVec = new THREE.Vector3();
const _trackPos = new THREE.Vector3();
const _segVec = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();

function getBankPos(bankId: BankId): THREE.Vector3 {
  const b = BANK_SPECS.find((s) => s.id === bankId) ?? BANK_SPECS[0];
  return new THREE.Vector3(b.position[0], b.position[1], b.position[2]);
}

function getCustomerPosition(custId: string, bankId: BankId): THREE.Vector3 {
  const bPos = getBankPos(bankId);
  const bankCusts = BANK_CUSTOMERS.filter((c) => c.bankId === bankId);
  const idx = bankCusts.findIndex((c) => c.id === custId);

  // Deterministic angle facing outward/sideways from bank toward arena perimeter
  let baseAngle = Math.atan2(bPos.z, bPos.x);
  if (idx >= 0) {
    const offset = (idx - (bankCusts.length - 1) / 2) * 0.62;
    baseAngle += offset;
  } else {
    let h = 2166136261;
    for (let i = 0; i < custId.length; i++) {
      h ^= custId.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    baseAngle += (((h >>> 0) % 100) / 100 - 0.5) * 1.4;
  }

  const dist = 2.05;
  return new THREE.Vector3(
    bPos.x + Math.cos(baseAngle) * dist,
    0,
    bPos.z + Math.sin(baseAngle) * dist
  );
}

function buildCompositeBankMesh(
  spec: BankSpec,
  matDark: THREE.MeshStandardMaterial,
  matLight: THREE.MeshStandardMaterial,
  matTrim: THREE.MeshPhysicalMaterial,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; beaconRing: THREE.Mesh; hitBox: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(spec.position[0], 0, spec.position[2]);

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  // 1. Stepped Plinth Base
  const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 2.0), matDark);
  plinth1.position.y = 0.1;
  plinth1.castShadow = true;
  plinth1.receiveShadow = true;
  group.add(plinth1);

  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.16, 1.68), matLight);
  plinth2.position.y = 0.28;
  plinth2.castShadow = true;
  group.add(plinth2);

  // 2. Central Vault Tower Core (varies silhouette slightly per institution)
  const heightBonus =
    spec.id === 'BANK_A' ? 1.95 : spec.id === 'BANK_B' ? 2.15 : spec.id === 'BANK_C' ? 1.85 : 2.05;
  const vaultCore = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, heightBonus, 1.15),
    matDark
  );
  vaultCore.position.y = 0.36 + heightBonus / 2;
  vaultCore.castShadow = true;
  vaultCore.receiveShadow = true;
  group.add(vaultCore);

  // 3. Architectural Colonnade / Structural Steel Fins (4 corners + front columns)
  const colGeo = new THREE.CylinderGeometry(0.065, 0.075, heightBonus, 12);
  const colPositions: Array<[number, number]> = [
    [-0.78, -0.68],
    [0.78, -0.68],
    [-0.78, 0.68],
    [0.78, 0.68],
    [-0.28, 0.7],
    [0.28, 0.7],
  ];
  colPositions.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(colGeo, matLight);
    col.position.set(cx, 0.36 + heightBonus / 2, cz);
    col.castShadow = true;
    group.add(col);
  });

  // 4. Stepped Entablature Crown
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 1.56), matTrim);
  crown.position.y = 0.36 + heightBonus + 0.09;
  crown.castShadow = true;
  group.add(crown);

  // 5. Recessed Horizontal Vault Bands
  const bandGeo = new THREE.BoxGeometry(1.38, 0.04, 1.21);
  [0.85, 1.35, 1.85].forEach((by) => {
    if (by < 0.36 + heightBonus - 0.1) {
      const band = new THREE.Mesh(bandGeo, matTrim);
      band.position.y = by;
      group.add(band);
    }
  });

  // 6. Beacon Selection Crown Ring
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
    roughness: 0.25,
    metalness: 0.8,
  });
  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.028, 12, 48),
    beaconMat
  );
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.y = 0.36 + heightBonus + 0.28;
  group.add(beaconRing);

  // Hit proxy box for smooth raycasting
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, heightBonus + 0.9, 2.0),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = (heightBonus + 0.9) / 2;
  hitBox.userData = { entityType: 'bank', bankId: spec.id };
  hitBox.layers.enable(1);
  group.add(hitBox);

  return { group, beaconRing, hitBox };
}

function interpolateMultiHop(points: THREE.Vector3[], t: number, out: THREE.Vector3) {
  if (points.length < 2) {
    out.copy(points[0] ?? new THREE.Vector3());
    return;
  }
  const clamped = Math.min(0.9999, Math.max(0, t));
  const segCount = points.length - 1;
  const scaled = clamped * segCount;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;

  const p0 = points[idx];
  const p1 = points[idx + 1];
  out.lerpVectors(p0, p1, localT);
  // Subtle parabolic lift along transit segment
  out.y += Math.sin(localT * Math.PI) * 0.55;
}

export function FraudGraph3D({
  transfers,
  selectedTxId,
  selectedBankId,
  selectedCustomerId,
  followMoney,
  isRunning,
  onSelectTx,
  onSelectBank,
  onSelectCustomer,
}: FraudGraph3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const transfersRef = useRef(transfers);
  const selTxRef = useRef(selectedTxId);
  const selBankRef = useRef(selectedBankId);
  const selCustRef = useRef(selectedCustomerId);
  const followRef = useRef(followMoney);
  const runningRef = useRef(isRunning);
  const callbacksRef = useRef({ onSelectTx, onSelectBank, onSelectCustomer });
  const dirtyRef = useRef(true);

  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  useEffect(() => {
    transfersRef.current = transfers;
    dirtyRef.current = true;
  }, [transfers]);

  useEffect(() => {
    selTxRef.current = selectedTxId;
    dirtyRef.current = true;
  }, [selectedTxId]);

  useEffect(() => {
    selBankRef.current = selectedBankId;
  }, [selectedBankId]);

  useEffect(() => {
    selCustRef.current = selectedCustomerId;
  }, [selectedCustomerId]);

  followRef.current = followMoney;
  runningRef.current = isRunning;
  callbacksRef.current = { onSelectTx, onSelectBank, onSelectCustomer };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050506);
    scene.fog = new THREE.FogExp2(0x050506, 0.026);

    const w = container.clientWidth || 780;
    const h = container.clientHeight || 440;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
    camera.position.set(0, 9.2, 12.6);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.05;
    controls.minDistance = 5.5;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.target.set(0, 0.7, 0);

    let userInteracting = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
    });

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x101012, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(8, 14, 9);
    keyLight.castShadow = !softwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd4d4d8, 1.25);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    // Architectural Grid Floor
    const floorTex = createGridFloorTexture(renderer);
    floorTex.repeat.set(12, 12);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 20),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.86,
        metalness: 0.14,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const matDark = new THREE.MeshStandardMaterial({
      color: 0x161619,
      roughness: 0.45,
      metalness: 0.68,
    });
    const matLight = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.34,
      metalness: 0.42,
    });
    const matTrim = new THREE.MeshPhysicalMaterial({
      color: 0xe4e4e7,
      roughness: 0.22,
      metalness: 0.86,
      clearcoat: 0.6,
    });

    // Central Fraud Monitoring Core Tower at (0, 0, 0)
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    const coreShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    coreShadow.rotation.x = -Math.PI / 2;
    coreShadow.position.y = 0.018;
    coreGroup.add(coreShadow);

    const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.28, 32), matDark);
    coreBase.position.y = 0.14;
    coreBase.castShadow = true;
    coreGroup.add(coreBase);

    const vernierTex = createVernierRingTexture(renderer);
    const vernierDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.26, 48, 1, true),
      new THREE.MeshStandardMaterial({
        map: vernierTex,
        roughness: 0.35,
        metalness: 0.7,
        side: THREE.DoubleSide,
      })
    );
    vernierDrum.position.y = 0.44;
    coreGroup.add(vernierDrum);

    const coreSpire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.46, 2.35, 8),
      matTrim
    );
    coreSpire.position.y = 1.48;
    coreSpire.castShadow = true;
    coreGroup.add(coreSpire);

    const scannerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.025, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );
    scannerRing.rotation.x = Math.PI / 2;
    scannerRing.position.y = 1.35;
    coreGroup.add(scannerRing);

    const alertHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.02, 8, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.28,
      })
    );
    alertHalo.rotation.x = Math.PI / 2;
    alertHalo.position.y = 0.04;
    coreGroup.add(alertHalo);

    // 4 Bank Buildings + Bank->Core Clearing Channels
    const bankNodes = new Map<
      BankId,
      { group: THREE.Group; beaconRing: THREE.Mesh; hitBox: THREE.Mesh }
    >();
    const clickableMeshes: THREE.Object3D[] = [];

    BANK_SPECS.forEach((spec) => {
      const built = buildCompositeBankMesh(spec, matDark, matLight, matTrim, shadowTex);
      scene.add(built.group);
      bankNodes.set(spec.id, built);
      clickableMeshes.push(built.hitBox);

      // Trunk fiber line from Bank to Central Monitoring Core
      const bPos = new THREE.Vector3(spec.position[0], 0.22, spec.position[2]);
      const cPos = new THREE.Vector3(0, 0.22, 0);
      const trunkGeo = new THREE.BufferGeometry().setFromPoints([bPos, cPos]);
      const trunkLine = new THREE.Line(
        trunkGeo,
        new THREE.LineBasicMaterial({
          color: 0x71717a,
          transparent: true,
          opacity: 0.42,
        })
      );
      scene.add(trunkLine);
    });

    // Inter-bank Perimeter Clearing Ring
    const bankRingCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-4.4, 0.18, -3.4),
        new THREE.Vector3(4.4, 0.18, -3.4),
        new THREE.Vector3(4.4, 0.18, 3.4),
        new THREE.Vector3(-4.4, 0.18, 3.4),
      ],
      true
    );
    scene.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(bankRingCurve, 72, 0.015, 6, true),
        new THREE.MeshBasicMaterial({ color: 0x3f3f46, transparent: true, opacity: 0.55 })
      )
    );

    // 12 Customer Account Nodes tethered to their Home Banks
    const customerMeshes = new Map<
      string,
      { group: THREE.Group; crown: THREE.Mesh; ring: THREE.Mesh }
    >();

    BANK_CUSTOMERS.forEach((cust) => {
      const cPos = getCustomerPosition(cust.id, cust.bankId);
      const bPos = getBankPos(cust.bankId);

      // Tether line from customer node to bank plinth
      const tetherGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cPos.x, 0.14, cPos.z),
        new THREE.Vector3(bPos.x, 0.24, bPos.z),
      ]);
      scene.add(
        new THREE.Line(
          tetherGeo,
          new THREE.LineBasicMaterial({
            color: 0x52525b,
            transparent: true,
            opacity: 0.52,
          })
        )
      );

      const cGroup = new THREE.Group();
      cGroup.position.set(cPos.x, 0, cPos.z);

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 16), matDark);
      ped.position.y = 0.09;
      ped.castShadow = true;
      cGroup.add(ped);

      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xe4e4e7,
        emissive: 0xffffff,
        emissiveIntensity: 0.06,
        roughness: 0.3,
        metalness: 0.65,
      });
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crownMat);
      crown.position.y = 0.42;
      crown.castShadow = true;
      cGroup.add(crown);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.37, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.2,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      cGroup.add(ring);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 0.85, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.42;
      hit.userData = { entityType: 'customer', customerId: cust.id };
      hit.layers.enable(1);
      cGroup.add(hit);
      clickableMeshes.push(hit);

      scene.add(cGroup);
      customerMeshes.set(cust.id, { group: cGroup, crown, ring });
    });

    // Dynamic Transfer Group (Rebuilt cleanly when transactions list updates)
    const txLayerGroup = new THREE.Group();
    scene.add(txLayerGroup);

    interface ActiveVisualTx {
      item: NetworkTransferRenderItem;
      waypoints: THREE.Vector3[];
      packetMesh: THREE.Mesh;
      haloMesh: THREE.Mesh;
      tubeMesh: THREE.Mesh;
      hitCurveMesh: THREE.Mesh;
    }

    let activeVisuals: ActiveVisualTx[] = [];

    const packetGeoNormal = new THREE.SphereGeometry(0.09, 12, 12);
    const packetGeoAlert = new THREE.SphereGeometry(0.145, 14, 14);
    const haloGeo = new THREE.SphereGeometry(0.24, 12, 12);

    const rebuildTransferPaths = () => {
      while (txLayerGroup.children.length > 0) {
        const ch = txLayerGroup.children[0];
        txLayerGroup.remove(ch);
        disposeSceneObjects(ch);
      }
      activeVisuals = [];

      const items = transfersRef.current.slice(0, 22);
      const selectedId = selTxRef.current;

      items.forEach((tx, idx) => {
        const pSrcCust = getCustomerPosition(tx.sourceCustomerId, tx.sourceBankId);
        const pSrcBank = getBankPos(tx.sourceBankId);
        const pCore = new THREE.Vector3(0, tx.suspicious ? 1.55 : 0.72, 0);
        const pDstBank = getBankPos(tx.targetBankId);
        const pDstCust = getCustomerPosition(tx.targetCustomerId, tx.targetBankId);

        const waypoints = [
          new THREE.Vector3(pSrcCust.x, 0.42, pSrcCust.z),
          new THREE.Vector3(pSrcBank.x, 1.05, pSrcBank.z),
          ...(tx.sourceBankId !== tx.targetBankId ? [pCore] : []),
          new THREE.Vector3(pDstBank.x, 1.05, pDstBank.z),
          new THREE.Vector3(pDstCust.x, 0.42, pDstCust.z),
        ];

        // Smooth multi-hop spline elevated for crisp reading
        const curve = new THREE.CatmullRomCurve3(waypoints);
        const isSel = tx.id === selectedId;
        const isAlert = tx.suspicious || tx.status === 'flagged' || tx.status === 'blocked';

        const tubeRadius = isSel ? 0.042 : isAlert ? 0.032 : 0.015;
        const tubeGeo = new THREE.TubeGeometry(curve, 36, tubeRadius, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: isSel || isAlert ? 0xffffff : 0x71717a,
          transparent: true,
          opacity: isSel ? 0.96 : isAlert ? 0.78 : 0.34,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        txLayerGroup.add(tubeMesh);

        // Thicker invisible tube for accurate transaction clicking
        const hitGeo = new THREE.TubeGeometry(curve, 20, 0.18, 6, false);
        const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
        hitMesh.userData = { entityType: 'tx', txId: tx.id };
        hitMesh.layers.enable(1);
        txLayerGroup.add(hitMesh);

        const packetMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: isSel ? 1.0 : isAlert ? 0.85 : 0.45,
          roughness: 0.15,
        });
        const packetMesh = new THREE.Mesh(
          isAlert || isSel ? packetGeoAlert : packetGeoNormal,
          packetMat
        );
        // Set initial offset stagger if already completed
        const initialProgress =
          tx.status === 'in_transit' ? tx.progress : ((idx * 0.23) % 1);
        interpolateMultiHop(waypoints, initialProgress, _trackPos);
        packetMesh.position.copy(_trackPos);
        txLayerGroup.add(packetMesh);

        const haloMesh = new THREE.Mesh(
          haloGeo,
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: isSel ? 0.36 : isAlert ? 0.24 : 0.0,
          })
        );
        haloMesh.position.copy(_trackPos);
        txLayerGroup.add(haloMesh);

        activeVisuals.push({
          item: tx,
          waypoints,
          packetMesh,
          haloMesh,
          tubeMesh,
          hitCurveMesh: hitMesh,
        });
      });

      dirtyRef.current = false;
    };

    rebuildTransferPaths();

    // Pointer Raycasting
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const txHits = activeVisuals.map((v) => v.hitCurveMesh);
      const hits = raycaster.intersectObjects([...clickableMeshes, ...txHits], false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud?.entityType === 'bank' && ud.bankId) {
          userInteracting = false;
          callbacksRef.current.onSelectBank?.(ud.bankId);
        } else if (ud?.entityType === 'customer' && ud.customerId) {
          userInteracting = false;
          callbacksRef.current.onSelectCustomer?.(ud.customerId);
        } else if (ud?.entityType === 'tx' && ud.txId) {
          userInteracting = false;
          callbacksRef.current.onSelectTx?.(ud.txId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastLabelPush = 0;

    const projectOverlayLabels = (elapsed: number) => {
      if (elapsed - lastLabelPush < 0.08) return;
      lastLabelPush = elapsed;

      const rectW = renderer.domElement.clientWidth || 1;
      const rectH = renderer.domElement.clientHeight || 1;
      const nextLabels: ProjectedLabel[] = [];

      const pushProj = (
        id: string,
        text: string,
        sub: string | undefined,
        worldPos: THREE.Vector3,
        highlight?: boolean
      ) => {
        _projVec.copy(worldPos).project(camera);
        const visible =
          _projVec.z > -1 &&
          _projVec.z < 1 &&
          _projVec.x > -0.92 &&
          _projVec.x < 0.92 &&
          _projVec.y > -0.88 &&
          _projVec.y < 0.88;
        nextLabels.push({
          id,
          text,
          sub,
          x: ((_projVec.x + 1) / 2) * rectW,
          y: ((-_projVec.y + 1) / 2) * rectH,
          visible,
          highlight,
        });
      };

      BANK_SPECS.forEach((b) => {
        pushProj(
          b.id,
          b.shortCode,
          b.name.split('·')[1]?.trim(),
          new THREE.Vector3(b.position[0], 2.75, b.position[2]),
          selBankRef.current === b.id
        );
      });
      pushProj(
        'CORE',
        'FRAUD MONITOR',
        'Central Inspection Spire',
        new THREE.Vector3(0, 2.85, 0),
        activeVisuals.some((v) => v.item.suspicious)
      );

      if (selCustRef.current !== 'ALL') {
        const cust = BANK_CUSTOMERS.find((c) => c.id === selCustRef.current);
        if (cust) {
          const cp = getCustomerPosition(cust.id, cust.bankId);
          pushProj(cust.id, cust.label, `₹${cust.baselineAmount} avg`, new THREE.Vector3(cp.x, 0.95, cp.z), true);
        }
      }

      setLabels(nextLabels);
    };

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      if (dirtyRef.current) {
        rebuildTransferPaths();
      }

      // Spin Monitoring Spire vernier & scanner sweep
      vernierDrum.rotation.y += delta * 0.38;
      scannerRing.position.y = 1.15 + Math.sin(elapsed * 2.1) * 0.55;
      const hasAnyAlert = activeVisuals.some(
        (v) => v.item.suspicious || v.item.status === 'flagged'
      );
      (alertHalo.material as THREE.MeshBasicMaterial).opacity = hasAnyAlert
        ? 0.45 + Math.sin(elapsed * 4.5) * 0.2
        : 0.16;

      // Bank beacon highlight
      BANK_SPECS.forEach((b) => {
        const node = bankNodes.get(b.id);
        if (!node) return;
        const active = selBankRef.current === b.id;
        const bMat = node.beaconRing.material as THREE.MeshStandardMaterial;
        bMat.emissiveIntensity = active ? 0.9 : 0.15;
        node.beaconRing.rotation.z += delta * (active ? 1.8 : 0.4);
      });

      // Customer node rotation & highlight
      BANK_CUSTOMERS.forEach((c) => {
        const node = customerMeshes.get(c.id);
        if (!node) return;
        const active = selCustRef.current === c.id;
        node.crown.rotation.y += delta * (active ? 2.6 : 0.7);
        const cMat = node.crown.material as THREE.MeshStandardMaterial;
        cMat.emissiveIntensity = active ? 0.95 : 0.08;
        (node.ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.9 : 0.2;
      });

      // Animate packets along multi-hop paths
      let trackedVisual: ActiveVisualTx | null = null;
      activeVisuals.forEach((vis, i) => {
        if (vis.item.id === selTxRef.current) {
          trackedVisual = vis;
        }
        const rawT =
          vis.item.status === 'in_transit'
            ? vis.item.progress
            : runningRef.current
            ? (elapsed * (vis.item.suspicious ? 0.42 : 0.26) + i * 0.17) % 1
            : (i * 0.17 + 0.5) % 1;

        interpolateMultiHop(vis.waypoints, rawT, _segVec);
        vis.packetMesh.position.copy(_segVec);
        vis.haloMesh.position.copy(_segVec);
        if (vis.item.status === 'blocked') {
          vis.packetMesh.scale.setScalar(0.65);
        } else {
          vis.packetMesh.scale.setScalar(1);
        }
      });

      // Camera Follow Money Movement when enabled & not dragging
      if (followRef.current && trackedVisual && !userInteracting) {
        const targetVec = (trackedVisual as ActiveVisualTx).packetMesh.position;
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetVec.x, 4.2, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetVec.y + 0.35, 4.2, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetVec.z, 4.2, delta);

        _desiredCam.set(targetVec.x + 3.2, Math.max(3.6, targetVec.y + 3.4), targetVec.z + 4.8);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCam.x, 2.8, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCam.y, 2.8, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCam.z, 2.8, delta);
      } else if (selBankRef.current !== 'ALL' && !followRef.current && !userInteracting) {
        const bp = getBankPos(selBankRef.current);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, bp.x * 0.65, 3.0, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, bp.z * 0.65, 3.0, delta);
      }

      controls.update();
      renderer.render(scene, camera);
      projectOverlayLabels(elapsed);
    });
    loop.start();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const cw = container.clientWidth || 1;
      const ch = container.clientHeight || 1;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    });
    ro.observe(container);

    return () => {
      loop.stop();
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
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
    <div className="relative w-full h-full overflow-hidden bg-[#050506]">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Banking & Financial Transaction Network"
      />

      {/* Projected 3D Architectural Node Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) =>
          lbl.visible ? (
            <div
              key={lbl.id}
              style={{
                transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -100%)`,
              }}
              className={`absolute top-0 left-0 px-2 py-1 border text-[10px] font-mono leading-tight whitespace-nowrap transition-opacity ${
                lbl.highlight
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#09090A]/85 text-zinc-200 border-white/25'
              }`}
            >
              <div>{lbl.text}</div>
              {lbl.sub && (
                <div className={lbl.highlight ? 'text-zinc-700' : 'text-zinc-500'}>
                  {lbl.sub}
                </div>
              )}
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
