/**
 * homepage-tree-3d-art.ts
 *
 * Stage 5B-2 Milestone 7B — Stylized Christmas Tree Art Builders
 *
 * Local procedural Three.js geometries for:
 * - Organic layered evergreen boughs (instanced)
 * - Extruded 5-point Bethlehem apex star
 * - Stylized ornaments for all 14 OrnamentType values (bounded to ORNAMENT_BOUNDING_RADII)
 *
 * Zero external assets, zero CDN URLs, zero modifications to TREE_SLOTS.
 */

import * as THREE from "three";
import {
  FOLIAGE_BASE_Y,
  FOLIAGE_TOP_Y,
  ORNAMENT_BOUNDING_RADII,
  TREE_BASE_RADIUS,
} from "@/lib/festival/tree-slots";
import type { OrnamentType } from "@/lib/validation/tree-wish-schemas";

export interface BoughInstanceSpec {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  colorHex: string;
}

const BOUGH_PALETTE = [
  "#155e34",
  "#1b733e",
  "#22884a",
  "#2a9653",
] as const;

/**
 * Generates 132 deterministic overlapping evergreen bough placements along
 * 12 golden-angle spiral whorls matching the TREE_SLOTS cone envelope.
 */
export function buildDeterministicBoughSpecs(): BoughInstanceSpec[] {
  const specs: BoughInstanceSpec[] = [];
  const total = 132;
  const foliageHeight = FOLIAGE_TOP_Y - FOLIAGE_BASE_Y;
  const goldenAngle = 2.399963229728653;

  for (let i = 0; i < total; i += 1) {
    // t in [0.02, 0.96] from bottom to top
    const t = 0.02 + (i / (total - 1)) * 0.94;
    const y = FOLIAGE_BASE_Y + t * foliageHeight;
    const envelopeRadius = TREE_BASE_RADIUS * (1 - t * 0.92);
    const angle = i * goldenAngle;

    // Slight deterministic radial tuck so boughs sit inside the cone envelope
    // without protruding past Slot #1/#2 ornament positions
    const radialFactor = 0.48 + ((i * 7) % 5) * 0.03;
    const r = envelopeRadius * radialFactor;

    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    // Scale boughs larger near base, smaller near crown
    const sizeScale = 1.08 - t * 0.64;
    const widthScale = sizeScale * (0.94 + ((i * 3) % 4) * 0.05);

    // Point outward along angle with a gentle downward evergreen droop
    const yaw = -angle + Math.PI / 2;
    const droopPitch = 0.34 + (1 - t) * 0.14;

    specs.push({
      position: [x, y, z],
      rotation: [droopPitch, yaw, 0],
      scale: [widthScale, sizeScale * 0.72, sizeScale * 0.92],
      colorHex: BOUGH_PALETTE[i % BOUGH_PALETTE.length]!,
    });
  }

  return specs;
}

/**
 * Builds a single faceted, drooping pine-bough cluster geometry used by
 * the instanced foliage mesh (centered near origin, extending along +Z).
 */
