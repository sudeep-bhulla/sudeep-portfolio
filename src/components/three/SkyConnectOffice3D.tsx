import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  applyStudioEnvironment,
  createContactShadowTexture,
  createGridFloorTexture,
  createMonochromeRenderer,
  createPacedRenderLoop,
  disposeSceneObjects,
  isSoftwareWebGL,
} from '@/src/lib/threeUtils';

export type DepartmentId = 'All' | 'AI & ML' | 'Platform' | 'Product' | 'Operations';
export type OfficeCameraPreset =
  | 'overview'
  | 'reception'
  | 'workspace'
  | 'conference'
  | 'cabins';

export type EmployeeActivity = 'typing' | 'walking' | 'conversing' | 'conference';

export interface OfficeAvatarSpec {
  id: string;
  name: string;
  role: string;
  department: Exclude<DepartmentId, 'All'>;
  roomLabel: string;
  activity: EmployeeActivity;
  basePos: [number, number, number]; // ground/mezzanine feet pos
  facingYaw: number;
  walkTarget?: [number, number, number];
}

export interface LiveCommunicationArc {
  id: string;
  fromId: string;
  toIds: string[];
  kind: 'message' | 'meeting';
  createdAt: number;
}

export const OFFICE_AVATARS: OfficeAvatarSpec[] = [
  {
    id: 'emp-1',
    name: 'Aarav Menon',
    role: 'Staff ML Architect',
    department: 'AI & ML',
    roomLabel: 'AI & ML Desk Bay',
    activity: 'typing',
    basePos: [-4.6, 0, -1.7],
    facingYaw: Math.PI,
  },
  {
    id: 'emp-2',
    name: 'Diya Kulkarni',
    role: 'Computer Vision Lead',
    department: 'AI & ML',
    roomLabel: 'Glass Conference Room (2F)',
    activity: 'conference',
    basePos: [-3.3, 2.6, -3.6],
    facingYaw: Math.PI * 0.35,
  },
  {
    id: 'emp-3',
    name: 'Rohan Iyer',
    role: 'Research Engineer',
    department: 'AI & ML',
    roomLabel: 'Corridor · AI & ML → Atrium',
    activity: 'walking',
    basePos: [-2.4, 0, -0.8],
    facingYaw: 0,
    walkTarget: [-2.4, 0, 2.6],
  },
  {
    id: 'emp-4',
    name: 'Meera Nair',
    role: 'Principal Systems Engineer',
    department: 'Platform',
    roomLabel: 'Platform Desk Bay',
    activity: 'typing',
    basePos: [3.6, 0, -1.7],
    facingYaw: Math.PI,
  },
  {
    id: 'emp-5',
    name: 'Kabir Verma',
    role: 'Backend Infrastructure',
    department: 'Platform',
    roomLabel: 'Glass Conference Room (2F)',
    activity: 'conference',
    basePos: [-1.8, 2.6, -3.6],
    facingYaw: -Math.PI * 0.35,
  },
  {
    id: 'emp-6',
    name: 'Ananya Deshmukh',
    role: 'Distributed Systems Lead',
    department: 'Platform',
    roomLabel: 'Atrium Collab Lounge',
    activity: 'conversing',
    basePos: [1.1, 0, 1.5],
    facingYaw: -Math.PI * 0.5,
  },
  {
    id: 'emp-7',
    name: 'Vikram Rao',
    role: 'Product Design Director',
    department: 'Product',
    roomLabel: 'Manager Cabin B (2F)',
    activity: 'conference',
    basePos: [2.8, 2.6, -3.5],
    facingYaw: 0,
  },
  {
    id: 'emp-8',
    name: 'Neha Kapoor',
    role: 'Frontend Systems Lead',
    department: 'Product',
    roomLabel: 'Product Desk Bay',
    activity: 'typing',
    basePos: [-4.6, 0, 1.7],
    facingYaw: Math.PI,
  },
  {
    id: 'emp-9',
    name: 'Siddharth Joshi',
    role: 'Interaction Engineer',
    department: 'Product',
    roomLabel: 'Glass Conference Room (2F)',
    activity: 'conference',
    basePos: [-2.55, 2.6, -2.5],
    facingYaw: Math.PI,
  },
  {
    id: 'emp-10',
    name: 'Priya Krishnan',
    role: 'Operations & Telemetry',
    department: 'Operations',
    roomLabel: 'Reception Atrium',
    activity: 'typing',
    basePos: [0.0, 0, 4.45],
    facingYaw: 0,
  },
  {
    id: 'emp-11',
    name: 'Arjun Patel',
    role: 'Release Coordinator',
    department: 'Operations',
    roomLabel: 'Operations Desk Bay',
    activity: 'walking',
    basePos: [2.1, 0, 1.9],
    facingYaw: Math.PI,
    walkTarget: [4.6, 0, 1.9],
  },
  {
    id: 'emp-12',
    name: 'Tara Sen',
    role: 'Workspace Administrator',
    department: 'Operations',
    roomLabel: 'Atrium Collab Lounge',
    activity: 'conversing',
    basePos: [0.35, 0, 1.5],
    facingYaw: Math.PI * 0.5,
  },
];

