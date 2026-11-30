import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  applyStudioEnvironment,
  createContactShadowTexture,
  createMonochromeRenderer,
  createPacedRenderLoop,
  createVernierRingTexture,
  disposeSceneObjects,
  isSoftwareWebGL,
} from '@/src/lib/threeUtils';

export type HeartFeatureKey = 'thalach' | 'oldpeak' | 'trestbps' | 'age' | 'chol' | 'cp';

interface AnatomicalPin {
  key: HeartFeatureKey;
  label: string;
  shortTag: string;
  region: string;
  pos: [number, number, number];
}

const ANATOMICAL_PINS: AnatomicalPin[] = [
  {
    key: 'trestbps',
    label: 'Aortic Arch · Resting BP (trestbps)',
    shortTag: 'AORTIC ARCH · BP',
    region: 'Ascending Aorta & Systemic Outflow',
    pos: [0.18, 1.38, 0.15],
  },
  {
    key: 'oldpeak',
    label: 'Coronary Vessels · ST Depression (oldpeak)',
    shortTag: 'CORONARY · ST DEP',
    region: 'Left Anterior Descending Sulcus',
    pos: [0.44, 0.14, 0.72],
  },
  {
    key: 'thalach',
    label: 'Ventricular Apex · Max HR (thalach)',
    shortTag: 'VENTRICLE · MAX HR',
    region: 'Left Ventricular Myocardium',
    pos: [0.38, -0.72, 0.56],
  },
  {
    key: 'age',
    label: 'Right Atrium · Baseline Cohort (age)',
    shortTag: 'ATRIUM · COHORT',
    region: 'Sinoatrial & Venous Atrium',
    pos: [-0.88, 0.56, 0.35],
  },
];

interface FeatureOrbitNode {
  key: HeartFeatureKey;
  shortLabel: string;
  angle: number;
  yOffset: number;
}

const FEATURE_ORBIT_NODES: FeatureOrbitNode[] = [
  { key: 'age', shortLabel: 'AGE', angle: -Math.PI * 0.72, yOffset: 0.45 },
  { key: 'trestbps', shortLabel: 'TRESTBPS', angle: -Math.PI * 0.38, yOffset: 0.85 },
  { key: 'chol', shortLabel: 'CHOL', angle: -Math.PI * 0.04, yOffset: 0.2 },
  { key: 'thalach', shortLabel: 'THALACH', angle: Math.PI * 0.28, yOffset: -0.35 },
  { key: 'oldpeak', shortLabel: 'OLDPEAK', angle: Math.PI * 0.62, yOffset: 0.15 },
  { key: 'cp', shortLabel: 'CHEST PAIN', angle: Math.PI * 0.94, yOffset: 0.65 },
];

export interface Heart3DPointSample {
  xNorm: number; // -1..1
  yNorm: number; // -1..1
  zNorm: number; // -1..1
  cohort: 0 | 1;
}

interface Projected3DLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
  highlight?: boolean;
}

interface HeartAnatomy3DProps {
  selectedFeature: HeartFeatureKey;
  histogramBins: number[]; // Normalized 0..1 array (12 bins)
  featureCorrelations: Record<HeartFeatureKey, number>; // -1..1 Pearson r with selectedFeature
  scatterSamples: Heart3DPointSample[];
  pulseRateBpm?: number;
  onSelectFeature: (key: HeartFeatureKey) => void;
}

const _proj = new THREE.Vector3();
const _worldTarget = new THREE.Vector3();

