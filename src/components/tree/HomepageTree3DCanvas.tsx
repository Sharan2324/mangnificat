"use client";

/**
 * HomepageTree3DCanvas.tsx
 *
 * Stage 5B-2 Milestone 2 / 6 / 7A / 7B / 7C / 7D — Production 3D Christmas Wish Tree Renderer
 *
 * - Consumes Phase 1 deterministic TREE_SLOTS (150 positions, read-only).
 * - Organic layered evergreen boughs (1 InstancedMesh of 132 pine-bough tufts +
 *   inner core cone), extruded 5-point Bethlehem apex star, stylized ornaments
 *   per OrnamentType with gold hanger caps, restrained empty-slot buds,
 *   36 warm fairy lights, and 40 restrained ambient snow particles.
 * - Zero per-frame object allocations inside useFrame.
 * - Respects prefers-reduced-motion, IntersectionObserver, and document.hidden.
 * - Transparent Canvas compositing (alpha: true) for the 7A Christmas room stage.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import {
  buildDeterministicSlotMap3D,
  resolveTree3DCamera,
  resolveTree3DDpr,
  resolveTree3DFrameloop,
} from "@/lib/festival/homepage-tree-3d";
import {
  buildAmbientSnowSeeds,
  buildDeterministicBoughSpecs,
  buildFairyLightSpecs,
  createFivePointStarGeometry,
  createFoliageBoughGeometry,
  createPurpleRibbonGeometry,
  createStyledOrnamentGeometry,
} from "@/lib/festival/homepage-tree-3d-art";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import {
  FOLIAGE_BASE_Y,
  FOLIAGE_TOP_Y,
  ORNAMENT_BOUNDING_RADII,
  TREE_BASE_RADIUS,
  TREE_HEIGHT,
  type TreeSlot,
} from "@/lib/festival/tree-slots";
import type {
  OrnamentType,
  PublicTreeWishDto,
} from "@/lib/validation/tree-wish-schemas";

export interface HomepageTree3DCanvasProps {
  wishes: readonly PublicTreeWishDto[];
  selectedWishId?: string | null;
  onSelectWish?: (wish: PublicTreeWishDto) => void;
  onCanvasReady?: (metrics?: { drawCalls: number }) => void;
  onWebGLError?: (error: Error) => void;
}

/**
 * Measures gl.info.render.calls after a real completed WebGL render pass.
 */
function DrawCallReporter({
  onMeasured,
}: {
  onMeasured: (calls: number) => void;
}) {
  const { gl, invalidate } = useThree();
  const reportedRef = useRef(false);
  const frameCountRef = useRef(0);

  useEffect(() => {
    // Ensure at least 2 frames execute even in frameloop="demand" so
    // gl.info.render.calls reflects a completed render pass.
    invalidate();
  }, [invalidate]);

  useFrame(() => {
    if (reportedRef.current) return;
    frameCountRef.current += 1;
    if (frameCountRef.current === 1) {
      invalidate();
      return;
    }
    if (gl.info.render.calls > 0) {
      reportedRef.current = true;
      onMeasured(gl.info.render.calls);
    }
  });

  return null;
}

