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
import {
  EcomCustomer,
  EcomOrder,
  EcomProduct,
  ProductCategory,
} from '@/src/lib/ecommerceDataset';

export type Ecommerce3DViewMode = 'warehouse' | 'network';

export type FulfillmentStage =
  | 'order_placed'
  | 'located'
  | 'picked'
  | 'packing'
  | 'packed'
  | 'dispatched'
  | 'delivered';

export const FULFILLMENT_STAGES: Array<{
  id: FulfillmentStage;
  label: string;
  progress: number;
}> = [
  { id: 'order_placed', label: 'Order Placed', progress: 0.05 },
  { id: 'located', label: 'Located in Rack', progress: 0.2 },
  { id: 'picked', label: 'Worker Picks Item', progress: 0.38 },
  { id: 'packing', label: 'Packing Station', progress: 0.56 },
  { id: 'packed', label: 'Order Packed', progress: 0.72 },
  { id: 'dispatched', label: 'Dispatched to Truck', progress: 0.88 },
  { id: 'delivered', label: 'Order Delivered', progress: 1.0 },
];

export interface NetworkCustomerSample {
  customer: EcomCustomer;
  orders: EcomOrder[];
  productIds: number[];
  totalRevenue: number;
}

interface EcommerceStudio3DProps {
  viewMode: Ecommerce3DViewMode;
  selectedCategory: ProductCategory | 'All';
  activeStageIndex: number; // 0..6
  activeOrderCategory: ProductCategory;
  customerSamples: NetworkCustomerSample[];
  products: EcomProduct[];
  selectedCustomerId: number | null;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
  onSelectCustomer: (customerId: number) => void;
}

interface ProjectedTag {
  id: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
  highlight?: boolean;
}

const RACK_SLOTS: Array<{
  category: ProductCategory;
  pos: [number, number, number];
}> = [
  { category: 'Compute & Edge', pos: [-4.6, 0, -3.2] },
  { category: 'Audio Hardware', pos: [-2.3, 0, -3.2] },
  { category: 'Workstation', pos: [0.0, 0, -3.2] },
  { category: 'Optics & Sensors', pos: [2.3, 0, -3.2] },
  { category: 'Accessories', pos: [4.6, 0, -3.2] },
];

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _proj = new THREE.Vector3();

function createCategorySkuProp(
  cat: ProductCategory,
  matLight: THREE.MeshStandardMaterial,
  matDark: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  if (cat === 'Compute & Edge') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.36), matDark);
    chassis.position.y = 0.08;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.3), matLight);
    fin.position.y = 0.18;
    g.add(chassis, fin);
  } else if (cat === 'Audio Hardware') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), matDark);
    cab.position.y = 0.17;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), matLight);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0.2, 0.125);
    g.add(cab, cone);
  } else if (cat === 'Workstation') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.18), matDark);
    stand.position.y = 0.02;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), matLight);
    arm.position.y = 0.13;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.03), matLight);
    screen.position.set(0, 0.26, 0.03);
    g.add(stand, arm, screen);
  } else if (cat === 'Optics & Sensors') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 18), matDark);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.14;
    const lens = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24), matLight);
    lens.position.set(0, 0.14, 0.13);
    g.add(body, lens);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.26), matLight);
    box.position.y = 0.11;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.04, 0.27), matDark);
    band.position.y = 0.11;
    g.add(box, band);
  }
  return g;
}

function buildWorkerRig(
  matBody: THREE.MeshStandardMaterial,
  matHead: THREE.MeshStandardMaterial
) {
  const root = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.18), matBody);
  torso.position.y = 0.7;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), matHead);
  head.position.y = 1.05;
  head.castShadow = true;
  root.add(head);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.2, 0.86, 0);
  const la = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.24, 4, 8), matHead);
  la.position.y = -0.14;
  leftArm.add(la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.2, 0.86, 0);
  const ra = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.24, 4, 8), matHead);
  ra.position.y = -0.14;
  rightArm.add(ra);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.08, 0.48, 0);
  const ll = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.32, 4, 8), matBody);
  ll.position.y = -0.22;
  leftLeg.add(ll);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.08, 0.48, 0);
  const rl = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.32, 4, 8), matBody);
  rl.position.y = -0.22;
  rightLeg.add(rl);

  root.add(leftArm, rightArm, leftLeg, rightLeg);
  return { root, leftArm, rightArm, leftLeg, rightLeg };
}

