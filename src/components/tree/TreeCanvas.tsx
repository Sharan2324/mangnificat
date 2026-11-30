"use client";

/**
 * TreeCanvas.tsx
 *
 * Phase 2 — Isolated 3D Renderer Foundation (React Three Fiber)
 * TEMPORARY PROCEDURAL ENGINEERING PLACEHOLDER
 *
 * Renders the Phase 1 deterministic 150-slot layout (`TREE_SLOTS`) and the
 * nonzero clock exclusion AABB (`CLOCK_EXCLUSION_VOLUME`) using primitive
 * Three.js geometries. Never recomputes or reassigns slot coordinates.
 * Not integrated into the homepage; not final artwork.
 */

import { useEffect, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  CLOCK_EXCLUSION_VOLUME,
  FOLIAGE_BASE_Y,
  FOLIAGE_TOP_Y,
  TREE_BASE_RADIUS,
  TREE_HEIGHT,
  TREE_SLOTS,
} from "@/lib/festival/tree-slots";
import {
  ORNAMENT_PLACEHOLDER_COLORS,
  createPlaceholderOrnamentGeometry,
} from "@/lib/festival/tree-ornament-geometry";
import { ORNAMENT_TYPES, type OrnamentType } from "@/lib/validation/tree-wish-schemas";

export interface TreeCanvasProps {
  reducedMotion: boolean;
  isMobileViewport: boolean;
  showClockExclusionBox?: boolean;
  onCanvasReady?: () => void;
  onWebGLError?: (error: Error) => void;
}

function ProceduralPlaceholderTree({
  showClockExclusionBox = true,
}: {
  showClockExclusionBox: boolean;
}) {
  const foliageHeight = FOLIAGE_TOP_Y - FOLIAGE_BASE_Y;
  const foliageCenterY = FOLIAGE_BASE_Y + foliageHeight / 2;

  const geometries = useMemo(() => {
    const map = new Map<OrnamentType, THREE.BufferGeometry>();
    for (const type of ORNAMENT_TYPES) {
      map.set(type, createPlaceholderOrnamentGeometry(type));
    }
    return map;
  }, []);

  useEffect(() => {
    return () => {
      for (const geom of geometries.values()) {
        geom.dispose();
      }
    };
  }, [geometries]);

  return (
    <group name="temporary-procedural-christmas-tree">
      {/* Trunk cylinder (y: 0 .. FOLIAGE_BASE_Y) */}
      <mesh position={[0, FOLIAGE_BASE_Y / 2, 0]}>
        <cylinderGeometry args={[0.2, 0.24, FOLIAGE_BASE_Y, 16]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
      </mesh>

      {/* Temporary conical foliage placeholder matching TREE_BASE_RADIUS & FOLIAGE_*_Y */}
      <mesh position={[0, foliageCenterY, 0]}>
        <coneGeometry args={[TREE_BASE_RADIUS, foliageHeight, 32]} />
        <meshStandardMaterial color="#14532d" roughness={0.85} />
      </mesh>

      {/* Top star / apex marker at TREE_HEIGHT */}
      <mesh position={[0, TREE_HEIGHT + 0.1, 0]}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial
          color="#eab308"
          emissive="#ca8a04"
          emissiveIntensity={0.4}
          roughness={0.3}
          metalness={0.6}
        />
      </mesh>

      {/* Temporary visual representation of CLOCK_EXCLUSION_VOLUME */}
      {showClockExclusionBox && (
        <mesh
          position={[
            CLOCK_EXCLUSION_VOLUME.cx,
            CLOCK_EXCLUSION_VOLUME.cy,
            CLOCK_EXCLUSION_VOLUME.cz,
          ]}
          name="clock-exclusion-volume-placeholder"
        >
          <boxGeometry
            args={[
              CLOCK_EXCLUSION_VOLUME.halfWidth * 2,
              CLOCK_EXCLUSION_VOLUME.halfHeight * 2,
              CLOCK_EXCLUSION_VOLUME.halfDepth * 2,
            ]}
          />
          <meshStandardMaterial
            color="#d6b477"
            emissive="#54182f"
            emissiveIntensity={0.35}
            transparent
            opacity={0.45}
            wireframe
          />
        </mesh>
      )}

      {/* Deterministic 150 slots from Phase 1 TREE_SLOTS (zero coordinate recalculation) */}
      {TREE_SLOTS.map((slot) => {
        const ornamentType =
          ORNAMENT_TYPES[(slot.slotIndex - 1) % ORNAMENT_TYPES.length]!;
        const geometry = geometries.get(ornamentType)!;
        const color = ORNAMENT_PLACEHOLDER_COLORS[ornamentType];

        return (
          <mesh
            key={slot.slotIndex}
            position={[slot.x, slot.y, slot.z]}
            geometry={geometry}
            name={`slot-${slot.slotIndex}-${ornamentType}`}
          >
            <meshStandardMaterial
              color={color}
              roughness={0.35}
              metalness={0.25}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export default function TreeCanvas({
  reducedMotion,
  isMobileViewport,
  showClockExclusionBox = true,
  onCanvasReady,
  onWebGLError,
}: TreeCanvasProps) {
  return (
    <Canvas
      dpr={isMobileViewport ? [1, 1.5] : [1, 2]}
      shadows={false}
      camera={{ position: [0, 2.0, 5.2], fov: 45, near: 0.1, far: 50 }}
      gl={{
        antialias: !isMobileViewport,
        powerPreference: isMobileViewport ? "default" : "high-performance",
      }}
      onCreated={() => {
        onCanvasReady?.();
      }}
      onError={() => {
        onWebGLError?.(
          new Error("WebGL canvas failed to initialize in TreeCanvas.")
        );
      }}
      style={{ width: "100%", height: "100%" }}
    >
      <color attach="background" args={["#2a0d19"]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 6, 5]} intensity={1.2} />
      <pointLight position={[-3, 2.5, 3]} intensity={0.7} color="#fde68a" />

      <ProceduralPlaceholderTree showClockExclusionBox={showClockExclusionBox} />

      <OrbitControls
        target={[0, 1.85, 0]}
        enablePan={false}
        minDistance={3.0}
        maxDistance={8.5}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.55}
      />
    </Canvas>
  );
}