interface CameraPresetSpec {
  pos: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: Record<OfficeCameraPreset, CameraPresetSpec> = {
  overview: { pos: [0, 9.6, 13.4], target: [0, 1.1, -0.4] },
  reception: { pos: [3.2, 3.2, 8.8], target: [0, 0.8, 3.8] },
  workspace: { pos: [-7.5, 5.4, 5.2], target: [0, 0.6, 0.2] },
  conference: { pos: [-5.6, 5.6, 0.8], target: [-2.55, 3.2, -3.2] },
  cabins: { pos: [6.4, 5.6, 0.9], target: [2.8, 3.2, -3.2] },
};

interface ProjectedRoomLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
  highlight?: boolean;
}

interface CharacterRig {
  spec: OfficeAvatarSpec;
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Mesh;
  selectRing: THREE.Mesh;
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _orbPos = new THREE.Vector3();

function buildCompositeHumanRig(
  spec: OfficeAvatarSpec,
  matBody: THREE.MeshStandardMaterial,
  matHead: THREE.MeshStandardMaterial,
  matLimb: THREE.MeshStandardMaterial
): CharacterRig {
  const root = new THREE.Group();
  root.position.set(spec.basePos[0], spec.basePos[1], spec.basePos[2]);
  root.rotation.y = spec.facingYaw;

  const isSitting = spec.activity === 'typing' || spec.activity === 'conference';
  const hipOffset = isSitting ? -0.18 : 0;

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.18), matBody);
  torso.position.y = 0.72 + hipOffset;
  torso.castShadow = true;
  root.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), matHead);
  head.position.y = 1.09 + hipOffset;
  head.castShadow = true;
  root.add(head);

  // Articulated Arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.9 + hipOffset, 0);
    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 4, 8), matLimb);
    armMesh.position.y = -0.15;
    armMesh.castShadow = true;
    pivot.add(armMesh);
    root.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  if (isSitting) {
    leftArm.rotation.x = -0.95;
    rightArm.rotation.x = -0.95;
  }

  // Articulated Legs
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.085, 0.48 + hipOffset, 0);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 4, 8), matLimb);
    legMesh.position.y = -0.22;
    legMesh.castShadow = true;
    pivot.add(legMesh);
    if (isSitting) {
      pivot.rotation.x = -Math.PI / 2.2;
    }
    root.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Ground selection disc
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.14,
    })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.025;
  root.add(selectRing);

  // Dedicated invisible click proxy on Layer 1
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 1.35, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.position.y = 0.68;
  hit.userData = { entityType: 'employee', employeeId: spec.id, department: spec.department };
  hit.layers.enable(1);
  root.add(hit);

  return { spec, root, leftArm, rightArm, leftLeg, rightLeg, head, selectRing };
}

