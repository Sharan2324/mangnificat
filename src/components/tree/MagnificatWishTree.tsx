"use client";

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ==========================================
// 1. TypeScript Interfaces & Types
// ==========================================

export type OrnamentType =
  | 'gold_bauble'
  | 'red_bauble'
  | 'gift_box'
  | 'bell'
  | 'candy_cane'
  | 'snowflake';

export interface Vector3Coords {
  x: number;
  y: number;
  z: number;
}

export interface WishOrnament {
  id: string;
  authorName: string;
  isAnonymous: boolean;
  message: string;
  ornamentType: OrnamentType;
  position: Vector3Coords;
  createdAt?: string;
}

export interface MagnificatTreeProps {
  eventTitle?: string;
  eventYear?: string;
  subline?: string;
  eventDateDisplay?: string;
  eventTimeDisplay?: string;
  initialOrnaments?: WishOrnament[];
  onSaveWish: (wish: Omit<WishOrnament, 'id' | 'createdAt'>) => Promise<WishOrnament>;
  canSubmitWish: boolean;
}

const ORNAMENT_METADATA: Record<OrnamentType, { label: string; emoji: string }> = {
  gold_bauble: { label: 'Gold Bauble', emoji: '🟡' },
  red_bauble: { label: 'Red Bauble', emoji: '🔴' },
  gift_box: { label: 'Gift Box', emoji: '🎁' },
  bell: { label: 'Golden Bell', emoji: '🔔' },
  candy_cane: { label: 'Candy Cane', emoji: '🍬' },
  snowflake: { label: 'Snowflake', emoji: '❄️' },
};

// ==========================================
// 2. Three.js Procedural Geometry Builders
// ==========================================

function buildSnowySpruceTree(): THREE.Group {
  const treeGroup = new THREE.Group();
  treeGroup.name = 'ChristmasTree';

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.65, 1.8, 16),
    new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.9 })
  );
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // Foliage Tiers with Snow Caps
  const tiers = [
    { radius: 2.6, height: 2.6, y: 2.6 },
    { radius: 2.1, height: 2.4, y: 4.1 },
    { radius: 1.6, height: 2.1, y: 5.4 },
    { radius: 1.05, height: 1.7, y: 6.5 },
  ];

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x1e4d3b,
    roughness: 0.75,
    flatShading: true,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
  });

  tiers.forEach((tier, idx) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.radius, tier.height, 24),
      foliageMat
    );
    cone.position.y = tier.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    cone.name = `tree_tier_${idx}`;
    treeGroup.add(cone);

    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(tier.radius * 0.96, tier.height * 0.35, 24),
      snowCapMat
    );
    snowCap.position.y = tier.y + tier.height * 0.33;
    treeGroup.add(snowCap);
  });

  // Spiraling Colorful Fairy Lights
  const lightColors = [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff];
  for (let i = 0; i <= 64; i += 2) {
    const t = i / 64;
    const angle = t * Math.PI * 8;
    const y = 1.8 + t * 5.2;
    const radius = (1 - t * 0.85) * 2.46;

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: lightColors[(i / 2) % lightColors.length] })
    );
    bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    treeGroup.add(bulb);
  }

  return treeGroup;
}

function buildGoldenStarTopper(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 7.55, 0);

  const shape = new THREE.Shape();
  const spikes = 5;
  const outerRadius = 0.55;
  const innerRadius = 0.24;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
  });
  extrudeGeo.center();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xffaa00,
    emissiveIntensity: 0.52,
    metalness: 0.8,
    roughness: 0.2,
  });
  group.add(new THREE.Mesh(extrudeGeo, mat));
  return group;
}