function OrganicEvergreenFoliage() {
  const boughMeshRef = useRef<THREE.InstancedMesh>(null);
  const boughSpecs = useMemo(() => buildDeterministicBoughSpecs(), []);

  const { boughGeometry, boughMaterial } = useMemo(() => {
    const geom = createFoliageBoughGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: "#072413",
      emissiveIntensity: 0.08,
      roughness: 0.82,
      metalness: 0.04,
    });
    return { boughGeometry: geom, boughMaterial: mat };
  }, []);

  useEffect(() => {
    return () => {
      boughGeometry.dispose();
      boughMaterial.dispose();
    };
  }, [boughGeometry, boughMaterial]);

  const boughArgs = useMemo(
    () =>
      [boughGeometry, boughMaterial, boughSpecs.length] as [
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial,
        number,
      ],
    [boughGeometry, boughMaterial, boughSpecs.length]
  );

  useEffect(() => {
    const mesh = boughMeshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < boughSpecs.length; i += 1) {
      const spec = boughSpecs[i]!;
      dummy.position.set(spec.position[0], spec.position[1], spec.position[2]);
      dummy.rotation.set(spec.rotation[0], spec.rotation[1], spec.rotation[2]);
      dummy.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(spec.colorHex);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boughSpecs]);

  const foliageHeight = FOLIAGE_TOP_Y - FOLIAGE_BASE_Y;

  return (
    <group name="organic-evergreen-foliage">
      <mesh position={[0, FOLIAGE_BASE_Y + foliageHeight / 2, 0]}>
        <coneGeometry args={[TREE_BASE_RADIUS * 0.94, foliageHeight, 24]} />
        <meshStandardMaterial color="#114226" roughness={0.9} />
      </mesh>

      <instancedMesh
        ref={boughMeshRef}
        name="stylized-pine-boughs"
        args={boughArgs}
      />
    </group>
  );
}

function TreeFairyLights({ animate }: { animate: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const haloMeshRef = useRef<THREE.InstancedMesh>(null);
  const specs = useMemo(() => buildFairyLightSpecs(), []);
  const dummyRef = useRef(new THREE.Object3D());

  const { geometry, material, haloGeometry, haloMaterial } = useMemo(() => {
    const geom = new THREE.SphereGeometry(0.025, 8, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.98,
      toneMapped: false,
    });
    const hGeom = new THREE.SphereGeometry(0.056, 8, 6);
    const hMat = new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    return {
      geometry: geom,
      material: mat,
      haloGeometry: hGeom,
      haloMaterial: hMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      haloGeometry.dispose();
      haloMaterial.dispose();
    };
  }, [geometry, material, haloGeometry, haloMaterial]);

  const lightArgs = useMemo(
    () =>
      [geometry, material, specs.length] as [
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial,
        number,
      ],
    [geometry, material, specs.length]
  );

  const haloArgs = useMemo(
    () =>
      [haloGeometry, haloMaterial, specs.length] as [
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial,
        number,
      ],
    [haloGeometry, haloMaterial, specs.length]
  );

  useEffect(() => {
    const mesh = meshRef.current;
    const haloMesh = haloMeshRef.current;
    if (!mesh) return;
    const dummy = dummyRef.current;
    const color = new THREE.Color();

    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i]!;
      dummy.position.set(spec.position[0], spec.position[1], spec.position[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (haloMesh) {
        haloMesh.setMatrixAt(i, dummy.matrix);
      }
      color.set(spec.colorHex);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (haloMesh) {
      haloMesh.instanceMatrix.needsUpdate = true;
      haloMesh.computeBoundingSphere();
    }
  }, [specs]);

  useFrame(({ clock }) => {
    if (!animate) return;
    const mesh = meshRef.current;
    const haloMesh = haloMeshRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    const dummy = dummyRef.current;

    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i]!;
      const pulse = 0.88 + 0.16 * Math.sin(t * 1.25 + spec.phase);
      dummy.position.set(spec.position[0], spec.position[1], spec.position[2]);
      dummy.scale.setScalar(pulse);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (haloMesh) {
        haloMesh.setMatrixAt(i, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (haloMesh) {
      haloMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="tree-fairy-lights-group">
      <instancedMesh
        ref={meshRef}
        name="tree-fairy-lights"
        args={lightArgs}
      />
      <instancedMesh
        ref={haloMeshRef}
        name="tree-fairy-light-halos"
        args={haloArgs}
      />
    </group>
  );
}

function AmbientSnow({ animate }: { animate: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => buildAmbientSnowSeeds(), []);
  const dummyRef = useRef(new THREE.Object3D());
  const yOffsetsRef = useRef<Float32Array | null>(null);

  const { geometry, material } = useMemo(() => {
    const geom = new THREE.SphereGeometry(0.015, 6, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: "#f8fafc",
      transparent: true,
      opacity: 0.42,
    });
    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const snowArgs = useMemo(
    () =>
      [geometry, material, seeds.length] as [
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial,
        number,
      ],
    [geometry, material, seeds.length]
  );

  useEffect(() => {
    const offsets = new Float32Array(seeds.length);
    for (let i = 0; i < seeds.length; i += 1) {
      offsets[i] = seeds[i]!.y;
    }
    yOffsetsRef.current = offsets;

    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = dummyRef.current;
    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i]!;
      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [seeds]);

  useFrame(({ clock }, delta) => {
    if (!animate) return;
    const mesh = meshRef.current;
    const offsets = yOffsetsRef.current;
    if (!mesh || !offsets) return;

    const dt = Math.min(delta, 0.05);
    const elapsed = clock.getElapsedTime();
    const dummy = dummyRef.current;

    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i]!;
      let nextY = offsets[i]! - s.speed * dt;
      if (nextY < 0.15) {
        nextY = 4.35;
      }
      offsets[i] = nextY;

      const driftX = s.x + Math.sin(elapsed * 0.6 + s.swayPhase) * 0.08;
      dummy.position.set(driftX, nextY, s.z);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      name="ambient-snow"
      args={snowArgs}
    />
  );
}

function PurpleVelvetRibbon() {
  const { ribbonGeometry, ribbonMaterial } = useMemo(() => {
    const geom = createPurpleRibbonGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: "#581c87",
      emissive: "#2e1065",
      emissiveIntensity: 0.2,
      roughness: 0.6,
      metalness: 0.18,
    });
    return { ribbonGeometry: geom, ribbonMaterial: mat };
  }, []);

  useEffect(() => {
    return () => {
      ribbonGeometry.dispose();
      ribbonMaterial.dispose();
    };
  }, [ribbonGeometry, ribbonMaterial]);

  return (
    <mesh
      name="purple-velvet-ribbon"
      geometry={ribbonGeometry}
      material={ribbonMaterial}
    />
  );
}

function BethlehemApexStar() {
  const { starGeometry, starMaterial } = useMemo(() => {
    const geom = createFivePointStarGeometry(0.18, 0.076, 0.042);
    const mat = new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      emissive: "#d97706",
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.85,
    });
    return { starGeometry: geom, starMaterial: mat };
  }, []);

  useEffect(() => {
    return () => {
      starGeometry.dispose();
      starMaterial.dispose();
    };
  }, [starGeometry, starMaterial]);

  return (
    <group position={[0, TREE_HEIGHT + 0.14, 0]} name="tree-apex-star">
      <mesh geometry={starGeometry} material={starMaterial} />
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.024, 0.036, 0.08, 12]} />
        <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.85} />
      </mesh>
    </group>
  );
}