function buildDeliveryTruck(
  matCab: THREE.MeshStandardMaterial,
  matCargo: THREE.MeshStandardMaterial,
  matWheel: THREE.MeshStandardMaterial
) {
  const truck = new THREE.Group();

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 1.12), matCargo);
  cargo.position.set(-0.4, 0.82, 0);
  cargo.castShadow = true;
  truck.add(cargo);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.82, 1.04), matCab);
  cab.position.set(1.12, 0.65, 0);
  cab.castShadow = true;
  truck.add(cab);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.34, 0.92),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 })
  );
  windshield.position.set(1.55, 0.78, 0);
  truck.add(windshield);

  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16);
  wheelGeo.rotateX(Math.PI / 2);
  [
    [-0.95, 0.24, 0.54],
    [-0.95, 0.24, -0.54],
    [1.1, 0.24, 0.54],
    [1.1, 0.24, -0.54],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, matWheel);
    w.position.set(wx, wy, wz);
    truck.add(w);
  });

  return truck;
}

export function EcommerceStudio3D({
  viewMode,
  selectedCategory,
  activeStageIndex,
  activeOrderCategory,
  customerSamples,
  products,
  selectedCustomerId,
  onSelectCategory,
  onSelectCustomer,
}: EcommerceStudio3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef(viewMode);
  const catRef = useRef(selectedCategory);
  const stageRef = useRef(activeStageIndex);
  const orderCatRef = useRef(activeOrderCategory);
  const custSamplesRef = useRef(customerSamples);
  const productsRef = useRef(products);
  const selCustRef = useRef(selectedCustomerId);
  const callbacksRef = useRef({ onSelectCategory, onSelectCustomer });
  const networkDirtyRef = useRef(true);

  const [tags, setTags] = useState<ProjectedTag[]>([]);

  useEffect(() => {
    modeRef.current = viewMode;
  }, [viewMode]);
  useEffect(() => {
    catRef.current = selectedCategory;
  }, [selectedCategory]);
  useEffect(() => {
    stageRef.current = activeStageIndex;
  }, [activeStageIndex]);
  useEffect(() => {
    orderCatRef.current = activeOrderCategory;
  }, [activeOrderCategory]);
  useEffect(() => {
    custSamplesRef.current = customerSamples;
    productsRef.current = products;
    networkDirtyRef.current = true;
  }, [customerSamples, products]);
  useEffect(() => {
    selCustRef.current = selectedCustomerId;
    networkDirtyRef.current = true;
  }, [selectedCustomerId]);

  callbacksRef.current = { onSelectCategory, onSelectCustomer };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050506);
    scene.fog = new THREE.FogExp2(0x050506, 0.024);

    const w = container.clientWidth || 780;
    const h = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
    camera.position.set(0, 6.8, 10.6);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTex = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.05;
    controls.minDistance = 4.5;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 0.75, -0.3);

    scene.add(new THREE.HemisphereLight(0xf4f4f5, 0x161618, 0.92));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(7, 13, 8);
    key.castShadow = !softwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xd4d4d8, 1.2);
    rim.position.set(-8, 5, -7);
    scene.add(rim);

    // Common Grid Floor
    const floorTex = createGridFloorTexture(renderer);
    floorTex.repeat.set(12, 10);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 14),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.14 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const matDark = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.65 });
    const matMid = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.45, metalness: 0.35 });
    const matLight = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.32, metalness: 0.25 });
    const matGlow = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.75,
      roughness: 0.18,
    });

    // =========================================================================
    // GROUP A: 3D WAREHOUSE FULFILLMENT WORLD
    // =========================================================================
    const warehouseGroup = new THREE.Group();
    scene.add(warehouseGroup);

    const rackHitMeshes: THREE.Object3D[] = [];
    const rackHighlights = new Map<ProductCategory, THREE.Mesh>();

    RACK_SLOTS.forEach((slot) => {
      const [rx, , rz] = slot.pos;
      const bay = new THREE.Group();
      bay.position.set(rx, 0, rz);

      // Rack posts + 2 shelves
      [-0.85, 0.85].forEach((ox) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.9), matDark);
        post.position.set(ox, 1.125, 0);
        post.castShadow = true;
        bay.add(post);
      });
      [0.65, 1.45, 2.15].forEach((sy) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.92), matMid);
        shelf.position.set(0, sy, 0);
        shelf.receiveShadow = true;
        bay.add(shelf);
      });

      // Distinct 3D Product Category Items on Shelves
      [-0.45, 0.45].forEach((px) => {
        const itemLow = createCategorySkuProp(slot.category, matLight, matDark);
        itemLow.position.set(px, 0.68, 0);
        bay.add(itemLow);

        const itemHigh = createCategorySkuProp(slot.category, matLight, matDark);
        itemHigh.position.set(px, 1.48, 0);
        bay.add(itemHigh);
      });

      // Selection floor pad under rack
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 1.25),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      bay.add(ring);
      rackHighlights.set(slot.category, ring);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 2.3, 1.1),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 1.15;
      hit.userData = { entityType: 'category', category: slot.category };
      hit.layers.enable(1);
      bay.add(hit);
      rackHitMeshes.push(hit);

      warehouseGroup.add(bay);
    });

    // Packing Station + Conveyor Bench (center z = 0.4)
    const conveyor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.46, 0.95), matDark);
    conveyor.position.set(-0.5, 0.23, 0.45);
    conveyor.castShadow = true;
    conveyor.receiveShadow = true;
    warehouseGroup.add(conveyor);

    const scannerArch = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 8, 24, Math.PI), matGlow);
    scannerArch.position.set(-0.5, 0.46, 0.45);
    scannerArch.rotation.y = Math.PI / 2;
    warehouseGroup.add(scannerArch);

    // Virtual Customer Order Kiosk on left (-5.2, 0, 2.5)
    const kiosk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.05, 16), matLight);
    kiosk.position.set(-5.0, 0.525, 2.4);
    kiosk.castShadow = true;
    warehouseGroup.add(kiosk);

    // Dispatch Loading Bay & Animated Delivery Truck on right (x = 4.2, z = 2.4)
    const dockBay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.8), matMid);
    dockBay.position.set(2.4, 0.08, 2.4);
    warehouseGroup.add(dockBay);

    const truck = buildDeliveryTruck(matLight, matMid, matDark);
    truck.position.set(4.1, 0, 2.4);
    warehouseGroup.add(truck);

    // 2 Warehouse Workers
    const worker1 = buildWorkerRig(matDark, matLight);
    worker1.root.position.set(-1.2, 0, -1.2);
    warehouseGroup.add(worker1.root);

    const worker2 = buildWorkerRig(matMid, matLight);
    worker2.root.position.set(1.2, 0, 1.2);
    warehouseGroup.add(worker2.root);

    // Active Order Parcel traveling through workflow
    const activeParcel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), matGlow);
    activeParcel.castShadow = true;
    warehouseGroup.add(activeParcel);

    // Live order telemetry connection arc (Customer Kiosk -> Active Rack -> Packing -> Truck)
    const orderArcGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const orderArc = new THREE.Line(
      orderArcGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
    );
    warehouseGroup.add(orderArc);

    // =========================================================================
    // GROUP B: 3D CUSTOMER & PRODUCT RELATIONAL NETWORK
    // =========================================================================
    const networkGroup = new THREE.Group();
    networkGroup.visible = false;
    scene.add(networkGroup);

    const networkHitMeshes: THREE.Object3D[] = [];

    const rebuildCustomerNetwork = () => {
      while (networkGroup.children.length > 0) {
        const ch = networkGroup.children[0];
        networkGroup.remove(ch);
        disposeSceneObjects(ch);
      }
      networkHitMeshes.length = 0;

      // Ground calibration rings
      [5.2, 2.4].forEach((r) => {
        const gRing = new THREE.Mesh(
          new THREE.RingGeometry(r - 0.03, r, 64),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.18,
          })
        );
        gRing.rotation.x = -Math.PI / 2;
        gRing.position.y = 0.03;
        networkGroup.add(gRing);
      });

      // Inner Ring: 30 Products grouped by category
      const prodPosMap = new Map<number, THREE.Vector3>();
      const prods = productsRef.current.slice(0, 30);
      prods.forEach((p, idx) => {
        const angle = (idx / Math.max(1, prods.length)) * Math.PI * 2;
        const pos = new THREE.Vector3(Math.cos(angle) * 2.4, 0.55, Math.sin(angle) * 2.4);
        prodPosMap.set(p.productId, pos);

        const isCatActive = catRef.current === 'All' || catRef.current === p.category;
        const pMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, 0.45, 10),
          new THREE.MeshStandardMaterial({
            color: isCatActive ? 0xe4e4e7 : 0x3f3f46,
            roughness: 0.35,
            metalness: 0.6,
          })
        );
        pMesh.position.copy(pos);
        pMesh.castShadow = true;
        networkGroup.add(pMesh);
      });

      // Outer Ring: Interactive Customers & their purchase filaments
      const samples = custSamplesRef.current.slice(0, 18);
      const selCust = selCustRef.current;

      samples.forEach((sample, idx) => {
        const angle = (idx / Math.max(1, samples.length)) * Math.PI * 2;
        const cPos = new THREE.Vector3(Math.cos(angle) * 5.2, 0.42, Math.sin(angle) * 5.2);
        const isSel = sample.customer.customerId === selCust;

        const cPed = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.28, 0.22, 16),
          matDark
        );
        cPed.position.set(cPos.x, 0.11, cPos.z);
        networkGroup.add(cPed);

        const cHead = new THREE.Mesh(
          new THREE.OctahedronGeometry(isSel ? 0.3 : 0.2, 0),
          new THREE.MeshStandardMaterial({
            color: isSel ? 0xffffff : 0xa1a1aa,
            emissive: 0xffffff,
            emissiveIntensity: isSel ? 0.85 : 0.08,
            roughness: 0.25,
            metalness: 0.7,
          })
        );
        cHead.position.set(cPos.x, 0.55, cPos.z);
        cHead.castShadow = true;
        networkGroup.add(cHead);

        const hit = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 1.0, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.set(cPos.x, 0.5, cPos.z);
        hit.userData = { entityType: 'customer', customerId: sample.customer.customerId };
        hit.layers.enable(1);
        networkGroup.add(hit);
        networkHitMeshes.push(hit);

        // Purchase lines connecting customer -> purchased SKUs
        sample.productIds.slice(0, 5).forEach((pid) => {
          const pPos = prodPosMap.get(pid);
          if (!pPos) return;
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(cPos.x, 0.55, cPos.z),
            new THREE.Vector3((cPos.x + pPos.x) * 0.5, isSel ? 1.85 : 0.95, (cPos.z + pPos.z) * 0.5),
            pPos
          );
          const geo = new THREE.TubeGeometry(curve, 18, isSel ? 0.032 : 0.01, 5, false);
          const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: isSel ? 0.9 : selCust ? 0.07 : 0.24,
          });
          networkGroup.add(new THREE.Mesh(geo, mat));
        });
      });

      networkDirtyRef.current = false;
    };

    rebuildCustomerNetwork();

    // Pointer Raycasting across current view mode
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

      const targets =
        modeRef.current === 'warehouse' ? rackHitMeshes : networkHitMeshes;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud?.entityType === 'category' && ud.category) {
          callbacksRef.current.onSelectCategory(ud.category);
        } else if (ud?.entityType === 'customer' && ud.customerId) {
          callbacksRef.current.onSelectCustomer(ud.customerId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastTagSync = 0;

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      const isWarehouse = modeRef.current === 'warehouse';
      warehouseGroup.visible = isWarehouse;
      networkGroup.visible = !isWarehouse;

      if (!isWarehouse && networkDirtyRef.current) {
        rebuildCustomerNetwork();
      }

      if (isWarehouse) {
        // Highlight selected category bay
        RACK_SLOTS.forEach((slot) => {
          const ring = rackHighlights.get(slot.category);
          if (!ring) return;
          const isMatch =
            catRef.current === slot.category ||
            orderCatRef.current === slot.category;
          (ring.material as THREE.MeshBasicMaterial).opacity = isMatch ? 0.55 : 0.12;
        });

        const activeRack =
          RACK_SLOTS.find((r) => r.category === orderCatRef.current) ?? RACK_SLOTS[0];
        const stageIdx = Math.min(FULFILLMENT_STAGES.length - 1, Math.max(0, stageRef.current));

        // Animate Worker 1 between Rack and Packing Conveyor
        const w1TargetX = stageIdx <= 2 ? activeRack.pos[0] : -0.9;
        const w1TargetZ = stageIdx <= 2 ? activeRack.pos[2] + 1.05 : -0.3;
        worker1.root.position.x = THREE.MathUtils.damp(worker1.root.position.x, w1TargetX, 3.6, delta);
        worker1.root.position.z = THREE.MathUtils.damp(worker1.root.position.z, w1TargetZ, 3.6, delta);
        const w1Walk = Math.sin(elapsed * 6) * 0.35;
        worker1.leftLeg.rotation.x = w1Walk;
        worker1.rightLeg.rotation.x = -w1Walk;

        // Worker 2 packs and hands to dispatch
        worker2.leftArm.rotation.x = -0.8 + Math.sin(elapsed * 4.5) * 0.25;
        worker2.rightArm.rotation.x = -0.8 + Math.cos(elapsed * 4.5) * 0.25;

        // Move Active Parcel across the 7 fulfillment stages
        let targetParcelX = activeRack.pos[0];
        let targetParcelY = 0.88;
        let targetParcelZ = activeRack.pos[2];
        let targetTruckX = 4.1;

        if (stageIdx === 0) {
          // Order at customer kiosk
          targetParcelX = -5.0;
          targetParcelY = 1.25;
          targetParcelZ = 2.4;
        } else if (stageIdx === 1) {
          // Located on rack shelf
          targetParcelX = activeRack.pos[0];
          targetParcelY = 0.92;
          targetParcelZ = activeRack.pos[2];
        } else if (stageIdx === 2) {
          // Worker picks item
          targetParcelX = worker1.root.position.x;
          targetParcelY = 1.05;
          targetParcelZ = worker1.root.position.z + 0.3;
        } else if (stageIdx === 3) {
          // Moving onto Packing Station conveyor
          targetParcelX = -1.6;
          targetParcelY = 0.62;
          targetParcelZ = 0.45;
        } else if (stageIdx === 4) {
          // Packed under scanner arch
          targetParcelX = 0.9;
          targetParcelY = 0.62;
          targetParcelZ = 0.45;
        } else if (stageIdx === 5) {
          // Staged onto dispatch bay / truck
          targetParcelX = 3.6;
          targetParcelY = 0.78;
          targetParcelZ = 2.4;
        } else {
          // Delivered: truck rolls outward down lane
          targetTruckX = 7.6;
          targetParcelX = truck.position.x - 0.3;
          targetParcelY = 0.78;
          targetParcelZ = 2.4;
        }

        activeParcel.position.x = THREE.MathUtils.damp(activeParcel.position.x, targetParcelX, 4.5, delta);
        activeParcel.position.y = THREE.MathUtils.damp(activeParcel.position.y, targetParcelY, 4.5, delta);
        activeParcel.position.z = THREE.MathUtils.damp(activeParcel.position.z, targetParcelZ, 4.5, delta);
        truck.position.x = THREE.MathUtils.damp(truck.position.x, targetTruckX, 2.2, delta);

        // Update animated order arc linking Kiosk -> Rack -> Conveyor -> Truck
        _vecA.set(-5.0, 1.25, 2.4);
        _vecB.set(activeRack.pos[0], 1.85, activeRack.pos[2]);
        orderArc.geometry.setFromPoints([
          _vecA,
          new THREE.Vector3((_vecA.x + _vecB.x) * 0.5, 2.8, (_vecA.z + _vecB.z) * 0.5),
          _vecB,
          new THREE.Vector3(0.2, 0.7, 0.45),
          new THREE.Vector3(truck.position.x, 0.95, truck.position.z),
        ]);
      } else {
        networkGroup.rotation.y += delta * 0.07;
      }

      controls.update();
      renderer.render(scene, camera);

      if (elapsed - lastTagSync > 0.1) {
        lastTagSync = elapsed;
        const rw = renderer.domElement.clientWidth || 1;
        const rh = renderer.domElement.clientHeight || 1;
        const anchors: Array<{
          id: string;
          text: string;
          pos: THREE.Vector3;
          highlight?: boolean;
        }> = isWarehouse
          ? [
              { id: 'kiosk', text: 'CUSTOMER ORDER', pos: new THREE.Vector3(-5.0, 1.35, 2.4) },
              {
                id: 'rack',
                text: `RACK · ${orderCatRef.current.toUpperCase()}`,
                pos: new THREE.Vector3(
                  (RACK_SLOTS.find((s) => s.category === orderCatRef.current) ?? RACK_SLOTS[0]).pos[0],
                  2.45,
                  -3.2
                ),
                highlight: true,
              },
              { id: 'pack', text: 'PACKING STATION', pos: new THREE.Vector3(-0.5, 1.15, 0.45) },
              {
                id: 'truck',
                text: stageRef.current >= 6 ? 'DELIVERY IN TRANSIT' : 'DISPATCH TRUCK',
                pos: new THREE.Vector3(truck.position.x, 1.55, truck.position.z),
                highlight: stageRef.current >= 5,
              },
            ]
          : [
              { id: 'core-sku', text: '30 PRODUCT SKUs (5 CATEGORIES)', pos: new THREE.Vector3(0, 1.25, 0) },
              ...(selCustRef.current
                ? (() => {
                    const idx = custSamplesRef.current
                      .slice(0, 18)
                      .findIndex((s) => s.customer.customerId === selCustRef.current);
                    if (idx < 0) return [];
                    const angle = (idx / Math.min(18, custSamplesRef.current.length)) * Math.PI * 2 + networkGroup.rotation.y;
                    return [
                      {
                        id: 'sel-c',
                        text: custSamplesRef.current[idx].customer.name,
                        pos: new THREE.Vector3(Math.cos(angle) * 5.2, 1.15, Math.sin(angle) * 5.2),
                        highlight: true,
                      },
                    ];
                  })()
                : []),
            ];

        setTags(
          anchors.map((a) => {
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
          })
        );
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
        aria-label="Interactive 3D E-Commerce Warehouse & Customer Network"
      />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {tags.map((t) =>
          t.visible ? (
            <div
              key={t.id}
              style={{
                transform: `translate(${Math.round(t.x)}px, ${Math.round(t.y)}px) translate(-50%, -100%)`,
              }}
              className={`absolute top-0 left-0 px-2 py-0.5 border text-[10px] font-mono whitespace-nowrap ${
                t.highlight
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#09090A]/85 text-zinc-200 border-white/20'
              }`}
            >
              {t.text}
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