function buildToyTrain(): THREE.Group[] {
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x261a18, roughness: 0.78 });
  const brassMaterial = new THREE.MeshStandardMaterial({ color: 0xd5a83d, metalness: 0.72, roughness: 0.28 });
  const redMaterial = new THREE.MeshStandardMaterial({ color: 0xb51f2b, roughness: 0.42 });
  const greenMaterial = new THREE.MeshStandardMaterial({ color: 0x1e6845, roughness: 0.48 });
  const creamMaterial = new THREE.MeshStandardMaterial({ color: 0xf2d69c, roughness: 0.55 });
  const cars: THREE.Group[] = [];

  const locomotive = new THREE.Group();
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.92), redMaterial);
  chassis.position.y = 0.31;
  locomotive.add(chassis);
  const boiler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.62, 16),
    greenMaterial
  );
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 0.58, 0.04);
  locomotive.add(boiler);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.36), redMaterial);
  cab.position.set(0, 0.56, -0.3);
  locomotive.add(cab);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 12), brassMaterial);
  chimney.position.set(0, 0.78, 0.3);
  locomotive.add(chimney);
  for (const x of [-0.3, 0.3]) {
    for (const z of [-0.29, 0.29]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 12), wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.17, z);
      locomotive.add(wheel);
    }
  }
  locomotive.add(new THREE.PointLight(0xffd575, 0.45, 1.2));
  locomotive.children[locomotive.children.length - 1]!.position.set(0, 0.48, 0.52);
  cars.push(locomotive);

  for (const cargoColor of [creamMaterial, redMaterial]) {
    const wagon = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.68), greenMaterial);
    base.position.y = 0.3;
    wagon.add(base);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.46), cargoColor);
    cargo.position.y = 0.54;
    wagon.add(cargo);
    for (const x of [-0.29, 0.29]) {
      for (const z of [-0.2, 0.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.16, z);
        wagon.add(wheel);
      }
    }
    cars.push(wagon);
  }

  return cars;
}

function buildToyRail(): THREE.Group {
  const rail = new THREE.Group();
  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x9a6330,
    metalness: 0.58,
    roughness: 0.42,
  });
  for (const radius of [3.13, 3.58]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 8, 96), railMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    rail.add(ring);
  }
  const sleeperMaterial = new THREE.MeshStandardMaterial({ color: 0x674329, roughness: 0.83 });
  for (let index = 0; index < 40; index++) {
    const angle = (index / 40) * Math.PI * 2;
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.075, 0.14), sleeperMaterial);
    sleeper.position.set(Math.sin(angle) * 3.355, 0.045, Math.cos(angle) * 3.355);
    sleeper.rotation.y = angle;
    rail.add(sleeper);
  }
  return rail;
}

function buildTreeMat(): THREE.Group {
  const mat = new THREE.Group();
  const wood = new THREE.Mesh(
    new THREE.CylinderGeometry(3.93, 4.02, 0.24, 64),
    new THREE.MeshStandardMaterial({ color: 0x4d3028, roughness: 0.82 })
  );
  wood.position.y = -0.12;
  wood.receiveShadow = true;
  mat.add(wood);
  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(3.88, 0.055, 8, 96),
    new THREE.MeshStandardMaterial({ color: 0xb17c3e, metalness: 0.55, roughness: 0.38 })
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.005;
  mat.add(trim);
  return mat;
}

function buildOrnamentMesh(type: OrnamentType): THREE.Group {
  const group = new THREE.Group();

  // Gold Hook Ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.012, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.2 })
  );
  ring.position.y = 0.22;
  group.add(ring);

  if (type === 'red_bauble' || type === 'gold_bauble') {
    const color = type === 'red_bauble' ? 0xd32f2f : 0xffb300;
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.72,
      roughness: 0.18,
      emissive: color,
      emissiveIntensity: 0.16,
    });
    group.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 20), mat));
  } else if (type === 'gift_box') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.3, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x1976d2, roughness: 0.4 })
    );
    const ribbon1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xffd700 })
    );
    const ribbon2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.32, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xffd700 })
    );
    group.add(box, ribbon1, ribbon2);
  } else if (type === 'bell') {
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.32, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.2 })
    );
    const clapper = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8860b })
    );
    clapper.position.y = -0.16;
    group.add(bell, clapper);
  } else if (type === 'candy_cane') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0, 0.1, 0),
      new THREE.Vector3(0.08, 0.18, 0),
      new THREE.Vector3(0.16, 0.1, 0),
    ]);
    const cane = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 20, 0.045, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xff1744, roughness: 0.3 })
    );
    group.add(cane);
  } else {
    // Snowflake
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0f7fa,
      emissive: 0x80deea,
      emissiveIntensity: 0.32,
    });
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.04), mat);
      bar.rotation.z = (i * Math.PI) / 3;
      group.add(bar);
    }
  }

  return group;
}

function createStarSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.translate(32, 32);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 24 : 11;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 210, 210, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 225, 225, 0.25)';
    ctx.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

// ==========================================
// 3. Main TypeScript Component
// ==========================================

export const MagnificatTree: React.FC<MagnificatTreeProps> = ({
  eventTitle = 'Magnificat',
  eventYear = '2026',
  subline = 'CHRISTMAS WISH TREE',
  eventDateDisplay = '12 December 2026',
  eventTimeDisplay = '11:00 AM ONWARDS',
  initialOrnaments = [],
  onSaveWish,
  canSubmitWish = false,
}) => {
  // Application State
  const [ornaments, setOrnaments] = useState<WishOrnament[]>(initialOrnaments);
  const [countdown, setCountdown] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    complete: boolean;
  } | null>(null);
  const [isPlacingMode, setIsPlacingMode] = useState<boolean>(false);
  const [selectedOrnamentType, setSelectedOrnamentType] = useState<OrnamentType>('gold_bauble');
  const [pendingPosition, setPendingPosition] = useState<Vector3Coords | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState<boolean>(false);
  const [activeWish, setActiveWish] = useState<WishOrnament | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Composer Form State
  const [authorName, setAuthorName] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const eventAt = new Date('2026-12-12T11:00:00+05:30').getTime();
    const updateCountdown = () => {
      const remainingSeconds = Math.max(0, Math.floor((eventAt - Date.now()) / 1000));
      setCountdown({
        days: Math.floor(remainingSeconds / 86_400),
        hours: Math.floor((remainingSeconds % 86_400) / 3_600),
        minutes: Math.floor((remainingSeconds % 3_600) / 60),
        seconds: remainingSeconds % 60,
        complete: remainingSeconds === 0,
      });
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1_000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Three.js Refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const ornamentsGroupRef = useRef<THREE.Group | null>(null);
  const ornamentMeshMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const previewMeshRef = useRef<THREE.Group | null>(null);

  // Mutable refs for event listeners inside WebGL effect
  const isPlacingModeRef = useRef<boolean>(isPlacingMode);
  useEffect(() => {
    isPlacingModeRef.current = isPlacingMode;
  }, [isPlacingMode]);

  // ==========================================
  // 4. Initialize Three.js WebGL Scene
  // ==========================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const isNarrowViewport = container.clientWidth < 640;
    const camera = new THREE.PerspectiveCamera(
      isNarrowViewport ? 58 : 45,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(0, 5.1, isNarrowViewport ? 15.2 : 11.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 3.8, 0);
    controls.enableRotate = true;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minPolarAngle = 0.2;

    // Lighting
    scene.add(new THREE.AmbientLight(0xffecec, 0.62));

    const dirLight = new THREE.DirectionalLight(0xfff5e4, 1.35);
    dirLight.position.set(6, 12, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const warmGlow = new THREE.PointLight(0xffb74d, 1.3, 13);
    warmGlow.position.set(0, 4.5, 2.5);
    scene.add(warmGlow);

    scene.add(buildTreeMat());
    scene.add(buildToyRail());
    const trainCars = buildToyTrain();
    trainCars.forEach((car) => scene.add(car));

    // Tree & Star Topper
    const treeGroup = buildSnowySpruceTree();
    scene.add(treeGroup);

    const topperGroup = buildGoldenStarTopper();
    scene.add(topperGroup);

    // Ornaments Group Container
    const ornamentsGroup = new THREE.Group();
    scene.add(ornamentsGroup);
    ornamentsGroupRef.current = ornamentsGroup;

    // Snowfall Particle System
    const snowCount = 450;
    const snowGeo = new THREE.BufferGeometry();
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount * 3; i += 3) {
      snowPositions[i] = (Math.random() - 0.5) * 24;
      snowPositions[i + 1] = Math.random() * 14;
      snowPositions[i + 2] = (Math.random() - 0.5) * 24;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowParticles = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, transparent: true, opacity: 0.88 })
    );
    scene.add(snowParticles);

    // Subtle Starry Backdrop Sprites
    const starTex = createStarSpriteTexture();
    const bgStarsGroup = new THREE.Group();
    for (let s = 0; s < 36; s++) {
      const spriteMat = new THREE.SpriteMaterial({
        map: starTex,
        transparent: true,
        opacity: 0.35 + Math.random() * 0.45,
      });
      const sprite = new THREE.Sprite(spriteMat);
      const angle = Math.random() * Math.PI * 2;
      const radius = 10 + Math.random() * 10;
      sprite.position.set(
        Math.cos(angle) * radius,
        1.5 + Math.random() * 11,
        Math.sin(angle) * radius - 3
      );
      const scale = 0.45 + Math.random() * 0.75;
      sprite.scale.set(scale, scale, 1);
      bgStarsGroup.add(sprite);
    }
    scene.add(bgStarsGroup);

    // Raycasting for Hover & Click Interactions
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downCoords = { x: 0, y: 0 };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downCoords = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);

      if (isPlacingModeRef.current) {
        const treeCones = treeGroup.children.filter((c) => c.name.startsWith('tree_tier_'));
        const hits = raycaster.intersectObjects(treeCones, false);
        if (hits.length > 0 && previewMeshRef.current) {
          const hit = hits[0]!;
          const normal = hit.face
            ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
            : new THREE.Vector3(0, 0, 1);
          previewMeshRef.current.position.copy(hit.point).addScaledVector(normal, 0.16);
          previewMeshRef.current.visible = true;
          renderer.domElement.style.cursor = 'crosshair';
        } else if (previewMeshRef.current) {
          previewMeshRef.current.visible = false;
          renderer.domElement.style.cursor = 'default';
        }
      } else {
        if (previewMeshRef.current) previewMeshRef.current.visible = false;
        const objects = Array.from(ornamentMeshMapRef.current.values());
        const hits = raycaster.intersectObjects(objects, true);
        renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downCoords.x, e.clientY - downCoords.y) >= 6) return;

      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);

      if (isPlacingModeRef.current) {
        const treeCones = treeGroup.children.filter((c) => c.name.startsWith('tree_tier_'));
        const hits = raycaster.intersectObjects(treeCones, false);
        if (hits.length > 0) {
          const hit = hits[0]!;
          const normal = hit.face
            ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
            : new THREE.Vector3(0, 0, 1);
          const pos = hit.point.clone().addScaledVector(normal, 0.16);

          setPendingPosition({
            x: Number(pos.x.toFixed(3)),
            y: Number(pos.y.toFixed(3)),
            z: Number(pos.z.toFixed(3)),
          });
          setIsPlacingMode(false);
          if (previewMeshRef.current) previewMeshRef.current.visible = false;
          setIsComposerOpen(true);
        }
        return;
      }

      const objects = Array.from(ornamentMeshMapRef.current.values());
      const hits = raycaster.intersectObjects(objects, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0]!.object;
        while (obj && !obj.userData?.wish) {
          obj = obj.parent;
        }
        if (obj?.userData?.wish) {
          setActiveWish(obj.userData.wish as WishOrnament);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Animation Loop
    let frameId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      timer.update();
      const elapsed = timer.getElapsed();

      trainCars.forEach((car, index) => {
        const angle = elapsed * 0.22 - index * 0.25;
        car.position.set(Math.sin(angle) * 3.36, 0, Math.cos(angle) * 3.36);
        car.rotation.y = angle + Math.PI / 2;
      });

      const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let j = 1; j < arr.length; j += 3) {
        arr[j] = arr[j]! - 0.025;
        if (arr[j]! < 0) arr[j] = 14;
      }
      posAttr.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      const narrow = container.clientWidth < 640;
      camera.fov = narrow ? 58 : 45;
      const direction = camera.position.clone().sub(controls.target).normalize();
      const responsiveDistance = narrow ? 15.2 : 11.8;
      camera.position.copy(controls.target).addScaledVector(direction, responsiveDistance);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      timer.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // ==========================================
  // 5. Sync Ornaments & Hover Preview Meshes
  // ==========================================
  useEffect(() => {
    const group = ornamentsGroupRef.current;
    if (!group) return;

    group.clear();
    ornamentMeshMapRef.current.clear();

    ornaments.forEach((wish) => {
      const mesh = buildOrnamentMesh(wish.ornamentType);
      mesh.position.set(wish.position.x, wish.position.y, wish.position.z);
      mesh.userData = { wish };
      group.add(mesh);
      ornamentMeshMapRef.current.set(wish.id, mesh);
    });
  }, [ornaments]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (previewMeshRef.current) {
      scene.remove(previewMeshRef.current);
    }

    const preview = buildOrnamentMesh(selectedOrnamentType);
    preview.visible = false;
    preview.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const meshChild = child as THREE.Mesh;
        const clonedMat = (meshChild.material as THREE.MeshStandardMaterial).clone();
        clonedMat.transparent = true;
        clonedMat.opacity = 0.65;
        meshChild.material = clonedMat;
      }
    });
    scene.add(preview);
    previewMeshRef.current = preview;
  }, [selectedOrnamentType]);

  // ==========================================
  // 6. Form Submission Handler
  // ==========================================
  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!pendingPosition || !message.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const payload: Omit<WishOrnament, 'id' | 'createdAt'> = {
        authorName: isAnonymous ? 'Anonymous' : authorName.trim() || 'Guest',
        isAnonymous,
        message: message.trim(),
        ornamentType: selectedOrnamentType,
        position: pendingPosition,
      };

      const savedWish = await onSaveWish(payload);

      setOrnaments((prev) => [...prev, savedWish]);
      setIsComposerOpen(false);
      setPendingPosition(null);
      setAuthorName('');
      setIsAnonymous(false);
      setMessage('');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Your wish could not be saved. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="home"
      data-nav-section="home"
      data-magnificat-tree-stage="true"
      style={{
        position: 'relative',
        width: '100%',
        height: 'min(100svh, 900px)',
        minHeight: '600px',
        overflow: 'hidden',
        background: 'transparent',
        fontFamily: "'Inter', system-ui, sans-serif",
        userSelect: 'none',
      }}
    >
      {/* Component-local styling for the supplied tree artwork */}
      <style>{`
        .m-calligraphy { font-family: 'Brush Script MT', 'Segoe Script', cursive; }
        .m-serif-poster { font-family: Georgia, serif; }
        .m-title-glow { text-shadow: 0 4px 20px rgba(255, 215, 0, 0.38); }
        .m-crimson-btn {
          background: linear-gradient(135deg, #b91c1c, #991b1b);
          border: 1px solid rgba(253, 224, 71, 0.45);
          box-shadow: 0 4px 16px rgba(185, 28, 28, 0.45);
          color: #ffffff;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.2s ease;
        }
        .m-crimson-btn:hover {
          background: linear-gradient(135deg, #dc2626, #b91c1c);
        }
      `}</style>

      {/* Three.js Canvas Mount */}
      <div ref={mountRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1 }} />

      {/* Top-Left Poster Header & Screenshot-Matched Countdown */}
      <header
        data-tree-header="true"
        style={{
          position: 'absolute',
          top: 24,
          left: 28,
          zIndex: 10,
          pointerEvents: 'none',
          color: '#ffffff',
          maxWidth: '580px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
          <h1
            data-tree-title="true"
            className="m-calligraphy m-title-glow"
            style={{ margin: 0, fontSize: '3.75rem', fontWeight: 400, lineHeight: 1, color: '#fff8e7' }}
          >
            {eventTitle}
          </h1>
          <span
            className="m-serif-poster"
            style={{ fontSize: '1.15rem', fontWeight: 700, color: '#fcd34d', letterSpacing: '0.1em' }}
          >
            {eventYear}
          </span>
        </div>

        <div style={{ marginTop: '2px', marginBottom: '12px' }}>
          <span className="m-calligraphy" style={{ fontSize: '1.55rem', color: '#fde68a', marginRight: '6px' }}>
            Letters from
          </span>
          <span
            className="m-serif-poster"
            style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}
          >
            {subline}
          </span>
        </div>

        <div style={{ borderLeft: '3px solid #f59e0b', paddingLeft: '12px', marginBottom: '14px' }}>
          <div className="m-serif-poster" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fef3c7' }}>
            {eventDateDisplay}
          </div>
          <div style={{ fontSize: '0.75rem', letterSpacing: '0.14em', color: 'rgba(254, 205, 211, 0.85)', marginTop: '2px' }}>
            {eventTimeDisplay}
          </div>
        </div>

        <div aria-live="off" aria-label="Countdown to the Christmas Wish Tree event">
          <div className="m-calligraphy" style={{ fontSize: '1.45rem', color: '#fff8e7', marginBottom: '3px' }}>
            {countdown?.complete ? 'The celebration begins!' : 'There are only'}
          </div>
          {countdown && !countdown.complete ? (
            <div
              className="m-serif-poster m-title-glow"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28em', alignItems: 'baseline', fontSize: 'clamp(1.15rem, 2.3vw, 2rem)', fontWeight: 700, color: '#fff8e7', lineHeight: 1.25 }}
            >
              <span>{String(countdown.days).padStart(2, '0')} <small style={{ fontSize: '0.52em' }}>days</small></span>
              <span>{String(countdown.hours).padStart(2, '0')} <small style={{ fontSize: '0.52em' }}>hours</small></span>
              <span>{String(countdown.minutes).padStart(2, '0')} <small style={{ fontSize: '0.52em' }}>mins</small></span>
              <span>{String(countdown.seconds).padStart(2, '0')} <small style={{ fontSize: '0.52em' }}>secs</small></span>
            </div>
          ) : null}
        </div>

        <div style={{ marginTop: '12px', fontSize: '0.78rem', color: 'rgba(255, 228, 230, 0.85)' }}>
          <div>
            <strong style={{ color: '#fde68a' }}>{ornaments.length}</strong> wishes hanging on the tree
          </div>
          <div style={{ fontSize: '0.7rem', color: 'rgba(254, 205, 211, 0.65)', marginTop: '2px' }}>
            Drag to rotate · Click any ornament to read
          </div>
        </div>
      </header>

      {/* Top-Right Wish Action */}
      <div data-tree-wish-action="true" style={{ position: 'absolute', top: 24, right: 28, zIndex: 10 }}>
        {canSubmitWish ? (
          <button
            type="button"
            className="m-crimson-btn"
            onClick={() => {
              setActiveWish(null);
              setIsPlacingMode((prev) => !prev);
            }}
            style={{ padding: '11px 18px', borderRadius: '10px', fontWeight: 600, fontSize: '0.9rem' }}
          >
            {isPlacingMode ? 'Cancel Placement' : '+ Hang Your Wish'}
          </button>
        ) : (
          <span
            style={{ display: 'inline-block', maxWidth: 220, padding: '10px 14px', borderRadius: 10, color: '#fff8e7', background: 'rgba(24, 4, 8, 0.82)', border: '1px solid rgba(253, 224, 71, 0.35)', fontSize: '0.8rem' }}
          >
            Sign in with an active club member account to add your wish.
          </span>
        )}
      </div>

      {/* Bottom Placement Mode Banner */}
      {isPlacingMode && (
        <div
          data-placement-guide="true"
          style={{
            position: 'absolute',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10,
            boxSizing: 'border-box',
            width: 'min(560px, calc(100% - 24px))',
            flexWrap: 'wrap',
            justifyContent: 'center',
            background: 'rgba(24, 4, 8, 0.92)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(253, 224, 71, 0.35)',
            borderRadius: '18px',
            padding: '10px 20px',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '0.88rem',
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)',
          }}
        >
          <span style={{ flex: '1 0 100%', textAlign: 'center' }}>
            Choose an ornament, then tap or click where you want it on the tree.
          </span>
          <select
            value={selectedOrnamentType}
            onChange={(e) => setSelectedOrnamentType(e.target.value as OrnamentType)}
            style={{
              flex: '1 1 210px',
              minWidth: 0,
              maxWidth: '100%',
              background: '#1e293b',
              color: '#fff',
              border: '1px solid #475569',
              borderRadius: '8px',
              padding: '5px 10px',
              fontSize: '0.85rem',
            }}
          >
            {(Object.keys(ORNAMENT_METADATA) as OrnamentType[]).map((type) => (
              <option key={type} value={type}>
                {ORNAMENT_METADATA[type].emoji} {ORNAMENT_METADATA[type].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setIsPlacingMode(false)}
            style={{
              background: 'rgba(255,255,255,0.12)',
              color: '#e2e8f0',
              border: 'none',
              borderRadius: '8px',
              padding: '5px 12px',
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
              Close
          </button>
        </div>
      )}

      {/* Wish Composer Modal */}
      {isComposerOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            background: 'rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleFormSubmit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tree-wish-composer-title"
            style={{
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '430px',
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              padding: 'clamp(16px, 5vw, 24px)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <h2 id="tree-wish-composer-title" className="m-serif-poster" style={{ margin: 0, fontSize: '1.25rem', color: '#7f1d1d' }}>
                Letter from Christmas
              </h2>
              <button
                type="button"
                aria-label="Close wish form"
                onClick={() => {
                  setIsComposerOpen(false);
                  setPendingPosition(null);
                }}
                style={{ border: '1px solid #ead6ad', borderRadius: '50%', width: 36, height: 36, background: '#fffaf0', color: '#5b1b34', fontSize: '1.35rem', lineHeight: 1, cursor: 'pointer' }}
              >
                ×
              </button>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: '#fffbeb',
                  color: '#92400e',
                  border: '1px solid #fde68a',
                }}
              >
                {ORNAMENT_METADATA[selectedOrnamentType].emoji} {ORNAMENT_METADATA[selectedOrnamentType].label}
              </span>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>
                Your Name
              </label>
              <input
                type="text"
                maxLength={50}
                disabled={isAnonymous}
                value={isAnonymous ? 'Anonymous' : authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Enter your name"
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                }}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', marginBottom: '14px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              <span>Send anonymously</span>
            </label>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Your Message of Hope</label>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{message.length} / 500</span>
              </div>
              <textarea
                required
                rows={4}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a memory, prayer, or Christmas wish..."
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                  fontFamily: 'inherit',
                  resize: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button
                type="button"
                onClick={() => {
                  setIsComposerOpen(false);
                  setPendingPosition(null);
                }}
                style={{
                  padding: '10px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#e2e8f0',
                  color: '#1e293b',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="m-crimson-btn"
                style={{ padding: '10px 18px', borderRadius: '8px', fontWeight: 600 }}
              >
                {isSubmitting ? 'Hanging...' : 'Hang Ornament'}
              </button>
            </div>
            {submitError && <p role="alert" style={{ color: '#991b1b', margin: '12px 0 0', fontSize: '0.85rem' }}>{submitError}</p>}
          </form>
        </div>
      )}

      {/* Wish Reader Modal */}
      {activeWish && (
        <div
          onClick={() => setActiveWish(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            background: 'rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '430px',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.12em', color: '#b91c1c', fontWeight: 700, marginBottom: '4px' }}>
              Letters from Christmas
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 className="m-serif-poster" style={{ margin: 0, fontSize: '1.1rem' }}>
                From: {activeWish.isAnonymous ? 'Anonymous' : activeWish.authorName}
              </h3>
              <span style={{ fontSize: '1.35rem' }}>
                {ORNAMENT_METADATA[activeWish.ornamentType]?.emoji || '🎄'}
              </span>
            </div>

            <p
              style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                lineHeight: 1.65,
                fontSize: '0.92rem',
                color: '#1e293b',
                background: '#fefce8',
                padding: '14px',
                borderRadius: '12px',
                border: '1px solid #fef08a',
              }}
            >
              {activeWish.message}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
              <button
                type="button"
                onClick={() => setActiveWish(null)}
                className="m-crimson-btn"
                style={{ padding: '10px 18px', borderRadius: '8px', fontWeight: 600 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MagnificatTree;
