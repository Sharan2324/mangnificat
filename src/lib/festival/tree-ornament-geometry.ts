/**
 * tree-ornament-geometry.ts
 *
 * Phase 2 — Magnificat 2026 Christmas Tree Renderer Foundation
 * TEMPORARY PROCEDURAL ENGINEERING PLACEHOLDER GEOMETRIES
 *
 * Every ornament geometry here is a temporary primitive placeholder used solely
 * to validate the Phase 1 deterministic 150-slot layout, bounding radii, and
 * clock-exclusion clearance inside Three.js / React Three Fiber.
 * These primitives are NOT the final approved visual artwork.
 */

import * as THREE from "three";
import { ORNAMENT_BOUNDING_RADII } from "@/lib/festival/tree-slots";
import { ORNAMENT_TYPES, type OrnamentType } from "@/lib/validation/tree-wish-schemas";

export interface MeasuredOrnamentBounds {
  ornamentType: OrnamentType;
  contractRadius: number;
  measuredBoundingSphereRadius: number;
  boxSize: { x: number; y: number; z: number };
  fitsContractRadius: boolean;
}

export const ORNAMENT_PLACEHOLDER_COLORS: Record<OrnamentType, string> = {
  CLASSIC_BAUBLE: "#b91c1c",
  HEART: "#be123c",
  GIFT: "#15803d",
  STAR: "#eab308",
  BOW: "#991b1b",
  SNOWFLAKE: "#e0f2fe",
  BELL: "#d97706",
  CANDY_CANE: "#ef4444",
  PINECONE: "#78350f",
  MUG: "#7c2d12",
  ROCKING_HORSE: "#b45309",
  CMS_LOGO: "#d6b477",
  CHOIR_WINDOW: "#60a5fa",
  MAGNIFICAT: "#54182f",
};

/**
 * Builds a temporary procedural BufferGeometry for one of the 14 ornament types,
 * strictly bounded within ORNAMENT_BOUNDING_RADII[type].
 */
export function createPlaceholderOrnamentGeometry(
  type: OrnamentType
): THREE.BufferGeometry {
  switch (type) {
    // Small class (contract radius = 0.05)
    case "BELL":
      return new THREE.ConeGeometry(0.038, 0.06, 12);
    case "SNOWFLAKE":
      return new THREE.OctahedronGeometry(0.048, 0);
    case "HEART":
      return new THREE.IcosahedronGeometry(0.048, 1);
    case "BOW":
      return new THREE.TorusGeometry(0.032, 0.014, 8, 16);
    case "STAR":
      return new THREE.DodecahedronGeometry(0.048, 0);

    // Medium class (contract radius = 0.07)
    case "CLASSIC_BAUBLE":
      return new THREE.SphereGeometry(0.068, 16, 12);
    case "GIFT":
      return new THREE.BoxGeometry(0.075, 0.075, 0.075);
    case "MUG":
      return new THREE.CylinderGeometry(0.044, 0.044, 0.088, 12);
    case "CANDY_CANE":
      return new THREE.CapsuleGeometry(0.022, 0.082, 4, 8);
    case "PINECONE":
      return new THREE.ConeGeometry(0.044, 0.095, 10);

    // Large class (contract radius = 0.09)
    case "ROCKING_HORSE":
      return new THREE.BoxGeometry(0.11, 0.09, 0.05);
    case "CMS_LOGO":
      return new THREE.CylinderGeometry(0.084, 0.084, 0.03, 20);
    case "CHOIR_WINDOW":
      return new THREE.BoxGeometry(0.09, 0.12, 0.04);
    case "MAGNIFICAT":
      return new THREE.IcosahedronGeometry(0.088, 0);
  }
}

/**
 * Measures the actual Three.js bounding sphere and Box3 extents of a procedural
 * ornament geometry and checks whether it fits within ORNAMENT_BOUNDING_RADII.
 */
export function measureOrnamentGeometryBounds(
  ornamentType: OrnamentType
): MeasuredOrnamentBounds {
  const geometry = createPlaceholderOrnamentGeometry(ornamentType);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const size = new THREE.Vector3();
  geometry.boundingBox?.getSize(size);
  const measuredBoundingSphereRadius = geometry.boundingSphere?.radius ?? 0;
  const contractRadius = ORNAMENT_BOUNDING_RADII[ornamentType];

  geometry.dispose();

  return {
    ornamentType,
    contractRadius,
    measuredBoundingSphereRadius,
    boxSize: {
      x: Number(size.x.toFixed(4)),
      y: Number(size.y.toFixed(4)),
      z: Number(size.z.toFixed(4)),
    },
    fitsContractRadius: measuredBoundingSphereRadius <= contractRadius + 1e-6,
  };
}

export function measureAllOrnamentGeometryBounds(): MeasuredOrnamentBounds[] {
  return ORNAMENT_TYPES.map((type) => measureOrnamentGeometryBounds(type));
}

/**
 * Safe client-only WebGL capability check.
 * Returns false during SSR or when WebGL context creation fails/is unavailable.
 */
export function detectWebGLSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}