function addWorkstationCluster(
  parent: THREE.Scene,
  x: number,
  z: number,
  matDesk: THREE.MeshStandardMaterial,
  matFrame: THREE.MeshStandardMaterial,
  matScreen: THREE.MeshStandardMaterial
) {
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.78), matDesk);
  desk.position.set(x, 0.56, z);
  desk.castShadow = true;
  desk.receiveShadow = true;
  parent.add(desk);

  [-0.78, 0.78].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.68), matFrame);
    leg.position.set(x + lx, 0.27, z);
    parent.add(leg);
  });

  // Monitor + Stand
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), matFrame);
  stand.position.set(x, 0.68, z - 0.15);
  parent.add(stand);

  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.03), matScreen);
  monitor.position.set(x, 0.86, z - 0.14);
  parent.add(monitor);

  // Desk chair behind desk
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), matFrame);
  chairSeat.position.set(x, 0.36, z + 0.45);
  parent.add(chairSeat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.44, 0.06), matFrame);
  chairBack.position.set(x, 0.58, z + 0.64);
  parent.add(chairBack);
}

interface SkyConnectOffice3DProps {
  selectedDept: DepartmentId;
  selectedEmployeeId: string;
  cameraPreset: OfficeCameraPreset;
  activeSignals: LiveCommunicationArc[];
  onSelectDept: (dept: DepartmentId) => void;
  onSelectEmployee: (empId: string) => void;
}

