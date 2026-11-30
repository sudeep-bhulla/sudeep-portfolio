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

const _targetRot = new THREE.Vector2();

export function HeroSculpture3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    scene.fog = new THREE.FogExp2(0x050505, 0.045);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 640;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.35, 7.2);

    const renderer = createMonochromeRenderer(container, softwareGl);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const envTexture = applyStudioEnvironment(renderer, scene);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.05;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.target.set(0, 0.1, 0);

    // Three-point gallery lighting rig (strictly monochrome/neutral)
    const hemiLight = new THREE.HemisphereLight(0xf4f4f5, 0x111113, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 7, 5);
    keyLight.castShadow = !softwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4e4e7, 1.45);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // Master sculpture group
    const sculpture = new THREE.Group();
    sculpture.position.y = 0.25;
    scene.add(sculpture);

    // Materials with deliberate roughness/metalness contrast
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x141416,
      roughness: 0.28,
      metalness: 0.88,
    });
    const brushedPlatinumMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.22,
      metalness: 0.92,
    });
    const matteSlateMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.72,
      metalness: 0.18,
    });
    const coreCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f4f5,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.95,
    });

    // 1. Calibrated Vernier Outer Ring (Lathe/Cylinder band + Torus bezel)
    const vernierTex = createVernierRingTexture(renderer);
    const vernierBandMat = new THREE.MeshStandardMaterial({
      map: vernierTex,
      roughness: 0.42,
      metalness: 0.65,
    });
    const outerBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 0.22, 96, 1, true),
      vernierBandMat
    );
    outerBand.material.side = THREE.DoubleSide;
    outerBand.rotation.x = Math.PI * 0.08;
    sculpture.add(outerBand);

    const outerBezel = new THREE.Mesh(
      new THREE.TorusGeometry(2.16, 0.035, 16, 96),
      brushedPlatinumMat
    );
    outerBezel.rotation.x = Math.PI / 2 + Math.PI * 0.08;
    sculpture.add(outerBezel);

    // 2. Primary Gimbal Ring (Obsidian machined frame)
    const gimbalOuter = new THREE.Group();
    const gimbalTorus1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.055, 20, 84),
      obsidianMat
    );
    gimbalTorus1.castShadow = !softwareGl;
    gimbalOuter.add(gimbalTorus1);

    // Machined pivot pins on gimbal
    const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.34, 16);
    const pinTop = new THREE.Mesh(pinGeo, brushedPlatinumMat);
    pinTop.position.set(0, 1.75, 0);
    const pinBot = new THREE.Mesh(pinGeo, brushedPlatinumMat);
    pinBot.position.set(0, -1.75, 0);
    gimbalOuter.add(pinTop, pinBot);
    sculpture.add(gimbalOuter);

    // 3. Secondary Counter-Gimbal Ring (Brushed platinum)
    const gimbalInner = new THREE.Group();
    const gimbalTorus2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.04, 18, 72),
      brushedPlatinumMat
    );
    gimbalTorus2.castShadow = !softwareGl;
    gimbalInner.add(gimbalTorus2);

    const innerRingHairline = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.012, 12, 64),
      matteSlateMat
    );
    innerRingHairline.rotation.x = Math.PI / 2;
    gimbalInner.add(innerRingHairline);
    sculpture.add(gimbalInner);

    // 4. Faceted Intelligence Core (Icosahedron + Wireframe Architecture Cage)
    const coreGroup = new THREE.Group();
    const innerCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.68, 1),
      coreCrystalMat
    );
    innerCore.castShadow = !softwareGl;
    coreGroup.add(innerCore);

    const cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.84, 1));
    const cageMesh = new THREE.LineSegments(
      cageGeo,
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
      })
    );
    coreGroup.add(cageMesh);

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 2.6, 12),
      brushedPlatinumMat
    );
    coreGroup.add(axle);
    sculpture.add(coreGroup);

    // 5. Instanced Orbital Telemetry Nodes (18 faceted octahedrons)
    const nodeCount = 18;
    const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f5,
      roughness: 0.18,
      metalness: 0.85,
    });
    const nodeInstances = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeInstances.frustumCulled = false;
    sculpture.add(nodeInstances);

    const dummy = new THREE.Object3D();

    // 6. Gallery Pedestal Shadow Plane (contact grounding)
    const shadowTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -2.2;
    scene.add(contactPlane);

    // Subtle concentric floor rings
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.13, 96),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -2.18;
    scene.add(floorRing);

    if (!softwareGl) {
      renderer.compile(scene, camera);
    }

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / (rect.width || 1)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / (rect.height || 1)) * 2 - 1;
      _targetRot.set(nx * 0.22, ny * 0.14);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const loop = createPacedRenderLoop(renderer, softwareGl, (delta, elapsed) => {
      const motionScale = prefersReducedMotion ? 0.15 : 1;

      sculpture.rotation.y = THREE.MathUtils.damp(
        sculpture.rotation.y,
        _targetRot.x + elapsed * 0.12 * motionScale,
        4,
        delta
      );
      sculpture.rotation.x = THREE.MathUtils.damp(
        sculpture.rotation.x,
        _targetRot.y,
        4,
        delta
      );

      gimbalOuter.rotation.y = elapsed * 0.28 * motionScale;
      gimbalOuter.rotation.x = Math.sin(elapsed * 0.35) * 0.32 * motionScale;

      gimbalInner.rotation.x = elapsed * 0.42 * motionScale;
      gimbalInner.rotation.z = Math.cos(elapsed * 0.25) * 0.45 * motionScale;

      coreGroup.rotation.y = -elapsed * 0.55 * motionScale;
      coreGroup.rotation.z = Math.sin(elapsed * 0.4) * 0.2 * motionScale;

      outerBand.rotation.y = -elapsed * 0.1 * motionScale;

      for (let i = 0; i < nodeCount; i++) {
        const angle = (i / nodeCount) * Math.PI * 2 + elapsed * 0.35 * motionScale;
        const radius = 2.48 + Math.sin(i * 1.7) * 0.22;
        const yOff = Math.sin(angle * 2 + i) * 0.42;
        dummy.position.set(
          Math.cos(angle) * radius,
          yOff,
          Math.sin(angle) * radius
        );
        dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        const s = 0.75 + 0.35 * Math.sin(elapsed * 1.5 + i);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        nodeInstances.setMatrixAt(i, dummy.matrix);
      }
      nodeInstances.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);
    });

    loop.start();

    return () => {
      loop.stop();
      resizeObs.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      controls.dispose();
      envTexture.dispose();
      disposeSceneObjects(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[400px] lg:min-h-[580px] bg-[#050505]">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D monochrome kinetic intelligence sculpture"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0a0a0a] border border-white/15 text-xs tracking-widest uppercase text-zinc-400">
          WebGL Context Suspended — Reloading Viewport
        </div>
      )}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center justify-between text-[11px] tracking-[0.14em] uppercase text-zinc-500 font-mono">
        <span>Kinetic Intelligence Study</span>
        <span>Drag to Orbit</span>
      </div>
    </div>
  );
}