function OrnamentHangerCaps({
  items,
}: {
  items: Array<{ slot: TreeSlot; wish: PublicTreeWishDto }>;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const { geometry, material } = useMemo(() => {
    const geom = new THREE.CylinderGeometry(0.011, 0.015, 0.016, 10);
    const mat = new THREE.MeshStandardMaterial({
      color: "#eab308",
      roughness: 0.25,
      metalness: 0.88,
    });
    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const capArgs = useMemo(
    () =>
      [geometry, material, items.length] as [
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial,
        number,
      ],
    [geometry, material, items.length]
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      const r = ORNAMENT_BOUNDING_RADII[item.wish.ornamentType];
      dummy.position.set(item.slot.x, item.slot.y + r * 0.82, item.slot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      name="ornament-hanger-caps"
      args={capArgs}
    />
  );
}

interface PublishedOrnamentBucketProps {
  ornamentType: OrnamentType;
  items: Array<{ slot: TreeSlot; wish: PublicTreeWishDto }>;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  selectedWishId?: string | null;
  onSelectWish?: (wish: PublicTreeWishDto) => void;
}

function PublishedOrnamentBucket({
  ornamentType,
  items,
  geometry,
  material,
  selectedWishId,
  onSelectWish,
}: PublishedOrnamentBucketProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredWishId, setHoveredWishId] = useState<string | null>(null);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    const baseScale =
      ORNAMENT_BOUNDING_RADII[ornamentType] <= 0.055 ? 1.32 : 1.18;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      const isSelected = selectedWishId === item.wish.id;
      const isHovered = hoveredWishId === item.wish.id;
      const scale = isSelected
        ? baseScale + 0.3
        : isHovered
          ? baseScale + 0.16
          : baseScale;

      dummy.position.set(item.slot.x, item.slot.y, item.slot.z);
      dummy.rotation.set(0, (item.slot.branchAngle * Math.PI) / 180, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, ornamentType, selectedWishId, hoveredWishId]);

  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (typeof event.instanceId !== "number") return;
    const item = items[event.instanceId];
    if (item && onSelectWish) {
      onSelectWish(item.wish);
    }
  }

  function handlePointerOver(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation();
    document.body.style.cursor = "pointer";
    if (typeof event.instanceId === "number") {
      const item = items[event.instanceId];
      if (item && item.wish.id !== hoveredWishId) {
        setHoveredWishId(item.wish.id);
      }
    }
  }

  function handlePointerOut() {
    document.body.style.cursor = "";
    if (hoveredWishId !== null) {
      setHoveredWishId(null);
    }
  }

  const instancedArgs = useMemo(
    () =>
      [geometry, material, items.length] as [
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial,
        number,
      ],
    [geometry, material, items.length]
  );

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      name={`published-ornaments-${ornamentType}`}
      args={instancedArgs}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    />
  );
}