export function HeartAnatomy3D({
  selectedFeature,
  histogramBins,
  featureCorrelations,
  scatterSamples,
  pulseRateBpm = 72,
  onSelectFeature,
}: HeartAnatomy3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const featRef = useRef(selectedFeature);
  const binsRef = useRef(histogramBins);
  const corrRef = useRef(featureCorrelations);
  const scatterRef = useRef(scatterSamples);
  const bpmRef = useRef(pulseRateBpm);
  const cbRef = useRef(onSelectFeature);
  const dataDirtyRef = useRef(true);

  const [labels, setLabels] = useState<Projected3DLabel[]>([]);

  useEffect(() => {
    featRef.current = selectedFeature;
    dataDirtyRef.current = true;
  }, [selectedFeature]);

  useEffect(() => {
    binsRef.current = histogramBins;
  }, [histogramBins]);

  useEffect(() => {
    corrRef.current = featureCorrelations;
    dataDirtyRef.current = true;
  }, [featureCorrelations]);

  useEffect(() => {
    scatterRef.current = scatterSamples;
    dataDirtyRef.current = true;
  }, [scatterSamples]);

  bpmRef.current = pulseRateBpm;
  cbRef.current = onSelectFeature;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050506);
    scene.fog = new THREE.FogExp2(0x050506, 0.036);

    const w = container.clientWidth || 720;
    const h = container.clientHeight || 460;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
    camera.position.set(0.3, 1.35, 6.4);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.05;
    controls.minDistance = 3.4;
    controls.maxDistance = 10.5;
    controls.target.set(0, 0.15, 0);

    // 3-Point Monochrome Studio Rig
    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x111113, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 7, 6);
    keyLight.castShadow = !softwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4e4e7, 1.5);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    // =========================================================================
    // 1. SCULPTED MONOCHROME 3D ANATOMICAL HEART
    // =========================================================================
    const heartGroup = new THREE.Group();
    heartGroup.position.y = 0.18;
    scene.add(heartGroup);

    const myocardiumMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4d4d8,
      roughness: 0.34,
      metalness: 0.12,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    });
    const vesselMat = new THREE.MeshPhysicalMaterial({
      color: 0xa1a1aa,
      roughness: 0.28,
      metalness: 0.2,
      clearcoat: 0.65,
    });
    const coronaryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.55,
    });
    const darkVenousMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.42,
      metalness: 0.35,
    });

    // Ventricular Myocardium with anatomical apex taper & sulcus
    const ventGeo = new THREE.SphereGeometry(0.95, 40, 32);
    const vPos = ventGeo.attributes.position;
    for (let i = 0; i < vPos.count; i++) {
      let x = vPos.getX(i);
      let y = vPos.getY(i);
      let z = vPos.getZ(i);

      const tDown = THREE.MathUtils.clamp((0.4 - y) / 1.35, 0, 1);
      const taper = 1 - tDown * 0.56;
      x = x * taper + tDown * 0.36;
      z = z * (0.84 - tDown * 0.26);
      y = y * 1.18;

      const sulcus = Math.exp(-Math.pow(x - 0.08, 2) * 18) * (z > 0 ? 0.08 : 0.02);
      z -= sulcus;
      vPos.setXYZ(i, x, y, z);
    }
    ventGeo.computeVertexNormals();
    const ventricles = new THREE.Mesh(ventGeo, myocardiumMat);
    ventricles.castShadow = !softwareGl;
    heartGroup.add(ventricles);

    // Right Ventricle Lobe
    const rvLobe = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 24), myocardiumMat);
    rvLobe.scale.set(0.95, 1.12, 0.85);
    rvLobe.position.set(-0.34, -0.05, 0.14);
    heartGroup.add(rvLobe);

    // Atria
    const rightAtrium = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 20), vesselMat);
    rightAtrium.scale.set(0.92, 1.05, 0.88);
    rightAtrium.position.set(-0.68, 0.58, 0.08);
    heartGroup.add(rightAtrium);

    const leftAtrium = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), vesselMat);
    leftAtrium.scale.set(1.05, 0.9, 0.86);
    leftAtrium.position.set(0.48, 0.68, -0.22);
    heartGroup.add(leftAtrium);

    // Aorta & 3 Arterial Trunks
    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.55, 0.08),
      new THREE.Vector3(0.18, 1.15, 0.16),
      new THREE.Vector3(0.02, 1.52, -0.04),
      new THREE.Vector3(-0.22, 1.32, -0.35),
      new THREE.Vector3(-0.18, 0.35, -0.58),
      new THREE.Vector3(-0.14, -0.95, -0.45),
    ]);
    heartGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 44, 0.21, 18, false), vesselMat)
    );
    [
      [0.14, 1.44, 0.06, 0.24, 1.88, 0.08],
      [0.01, 1.52, -0.04, 0.04, 1.94, -0.02],
      [-0.12, 1.46, -0.16, -0.18, 1.86, -0.2],
    ].forEach(([x0, y0, z0, x1, y1, z1]) => {
      const trunkCurve = new THREE.LineCurve3(
        new THREE.Vector3(x0, y0, z0),
        new THREE.Vector3(x1, y1, z1)
      );
      heartGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 8, 0.068, 12, false), vesselMat)
      );
    });

    // Pulmonary Bifurcation
    const pulmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0.42, 0.42),
      new THREE.Vector3(-0.08, 0.92, 0.32),
      new THREE.Vector3(0.28, 1.05, 0.05),
      new THREE.Vector3(0.75, 0.96, -0.18),
    ]);
    heartGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(pulmCurve, 28, 0.16, 16, false), myocardiumMat)
    );
    const pulmRightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.98, 0.18),
      new THREE.Vector3(-0.55, 0.98, -0.06),
      new THREE.Vector3(-0.98, 0.92, -0.22),
    ]);
    heartGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(pulmRightCurve, 20, 0.12, 14, false), myocardiumMat)
    );

    // Vena Cava
    const svcCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.66, 0.65, -0.05),
      new THREE.Vector3(-0.68, 1.72, -0.12)
    );
    heartGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(svcCurve, 10, 0.15, 16, false), darkVenousMat)
    );
    const ivcCurve = new THREE.LineCurve3(
      new THREE.Vector3(-0.62, 0.25, -0.22),
      new THREE.Vector3(-0.6, -0.88, -0.28)
    );
    heartGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(ivcCurve, 10, 0.15, 16, false), darkVenousMat)
    );

    // Coronary Artery Network
    [
      [
        new THREE.Vector3(0.14, 0.56, 0.58),
        new THREE.Vector3(0.22, 0.22, 0.72),
        new THREE.Vector3(0.28, -0.25, 0.64),
        new THREE.Vector3(0.36, -0.78, 0.44),
      ],
      [
        new THREE.Vector3(0.18, 0.45, 0.62),
        new THREE.Vector3(0.62, 0.28, 0.48),
        new THREE.Vector3(0.76, 0.02, 0.08),
      ],
      [
        new THREE.Vector3(-0.32, 0.48, 0.52),
        new THREE.Vector3(-0.65, 0.14, 0.48),
        new THREE.Vector3(-0.56, -0.35, 0.34),
      ],
    ].forEach((pts) => {
      const c = new THREE.CatmullRomCurve3(pts);
      heartGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(c, 22, 0.026, 8, false), coronaryMat)
      );
    });

    // Anatomical Raycast Pins attached to heartGroup
    const pinMeshes: Array<{ key: HeartFeatureKey; mesh: THREE.Mesh; ring: THREE.Mesh }> = [];
    const clickables: THREE.Object3D[] = [];

    ANATOMICAL_PINS.forEach((pin) => {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 14, 14),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 0.35,
          roughness: 0.2,
        })
      );
      marker.position.set(...pin.pos);
      heartGroup.add(marker);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.11, 0.15, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.35,
        })
      );
      halo.position.set(...pin.pos);
      halo.lookAt(0, pin.pos[1], 4);
      heartGroup.add(halo);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(...pin.pos);
      hit.userData = { featureKey: pin.key };
      hit.layers.enable(1);
      heartGroup.add(hit);
      clickables.push(hit);

      pinMeshes.push({ key: pin.key, mesh: marker, ring: halo });
    });

    // =========================================================================
    // 2. SURROUNDING 3D SCIENTIFIC DATA ENVIRONMENT
    // =========================================================================
    const shadowTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -1.42;
    scene.add(contactPlane);

    // Calibrated Vernier Gantry Disc below specimen
    const vernierTex = createVernierRingTexture(renderer);
    const vernierRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 0.12, 64, 1, true),
      new THREE.MeshStandardMaterial({
        map: vernierTex,
        roughness: 0.35,
        metalness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    vernierRing.position.y = -1.36;
    scene.add(vernierRing);

    // Outer Orbital Feature Track
    const orbitRadius = 2.65;
    const orbitTrack = new THREE.Mesh(
      new THREE.TorusGeometry(orbitRadius, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 })
    );
    orbitTrack.rotation.x = Math.PI / 2;
    orbitTrack.position.y = 0.22;
    scene.add(orbitTrack);

    // 12 Radial 3D Histogram Bars along calibrated lower ring
    const histoBars: THREE.Mesh[] = [];
    const barGeo = new THREE.BoxGeometry(0.11, 1, 0.11);
    barGeo.translate(0, 0.5, 0); // pivot bottom-center
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bar = new THREE.Mesh(
        barGeo,
        new THREE.MeshStandardMaterial({
          color: 0xd4d4d8,
          roughness: 0.35,
          metalness: 0.45,
        })
      );
      bar.position.set(Math.cos(a) * 2.02, -1.3, Math.sin(a) * 2.02);
      bar.rotation.y = -a;
      bar.scale.y = 0.25;
      scene.add(bar);
      histoBars.push(bar);
    }

    // 6 Orbiting Interactive Feature Nodes + Correlation Filament Layer
    const dataOrbitGroup = new THREE.Group();
    scene.add(dataOrbitGroup);

    const orbitNodeMap = new Map<
      HeartFeatureKey,
      { group: THREE.Group; core: THREE.Mesh; ring: THREE.Mesh; spec: FeatureOrbitNode }
    >();

    FEATURE_ORBIT_NODES.forEach((spec) => {
      const x = Math.cos(spec.angle) * orbitRadius;
      const z = Math.sin(spec.angle) * orbitRadius;
      const y = spec.yOffset;

      const nGroup = new THREE.Group();
      nGroup.position.set(x, y, z);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshStandardMaterial({
          color: 0xe4e4e7,
          emissive: 0xffffff,
          emissiveIntensity: 0.12,
          roughness: 0.25,
          metalness: 0.7,
        })
      );
      nGroup.add(core);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.014, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 })
      );
      nGroup.add(ring);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.userData = { featureKey: spec.key };
      hit.layers.enable(1);
      nGroup.add(hit);
      clickables.push(hit);

      dataOrbitGroup.add(nGroup);
      orbitNodeMap.set(spec.key, { group: nGroup, core, ring, spec });
    });

    // Correlation Filaments & 3D Scatter Point Cloud Group
    const dynamicFieldGroup = new THREE.Group();
    dataOrbitGroup.add(dynamicFieldGroup);

    const rebuildDynamicField = () => {
      while (dynamicFieldGroup.children.length > 0) {
        const ch = dynamicFieldGroup.children[0];
        dynamicFieldGroup.remove(ch);
        disposeSceneObjects(ch);
      }

      const activeKey = featRef.current;
      const activeNode = orbitNodeMap.get(activeKey);
      if (activeNode) {
        FEATURE_ORBIT_NODES.forEach((other) => {
          if (other.key === activeKey) return;
          const otherNode = orbitNodeMap.get(other.key);
          if (!otherNode) return;
          const rVal = Math.abs(corrRef.current[other.key] ?? 0.2);

          const curve = new THREE.QuadraticBezierCurve3(
            activeNode.group.position.clone(),
            new THREE.Vector3(
              (activeNode.group.position.x + otherNode.group.position.x) * 0.35,
              1.45,
              (activeNode.group.position.z + otherNode.group.position.z) * 0.35
            ),
            otherNode.group.position.clone()
          );
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.008 + rVal * 0.022, 6, false),
            new THREE.MeshBasicMaterial({
              color: 0xffffff,
              transparent: true,
              opacity: 0.16 + rVal * 0.72,
            })
          );
          dynamicFieldGroup.add(tube);
        });
      }

      // 3D Statistical Scatter Point Cloud (Cohort 1 = bright white, Cohort 0 = muted steel)
      const pts = scatterRef.current.slice(0, 80);
      if (pts.length > 0) {
        const ptGeo = new THREE.SphereGeometry(0.036, 8, 8);
        const ptMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.3,
          metalness: 0.3,
        });
        const inst = new THREE.InstancedMesh(ptGeo, ptMat, pts.length);
        const dummy = new THREE.Object3D();
        const col = new THREE.Color();

        pts.forEach((s, i) => {
          const theta = s.xNorm * Math.PI + i * 0.37;
          const rad = 2.05 + (s.zNorm + 1) * 0.45;
          dummy.position.set(
            Math.cos(theta) * rad,
            s.yNorm * 1.05 + 0.15,
            Math.sin(theta) * rad
          );
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          const cVal = s.cohort === 1 ? 0.96 : 0.42;
          col.setRGB(cVal, cVal, cVal);
          inst.setColorAt(i, col);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        dynamicFieldGroup.add(inst);
      }

      dataDirtyRef.current = false;
    };

    rebuildDynamicField();

    // Pointer Raycasting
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
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0 && hits[0].object.userData?.featureKey) {
        cbRef.current(hits[0].object.userData.featureKey);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastLabelSync = 0;

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      if (dataDirtyRef.current) {
        rebuildDynamicField();
      }

      // Physiological systolic-diastolic cardiac contraction
      const beatsPerSec = Math.max(0.8, Math.min(2.2, bpmRef.current / 68));
      const beatPhase = (elapsed * beatsPerSec) % 1;
      const systole =
        Math.exp(-Math.pow((beatPhase - 0.18) * 14, 2)) * 0.036 +
        Math.exp(-Math.pow((beatPhase - 0.34) * 18, 2)) * 0.018;
      heartGroup.scale.setScalar(1 + systole);
      heartGroup.rotation.y += delta * 0.16;

      // Orbit surrounding scientific telemetry slowly
      dataOrbitGroup.rotation.y -= delta * 0.06;
      vernierRing.rotation.y += delta * 0.08;

      // Update 12 radial histogram bars smoothly toward active feature distribution
      const bins = binsRef.current;
      histoBars.forEach((bar, i) => {
        const targetH = Math.max(0.08, (bins[i % Math.max(1, bins.length)] ?? 0.2) * 0.95);
        bar.scale.y = THREE.MathUtils.damp(bar.scale.y, targetH, 5.2, delta);
      });

      // Highlight anatomical pins & orbiting feature nodes
      pinMeshes.forEach(({ key, mesh, ring }) => {
        const active = key === featRef.current;
        const mMat = mesh.material as THREE.MeshStandardMaterial;
        mMat.emissiveIntensity = active ? 0.98 : 0.32;
        mesh.scale.setScalar(active ? 1.48 : 1.0);
        ring.scale.setScalar(active ? 1.5 + Math.sin(elapsed * 4) * 0.14 : 1.0);
        (ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.92 : 0.28;
      });

      orbitNodeMap.forEach(({ core, ring }, key) => {
        const active = key === featRef.current;
        core.rotation.y += delta * (active ? 2.4 : 0.7);
        ring.rotation.x += delta * 0.8;
        (core.material as THREE.MeshStandardMaterial).emissiveIntensity = active ? 0.95 : 0.15;
        core.scale.setScalar(active ? 1.38 : 1.0);
        (ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.95 : 0.28;
      });

      controls.update();
      renderer.render(scene, camera);

      // Sync projected 3D DOM scientific labels cleanly
      if (elapsed - lastLabelSync > 0.09) {
        lastLabelSync = elapsed;
        const rw = renderer.domElement.clientWidth || 1;
        const rh = renderer.domElement.clientHeight || 1;
        const nextLabels: Projected3DLabel[] = [];

        ANATOMICAL_PINS.forEach((pin) => {
          _worldTarget.set(...pin.pos).applyMatrix4(heartGroup.matrixWorld);
          _proj.copy(_worldTarget).project(camera);
          nextLabels.push({
            id: `anat-${pin.key}`,
            text: pin.shortTag,
            x: ((_proj.x + 1) / 2) * rw,
            y: ((-_proj.y + 1) / 2) * rh,
            visible:
              _proj.z > -1 &&
              _proj.z < 1 &&
              _proj.x > -0.9 &&
              _proj.x < 0.9 &&
              _proj.y > -0.88 &&
              _proj.y < 0.88,
            highlight: pin.key === featRef.current,
          });
        });

        FEATURE_ORBIT_NODES.forEach((fNode) => {
          const entry = orbitNodeMap.get(fNode.key);
          if (!entry) return;
          entry.group.getWorldPosition(_worldTarget);
          _proj.copy(_worldTarget).project(camera);
          nextLabels.push({
            id: `orb-${fNode.key}`,
            text: fNode.shortLabel,
            x: ((_proj.x + 1) / 2) * rw,
            y: ((-_proj.y + 1) / 2) * rh,
            visible:
              _proj.z > -1 &&
              _proj.z < 1 &&
              _proj.x > -0.9 &&
              _proj.x < 0.9 &&
              _proj.y > -0.88 &&
              _proj.y < 0.88,
            highlight: fNode.key === featRef.current,
          });
        });

        setLabels(nextLabels);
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
        aria-label="Interactive 3D Anatomical Heart & Scientific Data Exploration Field"
      />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) =>
          lbl.visible ? (
            <div
              key={lbl.id}
              style={{
                transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -120%)`,
              }}
              className={`absolute top-0 left-0 px-1.5 py-0.5 border text-[9px] font-mono whitespace-nowrap ${
                lbl.highlight
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#09090A]/80 text-zinc-300 border-white/20'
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