export function createFoliageBoughGeometry(): THREE.BufferGeometry {
  const geom = new THREE.ConeGeometry(0.36, 0.78, 7, 2);
  // Rotate cone tip to point outward along +Z and flatten slightly vertically
  geom.rotateX(Math.PI / 2);
  geom.scale(1.15, 0.62, 1.0);
  geom.translate(0, 0, 0.22);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a continuous spiral purple-velvet ribbon geometry winding gracefully
 * around the evergreen boughs while staying clear of outer ornament slots.
 */
export function createPurpleRibbonGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const turns = 4.25;
  const steps = 64;
  const startY = FOLIAGE_BASE_Y + 0.14;
  const endY = FOLIAGE_TOP_Y - 0.28;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = startY + t * (endY - startY);
    const envelopeRadius = TREE_BASE_RADIUS * (1 - t * 0.9);
    const r = envelopeRadius * 0.89;
    const angle = t * turns * Math.PI * 2 + 0.35;
    points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(points);
  const geom = new THREE.TubeGeometry(curve, 72, 0.026, 6, false);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a classic 5-point extruded Bethlehem star geometry centered at origin.
 */
export function createFivePointStarGeometry(
  outerRadius = 0.18,
  innerRadius = 0.076,
  depth = 0.042
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = 5;

  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

function fitWithinContractRadius(
  geom: THREE.BufferGeometry,
  ornamentType: OrnamentType
): THREE.BufferGeometry {
  geom.center();
  geom.computeBoundingSphere();
  const radius = geom.boundingSphere?.radius ?? 0.05;
  const maxRadius = ORNAMENT_BOUNDING_RADII[ornamentType] * 0.96;
  if (radius > maxRadius && radius > 0) {
    geom.scale(maxRadius / radius, maxRadius / radius, maxRadius / radius);
    geom.computeBoundingSphere();
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a stylized Christmas ornament BufferGeometry for one of the 14
 * OrnamentType values, strictly scaled to stay within ORNAMENT_BOUNDING_RADII.
 */
export function createStyledOrnamentGeometry(
  type: OrnamentType
): THREE.BufferGeometry {
  let geom: THREE.BufferGeometry;

  switch (type) {
    case "CLASSIC_BAUBLE":
      geom = new THREE.SphereGeometry(0.064, 20, 16);
      break;

    case "HEART": {
      const s = new THREE.Shape();
      s.moveTo(0, -0.032);
      s.bezierCurveTo(0.038, -0.005, 0.044, 0.032, 0.02, 0.038);
      s.bezierCurveTo(0.006, 0.042, 0, 0.028, 0, 0.022);
      s.bezierCurveTo(0, 0.028, -0.006, 0.042, -0.02, 0.038);
      s.bezierCurveTo(-0.044, 0.032, -0.038, -0.005, 0, -0.032);
      geom = new THREE.ExtrudeGeometry(s, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      break;
    }

    case "STAR":
      geom = createFivePointStarGeometry(0.044, 0.019, 0.012);
      break;

    case "BELL": {
      const pts = [
        new THREE.Vector2(0.001, 0.036),
        new THREE.Vector2(0.018, 0.03),
        new THREE.Vector2(0.024, 0.008),
        new THREE.Vector2(0.036, -0.026),
        new THREE.Vector2(0.038, -0.032),
        new THREE.Vector2(0.001, -0.032),
      ];
      geom = new THREE.LatheGeometry(pts, 18);
      break;
    }

    case "BOW":
      geom = new THREE.TorusKnotGeometry(0.025, 0.008, 36, 8, 2, 3);
      break;

    case "SNOWFLAKE": {
      const s = new THREE.Shape();
      const spikes = 6;
      for (let i = 0; i < spikes * 2; i += 1) {
        const r = i % 2 === 0 ? 0.042 : 0.016;
        const a = (i * Math.PI) / spikes;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.closePath();
      geom = new THREE.ExtrudeGeometry(s, {
        depth: 0.008,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 1,
      });
      break;
    }

    case "GIFT":
      geom = new THREE.BoxGeometry(0.072, 0.072, 0.072);
      break;

    case "CANDY_CANE": {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.045, 0),
        new THREE.Vector3(0, 0.018, 0),
        new THREE.Vector3(0.012, 0.038, 0),
        new THREE.Vector3(0.028, 0.026, 0),
      ]);
      geom = new THREE.TubeGeometry(curve, 16, 0.012, 8, false);
      break;
    }

    case "PINECONE":
      geom = new THREE.ConeGeometry(0.038, 0.095, 8, 3);
      geom.rotateX(Math.PI);
      break;

    case "MUG": {
      const pts = [
        new THREE.Vector2(0.001, -0.04),
        new THREE.Vector2(0.036, -0.04),
        new THREE.Vector2(0.04, 0.038),
        new THREE.Vector2(0.034, 0.042),
        new THREE.Vector2(0.001, 0.042),
      ];
      geom = new THREE.LatheGeometry(pts, 18);
      break;
    }

    case "ROCKING_HORSE":
      geom = new THREE.BoxGeometry(0.096, 0.078, 0.038);
      break;

    case "CMS_LOGO":
      geom = new THREE.CylinderGeometry(0.076, 0.076, 0.024, 24);
      geom.rotateX(Math.PI / 2);
      break;

    case "CHOIR_WINDOW": {
      const s = new THREE.Shape();
      s.moveTo(-0.034, -0.052);
      s.lineTo(0.034, -0.052);
      s.lineTo(0.034, 0.012);
      s.absarc(0, 0.012, 0.034, 0, Math.PI, false);
      s.closePath();
      geom = new THREE.ExtrudeGeometry(s, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      break;
    }

    case "MAGNIFICAT":
      geom = new THREE.OctahedronGeometry(0.082, 1);
      break;
  }

  return fitWithinContractRadius(geom, type);
}

export interface FairyLightSpec {
  position: [number, number, number];
  phase: number;
  colorHex: string;
}

const FAIRY_LIGHT_PALETTE = ["#fffbeb", "#fef08a", "#fde047"] as const;

/**
 * Generates 48 deterministic warm-white/golden fairy lights spiraled around
 * the evergreen silhouette without competing with wish ornaments.
 */
export function buildFairyLightSpecs(): FairyLightSpec[] {
  const specs: FairyLightSpec[] = [];
  const count = 48;
  const foliageHeight = FOLIAGE_TOP_Y - FOLIAGE_BASE_Y;

  for (let i = 0; i < count; i += 1) {
    const t = 0.08 + (i / (count - 1)) * 0.86;
    const y = FOLIAGE_BASE_Y + t * foliageHeight;
    const r = TREE_BASE_RADIUS * (1 - t * 0.91) * 0.96;
    const angle = i * 1.18 + 0.4;

    specs.push({
      position: [Math.cos(angle) * r, y, Math.sin(angle) * r],
      phase: (i * 0.73) % (Math.PI * 2),
      colorHex: FAIRY_LIGHT_PALETTE[i % FAIRY_LIGHT_PALETTE.length]!,
    });
  }

  return specs;
}

export interface SnowFlakeSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  swayPhase: number;
  scale: number;
}

/**
 * Generates 40 deterministic snow particle seeds for restrained ambient snowfall.
 */
export function buildAmbientSnowSeeds(): SnowFlakeSeed[] {
  const seeds: SnowFlakeSeed[] = [];
  const count = 40;
  for (let i = 0; i < count; i += 1) {
    const u = ((i * 37) % 100) / 100;
    const v = ((i * 53) % 100) / 100;
    const w = ((i * 71) % 100) / 100;
    seeds.push({
      x: (u - 0.5) * 6.2,
      y: 0.2 + v * 4.2,
      z: -1.6 + w * 3.4,
      speed: 0.22 + ((i * 19) % 10) * 0.018,
      swayPhase: (i * 0.91) % (Math.PI * 2),
      scale: 0.75 + ((i * 13) % 5) * 0.12,
    });
  }
  return seeds;
}