function PublishedOrnamentHalos({
  items,
}: {
  items: Array<{ slot: TreeSlot; wish: PublicTreeWishDto }>;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const { geometry, material } = useMemo(() => {
    const geom = new THREE.SphereGeometry(0.095, 10, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: "#fde68a",
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const haloArgs = useMemo(
    () =>
      [geometry, material, items.length] as [
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial,
        number,
      ],
    [geometry, material, items.length]
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      dummy.position.set(item.slot.x, item.slot.y, item.slot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      name="published-ornament-halos"
      args={haloArgs}
    />
  );
}

function EmptySlotInstances({ slots }: { slots: TreeSlot[] }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const { geometry, material } = useMemo(() => {
    const geom = new THREE.SphereGeometry(0.022, 8, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: "#8a7352",
      roughness: 0.85,
      metalness: 0.1,
      transparent: true,
      opacity: 0.15,
    });
    return { geometry: geom, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i]!;
      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [slots]);

  const emptyArgs = useMemo(
    () =>
      [geometry, material, slots.length] as [
        THREE.BufferGeometry,
        THREE.MeshStandardMaterial,
        number,
      ],
    [geometry, material, slots.length]
  );

  if (slots.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      name="reserved-empty-slots"
      args={emptyArgs}
    />
  );
}

interface TreeSceneContentProps {
  wishes: readonly PublicTreeWishDto[];
  selectedWishId?: string | null;
  animateAmbience: boolean;
  onSelectWish?: (wish: PublicTreeWishDto) => void;
}

function TreeSceneContent({
  wishes,
  selectedWishId,
  animateAmbience,
  onSelectWish,
}: TreeSceneContentProps) {
  const slotMap = useMemo(() => buildDeterministicSlotMap3D(wishes), [wishes]);

  const sharedResources = useMemo(() => {
    const resources = new Map<
      OrnamentType,
      {
        geometry: THREE.BufferGeometry;
        material: THREE.MeshStandardMaterial;
      }
    >();

    for (const type of slotMap.publishedByType.keys()) {
      const meta = ORNAMENT_METADATA[type];
      const geometry = createStyledOrnamentGeometry(type);
      const isGlossy =
        type === "CLASSIC_BAUBLE" ||
        type === "HEART" ||
        type === "MAGNIFICAT" ||
        type === "SNOWFLAKE";
      const material = new THREE.MeshStandardMaterial({
        color: meta.colorHex,
        emissive: meta.accentHex,
        emissiveIntensity: 0.4,
        roughness: isGlossy ? 0.14 : 0.24,
        metalness: isGlossy ? 0.65 : 0.48,
      });
      resources.set(type, { geometry, material });
    }

    return resources;
  }, [slotMap.publishedByType]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = "";
      for (const { geometry, material } of sharedResources.values()) {
        geometry.dispose();
        material.dispose();
      }
    };
  }, [sharedResources]);

  const allPublishedItems = useMemo(() => {
    const list: Array<{ slot: TreeSlot; wish: PublicTreeWishDto }> = [];
    for (const bucket of slotMap.publishedByType.values()) {
      list.push(...bucket);
    }
    return list;
  }, [slotMap.publishedByType]);

  const selectedSlot = useMemo(() => {
    if (!selectedWishId) return null;
    return (
      slotMap.entries.find((entry) => entry.wish?.id === selectedWishId) ?? null
    );
  }, [slotMap.entries, selectedWishId]);

  return (
    <group name="magnificat-production-christmas-tree">
      {/* Soft contact shadow grounding the tree onto the room rug */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.42, 32]} />
        <meshBasicMaterial color="#12050a" transparent opacity={0.42} />
      </mesh>

      {/* Festive wooden/burgundy tree stand & trunk */}
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.42, 0.56, 0.09, 24]} />
        <meshStandardMaterial color="#6b1d35" roughness={0.55} metalness={0.22} />
      </mesh>
      <mesh position={[0, FOLIAGE_BASE_Y / 2 + 0.04, 0]}>
        <cylinderGeometry args={[0.16, 0.22, FOLIAGE_BASE_Y, 16]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.85} />
      </mesh>

      {/* Organic layered evergreen foliage (core + 132 instanced pine boughs) */}
      <OrganicEvergreenFoliage />

      {/* Winding purple-velvet ribbon (1 draw call) */}
      <PurpleVelvetRibbon />

      {/* 48 warm white/golden fairy lights with soft halos */}
      <TreeFairyLights animate={animateAmbience} />

      {/* 40 restrained ambient snow particles */}
      <AmbientSnow animate={animateAmbience} />

      {/* 5-point extruded golden Bethlehem star */}
      <BethlehemApexStar />

      {/* Restrained empty / reserved slots (1 instanced draw call) */}
      <EmptySlotInstances slots={slotMap.emptySlots} />

      {/* Soft warm halos behind published wish ornaments (1 instanced draw call) */}
      <PublishedOrnamentHalos items={allPublishedItems} />

      {/* Gold ornament hanger caps for published wishes (1 instanced draw call) */}
      <OrnamentHangerCaps items={allPublishedItems} />

      {/* Stylized published wish ornaments grouped by OrnamentType */}
      {Array.from(slotMap.publishedByType.entries()).map(([type, items]) => {
        const res = sharedResources.get(type);
        if (!res) return null;
        return (
          <PublishedOrnamentBucket
            key={type}
            ornamentType={type}
            items={items}
            geometry={res.geometry}
            material={res.material}
            selectedWishId={selectedWishId}
            onSelectWish={onSelectWish}
          />
        );
      })}

      {/* Selection highlight halo around the currently selected ornament */}
      {selectedSlot && (
        <mesh
          position={[selectedSlot.slot.x, selectedSlot.slot.y, selectedSlot.slot.z]}
          name="selected-ornament-halo"
        >
          <sphereGeometry args={[0.115, 16, 12]} />
          <meshBasicMaterial
            color="#fef08a"
            transparent
            opacity={0.35}
            wireframe
          />
        </mesh>
      )}
    </group>
  );
}