export function SkyConnectOffice3D({
  selectedDept,
  selectedEmployeeId,
  cameraPreset,
  activeSignals,
  onSelectDept,
  onSelectEmployee,
}: SkyConnectOffice3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const deptRef = useRef(selectedDept);
  const empRef = useRef(selectedEmployeeId);
  const presetRef = useRef(cameraPreset);
  const signalsRef = useRef(activeSignals);
  const callbacksRef = useRef({ onSelectDept, onSelectEmployee });

  const [roomLabels, setRoomLabels] = useState<ProjectedRoomLabel[]>([]);

  const tweenActiveRef = useRef(false);

  useEffect(() => {
    deptRef.current = selectedDept;
  }, [selectedDept]);

  useEffect(() => {
    empRef.current = selectedEmployeeId;
  }, [selectedEmployeeId]);

  useEffect(() => {
    presetRef.current = cameraPreset;
    tweenActiveRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    signalsRef.current = activeSignals;
  }, [activeSignals]);

  callbacksRef.current = { onSelectDept, onSelectEmployee };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050506);
    scene.fog = new THREE.FogExp2(0x050506, 0.022);

    const w = container.clientWidth || 780;
    const h = container.clientHeight || 440;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.05;
    controls.minDistance = 4.2;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(...CAMERA_PRESETS.overview.target);

    controls.addEventListener('start', () => {
      tweenActiveRef.current = false;
    });

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x151518, 0.95));
    const key = new THREE.DirectionalLight(0xffffff, 2.25);
    key.position.set(8, 15, 10);
    key.castShadow = !softwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xe4e4e7, 1.2);
    rim.position.set(-9, 7, -8);
    scene.add(rim);

    // Ground Floor Slab + Grid
    const floorTex = createGridFloorTexture(renderer);
    floorTex.repeat.set(12, 10);
    const groundFloor = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.16, 11.8),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.82,
        metalness: 0.16,
      })
    );
    groundFloor.position.set(0, -0.08, 0);
    groundFloor.receiveShadow = true;
    scene.add(groundFloor);

    const shadowTex = createContactShadowTexture();
    const matDark = new THREE.MeshStandardMaterial({ color: 0x161619, roughness: 0.5, metalness: 0.6 });
    const matSlab = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.6, metalness: 0.35 });
    const matLight = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.35, metalness: 0.25 });
    const matScreen = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const matGlass = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });

    // 1. Ground Floor Reception Atrium (z = 4.1)
    const receptionDesk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.68), matLight);
    receptionDesk.position.set(0, 0.425, 3.9);
    receptionDesk.castShadow = true;
    scene.add(receptionDesk);

    const recMon = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.04), matScreen);
    recMon.position.set(0, 1.02, 3.85);
    scene.add(recMon);

    // Waiting Lounge Bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.62), matDark);
    bench.position.set(-4.2, 0.18, 4.3);
    bench.castShadow = true;
    scene.add(bench);

    // 2. Open Workspace Desks & Department Zones (Ground Floor)
    const deptFloors = new Map<Exclude<DepartmentId, 'All'>, THREE.Mesh>();
    const deptClickables: THREE.Object3D[] = [];
    const zoneSpecs: Array<{
      id: Exclude<DepartmentId, 'All'>;
      x: number;
      z: number;
    }> = [
      { id: 'AI & ML', x: -4.2, z: -2.0 },
      { id: 'Platform', x: 4.2, z: -2.0 },
      { id: 'Product', x: -4.2, z: 1.4 },
      { id: 'Operations', x: 4.2, z: 1.4 },
    ];

    zoneSpecs.forEach((zSpec) => {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(3.9, 0.04, 2.7),
        new THREE.MeshStandardMaterial({
          color: 0x26262a,
          roughness: 0.65,
          metalness: 0.25,
        })
      );
      pad.position.set(zSpec.x, 0.02, zSpec.z);
      pad.receiveShadow = true;
      pad.userData = { entityType: 'dept', department: zSpec.id };
      pad.layers.enable(1);
      scene.add(pad);
      deptFloors.set(zSpec.id, pad);
      deptClickables.push(pad);

      // Two desk workstations per department bay
      addWorkstationCluster(scene, zSpec.x - 0.55, zSpec.z - 0.15, matLight, matDark, matScreen);
      addWorkstationCluster(scene, zSpec.x + 1.05, zSpec.z - 0.15, matLight, matDark, matScreen);
    });

    // Collab lounge table in atrium center
    const loungeTable = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.65, 0.55, 24), matDark);
    loungeTable.position.set(0.72, 0.275, 1.5);
    loungeTable.castShadow = true;
    scene.add(loungeTable);

    // 3. Multi-Floor Upper Mezzanine (y = 2.6) + Glass Balustrade + Structural Columns
    const mezzSlab = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.18, 4.4), matSlab);
    mezzSlab.position.set(0, 2.52, -3.4);
    mezzSlab.castShadow = true;
    mezzSlab.receiveShadow = true;
    scene.add(mezzSlab);

    // Support Columns for Mezzanine
    [-5.9, -1.8, 1.8, 5.9].forEach((cx) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.5, 12), matDark);
      pillar.position.set(cx, 1.25, -1.35);
      pillar.castShadow = true;
      scene.add(pillar);
    });

    // Mezzanine Glass Railing
    const railing = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.72, 0.05), matGlass);
    railing.position.set(0, 2.96, -1.25);
    railing.renderOrder = 3;
    scene.add(railing);

    // Glass Elevator Shaft & Animated Cab at (0, y, -4.6)
    const shaftGlass = new THREE.Mesh(new THREE.BoxGeometry(1.3, 5.2, 1.3), matGlass);
    shaftGlass.position.set(0, 2.6, -4.7);
    shaftGlass.renderOrder = 4;
    scene.add(shaftGlass);

    const elevatorCab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.95), matLight);
    elevatorCab.position.set(0, 0.85, -4.7);
    scene.add(elevatorCab);

    // Staircase steps linking Ground Floor (z = -0.6 -> -1.4) to Mezzanine
    for (let s = 0; s < 8; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.34), matDark);
      step.position.set(0, 0.16 + s * 0.32, 0.6 - s * 0.34);
      step.castShadow = true;
      scene.add(step);
    }

    // 4. Upper Mezzanine Rooms: Glass Conference Room (Left) & Manager Cabins (Right)
    // Glass Conference Room Enclosure
    const confWallFront = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 0.06), matGlass);
    confWallFront.position.set(-2.6, 3.55, -1.75);
    confWallFront.renderOrder = 5;
    scene.add(confWallFront);

    const confWallSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 3.3), matGlass);
    confWallSide.position.set(-0.4, 3.55, -3.4);
    confWallSide.renderOrder = 5;
    scene.add(confWallSide);

    const confTable = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 28), matLight);
    confTable.scale.set(1.35, 1, 0.78);
    confTable.position.set(-2.55, 3.16, -3.2);
    confTable.castShadow = true;
    scene.add(confTable);

    const confDisplay = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.06), matScreen);
    confDisplay.position.set(-2.55, 3.7, -5.15);
    scene.add(confDisplay);

    // Manager Cabins (Right Wing on 2F)
    const cabinWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.9, 0.06), matGlass);
    cabinWall.position.set(3.2, 3.55, -1.75);
    cabinWall.renderOrder = 5;
    scene.add(cabinWall);

    addWorkstationCluster(scene, 2.8, -3.2, matLight, matDark, matScreen);
    // Elevate manager desk to Mezzanine level (2.6)
    const mgrDesk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.85), matLight);
    mgrDesk.position.set(2.8, 3.18, -3.0);
    scene.add(mgrDesk);
    const mgrScreen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.04), matScreen);
    mgrScreen.position.set(2.8, 3.45, -2.85);
    scene.add(mgrScreen);

    // 5. Build 12 Composite 3D Human Employees
    const rigs: CharacterRig[] = [];
    const empClickables: THREE.Object3D[] = [];
    const matEmpBody = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.48, metalness: 0.25 });
    const matEmpHead = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.35, metalness: 0.15 });
    const matEmpLimb = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, roughness: 0.45, metalness: 0.2 });

    OFFICE_AVATARS.forEach((spec) => {
      const rig = buildCompositeHumanRig(spec, matEmpBody, matEmpHead, matEmpLimb);
      scene.add(rig.root);
      rigs.push(rig);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.85),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.45,
        })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      rig.root.add(shadow);

      rig.root.traverse((ch) => {
        if (ch.userData?.entityType === 'employee') {
          empClickables.push(ch);
        }
      });
    });

    // Live Communication Signal Layer
    const signalGroup = new THREE.Group();
    scene.add(signalGroup);

    const signalOrbPool: Array<{ orb: THREE.Mesh; line: THREE.Line }> = [];
    for (let i = 0; i < 6; i++) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const line = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
      );
      line.visible = false;
      signalGroup.add(line);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 0.9,
        })
      );
      orb.visible = false;
      signalGroup.add(orb);
      signalOrbPool.push({ orb, line });
    }

    // Raycasting
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downPt = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const empHits = raycaster.intersectObjects(empClickables, false);
      if (empHits.length > 0) {
        const empId = empHits[0].object.userData?.employeeId;
        if (empId) {
          callbacksRef.current.onSelectEmployee(empId);
          return;
        }
      }

      const deptHits = raycaster.intersectObjects(deptClickables, false);
      if (deptHits.length > 0) {
        const dId = deptHits[0].object.userData?.department;
        if (dId) callbacksRef.current.onSelectDept(dId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastLabelSync = 0;

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      // Smooth Camera Preset Transition
      if (tweenActiveRef.current) {
        const spec = CAMERA_PRESETS[presetRef.current];
        camera.position.x = THREE.MathUtils.damp(camera.position.x, spec.pos[0], 4.2, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, spec.pos[1], 4.2, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, spec.pos[2], 4.2, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, spec.target[0], 4.2, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, spec.target[1], 4.2, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, spec.target[2], 4.2, delta);

        const distLeft =
          Math.abs(camera.position.x - spec.pos[0]) +
          Math.abs(camera.position.y - spec.pos[1]) +
          Math.abs(camera.position.z - spec.pos[2]);
        if (distLeft < 0.04) {
          tweenActiveRef.current = false;
        }
      }

      // Highlight selected department pad
      deptFloors.forEach((pad, dId) => {
        const mat = pad.material as THREE.MeshStandardMaterial;
        mat.color.setHex(deptRef.current === dId ? 0x52525b : 0x26262a);
      });

      // Animate glass elevator cab between ground and 2F mezzanine
      const elevWave = 0.5 - 0.5 * Math.cos(elapsed * 0.45);
      elevatorCab.position.y = 0.85 + elevWave * 2.55;

      // Animate all 12 human avatars
      rigs.forEach((rig, idx) => {
        const isSelected = rig.spec.id === empRef.current;
        const inDept =
          deptRef.current === 'All' || rig.spec.department === deptRef.current;

        (rig.selectRing.material as THREE.MeshBasicMaterial).opacity = isSelected
          ? 0.95
          : inDept
          ? 0.22
          : 0.05;
        rig.selectRing.scale.setScalar(isSelected ? 1.25 : 1);

        if (rig.spec.activity === 'walking' && rig.spec.walkTarget) {
          const ping = 0.5 - 0.5 * Math.cos(elapsed * 0.52 + idx);
          const returning = Math.sin(elapsed * 0.52 + idx) < 0;
          _pA.set(...rig.spec.basePos);
          _pB.set(...rig.spec.walkTarget);
          rig.root.position.lerpVectors(_pA, _pB, ping);
          rig.root.lookAt(returning ? _pA : _pB);

          const stride = Math.sin(elapsed * 6.2 + idx) * 0.45;
          rig.leftLeg.rotation.x = stride;
          rig.rightLeg.rotation.x = -stride;
          rig.leftArm.rotation.x = -stride * 0.7;
          rig.rightArm.rotation.x = stride * 0.7;
        } else if (rig.spec.activity === 'typing') {
          rig.leftArm.rotation.x = -0.95 + Math.sin(elapsed * 9 + idx) * 0.12;
          rig.rightArm.rotation.x = -0.95 + Math.cos(elapsed * 8.5 + idx) * 0.12;
          rig.head.rotation.y = Math.sin(elapsed * 1.1 + idx) * 0.15;
        } else if (rig.spec.activity === 'conversing') {
          rig.leftArm.rotation.x = -0.35 + Math.sin(elapsed * 2.8 + idx) * 0.22;
          rig.rightArm.rotation.x = -0.45 + Math.cos(elapsed * 2.4 + idx) * 0.25;
          rig.head.rotation.y = Math.sin(elapsed * 1.7 + idx) * 0.2;
        } else {
          // conference
          rig.head.rotation.y = Math.sin(elapsed * 0.9 + idx * 1.3) * 0.28;
          rig.rightArm.rotation.x = -0.75 + Math.sin(elapsed * 1.8 + idx) * 0.12;
        }
      });

      // Animate active SkyConnect message arcs (plus ambient heartbeat channel traffic)
      const now = Date.now();
      const recentSignals = signalsRef.current.filter((s) => now - s.createdAt < 9000);
      const displayArcs: Array<{ from: OfficeAvatarSpec; to: OfficeAvatarSpec; speed: number }> = [];

      recentSignals.forEach((sig) => {
        const from = OFFICE_AVATARS.find((e) => e.id === sig.fromId);
        if (!from) return;
        sig.toIds.forEach((tid) => {
          const to = OFFICE_AVATARS.find((e) => e.id === tid);
          if (to && displayArcs.length < signalOrbPool.length) {
            displayArcs.push({ from, to, speed: sig.kind === 'meeting' ? 0.85 : 1.05 });
          }
        });
      });

      // Keep 2 ambient inter-department threads visible when user hasn't triggered one recently
      if (displayArcs.length === 0) {
        displayArcs.push({ from: OFFICE_AVATARS[0], to: OFFICE_AVATARS[3], speed: 0.45 });
        displayArcs.push({ from: OFFICE_AVATARS[6], to: OFFICE_AVATARS[1], speed: 0.4 });
      }

      signalOrbPool.forEach((slot, sIdx) => {
        const arc = displayArcs[sIdx];
        if (!arc) {
          slot.line.visible = false;
          slot.orb.visible = false;
          return;
        }

        const fromRig = rigs.find((r) => r.spec.id === arc.from.id);
        const toRig = rigs.find((r) => r.spec.id === arc.to.id);
        if (!fromRig || !toRig) return;

        _pA.copy(fromRig.root.position);
        _pA.y += 1.25;
        _pB.copy(toRig.root.position);
        _pB.y += 1.25;

        const pts: THREE.Vector3[] = [];
        const segs = 16;
        for (let k = 0; k <= segs; k++) {
          const t = k / segs;
          const v = new THREE.Vector3().lerpVectors(_pA, _pB, t);
          v.y += Math.sin(t * Math.PI) * 1.45;
          pts.push(v);
        }
        slot.line.geometry.setFromPoints(pts);
        slot.line.visible = true;

        const u = (elapsed * arc.speed + sIdx * 0.31) % 1;
        _orbPos.lerpVectors(_pA, _pB, u);
        _orbPos.y += Math.sin(u * Math.PI) * 1.45;
        slot.orb.position.copy(_orbPos);
        slot.orb.visible = true;
      });

      controls.update();
      renderer.render(scene, camera);

      if (elapsed - lastLabelSync > 0.1) {
        lastLabelSync = elapsed;
        const rw = renderer.domElement.clientWidth || 1;
        const rh = renderer.domElement.clientHeight || 1;
        const labelAnchors: Array<{
          id: string;
          text: string;
          pos: THREE.Vector3;
          highlight?: boolean;
        }> = [
          { id: 'rec', text: 'RECEPTION (1F)', pos: new THREE.Vector3(0, 1.45, 4.1) },
          {
            id: 'ai',
            text: 'AI & ML BAY',
            pos: new THREE.Vector3(-4.2, 1.35, -2.0),
            highlight: deptRef.current === 'AI & ML',
          },
          {
            id: 'plat',
            text: 'PLATFORM BAY',
            pos: new THREE.Vector3(4.2, 1.35, -2.0),
            highlight: deptRef.current === 'Platform',
          },
          {
            id: 'prod',
            text: 'PRODUCT BAY',
            pos: new THREE.Vector3(-4.2, 1.35, 1.4),
            highlight: deptRef.current === 'Product',
          },
          {
            id: 'ops',
            text: 'OPERATIONS',
            pos: new THREE.Vector3(4.2, 1.35, 1.4),
            highlight: deptRef.current === 'Operations',
          },
          {
            id: 'conf',
            text: 'CONFERENCE ROOM (2F)',
            pos: new THREE.Vector3(-2.55, 4.25, -3.2),
            highlight: presetRef.current === 'conference',
          },
          {
            id: 'mgr',
            text: 'MANAGER CABINS (2F)',
            pos: new THREE.Vector3(2.8, 4.25, -3.2),
            highlight: presetRef.current === 'cabins',
          },
        ];

        const activeRig = rigs.find((r) => r.spec.id === empRef.current);
        if (activeRig) {
          labelAnchors.push({
            id: 'sel-emp',
            text: `${activeRig.spec.name} · ${activeRig.spec.role}`,
            pos: activeRig.root.position.clone().add(new THREE.Vector3(0, 1.55, 0)),
            highlight: true,
          });
        }

        const projected: ProjectedRoomLabel[] = labelAnchors.map((a) => {
          _proj.copy(a.pos).project(camera);
          return {
            id: a.id,
            text: a.text,
            x: ((_proj.x + 1) / 2) * rw,
            y: ((-_proj.y + 1) / 2) * rh,
            visible:
              _proj.z > -1 &&
              _proj.z < 1 &&
              _proj.x > -0.92 &&
              _proj.x < 0.92 &&
              _proj.y > -0.88 &&
              _proj.y < 0.88,
            highlight: a.highlight,
          };
        });
        setRoomLabels(projected);
      }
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
        aria-label="Interactive 3D Multi-Floor SkyConnect Office"
      />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {roomLabels.map((lbl) =>
          lbl.visible ? (
            <div
              key={lbl.id}
              style={{
                transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -100%)`,
              }}
              className={`absolute top-0 left-0 px-2 py-0.5 border text-[10px] font-mono whitespace-nowrap ${
                lbl.highlight
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#09090A]/85 text-zinc-300 border-white/20'
              }`}
            >
              {lbl.text}
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