export default function HomepageTree3DCanvas({
  wishes,
  selectedWishId = null,
  onSelectWish,
  onCanvasReady,
  onWebGLError,
}: HomepageTree3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cleanupContextListenersRef = useRef<(() => void) | null>(null);
  const { prefersReducedMotion, effectiveAnimationsEnabled } =
    useAnimationPreference();

  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isDocumentHidden, setIsDocumentHidden] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [drawCalls, setDrawCalls] = useState<number | null>(null);

  useEffect(() => {
    const updateViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentHidden(document.hidden);
    };
    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      cleanupContextListenersRef.current?.();
      cleanupContextListenersRef.current = null;
    };
  }, []);

  const reducedMotion = prefersReducedMotion || !effectiveAnimationsEnabled;
  const frameloop = resolveTree3DFrameloop({
    reducedMotion,
    isInViewport,
    isDocumentHidden,
  });
  const animateAmbience = frameloop === "always" && !reducedMotion;
  const dpr = resolveTree3DDpr(isMobileViewport);
  const camera = resolveTree3DCamera(isMobileViewport);

  return (
    <div
      ref={containerRef}
      data-testid="homepage-tree-3d-canvas"
      data-webgl-ready={canvasReady ? "true" : "false"}
      data-draw-calls={drawCalls !== null ? String(drawCalls) : undefined}
      className="relative h-[350px] w-full sm:h-[560px] lg:h-[620px]"
    >
      <Canvas
        frameloop={frameloop}
        dpr={dpr}
        shadows={false}
        camera={{
          position: camera.position,
          fov: camera.fov,
          near: 0.1,
          far: 50,
        }}
        gl={{
          alpha: true,
          antialias: !isMobileViewport,
          powerPreference: isMobileViewport ? "default" : "high-performance",
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          const handleContextLost = (event: Event) => {
            event.preventDefault();
            onWebGLError?.(new Error("WebGL context lost during rendering."));
          };
          const handleContextRestored = () => {
            // Keep fallback active per Stage 5B-1 policy; listener cleaned on unmount.
          };
          dom.addEventListener("webglcontextlost", handleContextLost, false);
          dom.addEventListener(
            "webglcontextrestored",
            handleContextRestored,
            false
          );
          cleanupContextListenersRef.current?.();
          cleanupContextListenersRef.current = () => {
            dom.removeEventListener("webglcontextlost", handleContextLost);
            dom.removeEventListener(
              "webglcontextrestored",
              handleContextRestored
            );
          };

          setCanvasReady(true);
        }}
        onError={() => {
          onWebGLError?.(
            new Error("WebGL canvas failed to initialize in HomepageTree3DCanvas.")
          );
        }}
        style={{ width: "100%", height: "100%", background: "transparent" }}
      >
        <ambientLight intensity={0.85} />
        <hemisphereLight args={["#fff7ed", "#5c2d16", 0.85]} />
        <directionalLight position={[4, 6, 5]} intensity={1.65} color="#fff7ed" />
        <directionalLight position={[-3.5, 4.5, -4]} intensity={0.75} color="#dbeafe" />
        <pointLight
          position={[3, 2.2, 2.5]}
          intensity={2.2}
          distance={12}
          decay={1}
          color="#fde68a"
        />
        <pointLight
          position={[-3.2, 2.8, 2.0]}
          intensity={1.4}
          distance={12}
          decay={1}
          color="#bfdbfe"
        />

        <DrawCallReporter
          onMeasured={(calls) => {
            setDrawCalls(calls);
            onCanvasReady?.({ drawCalls: calls });
          }}
        />

        <TreeSceneContent
          wishes={wishes}
          selectedWishId={selectedWishId}
          animateAmbience={animateAmbience}
          onSelectWish={onSelectWish}
        />

        <OrbitControls
          target={camera.target}
          enablePan={false}
          minDistance={camera.minDistance}
          maxDistance={camera.maxDistance}
          autoRotate={animateAmbience}
          autoRotateSpeed={0.5}
        />
      </Canvas>
    </div>
  );
}
