"use client";

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  getMagnificatWishPosition,
  getNearestMagnificatWishSlotIndex,
  MAGNIFICAT_TREE_FOLIAGE_TIERS,
} from '@/lib/festival/magnificat-wish-tree';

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
  slotIndex: number;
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

const CHRISTMAS_CURSOR = "url('/images/christmas-cursor.svg') 4 2, auto";
const CHRISTMAS_POINTER = "url('/images/christmas-cursor.svg') 4 2, pointer";
const CHRISTMAS_GRAB = "url('/images/christmas-cursor.svg') 4 2, grab";

// ==========================================
// 2. Three.js Procedural Geometry Builders
// ==========================================

function createPineSprigGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const shadePalette = [0x3f7650, 0x568a5b, 0x6f9b67, 0x2e6344].map(
    (color) => new THREE.Color(color)
  );

  const addTriangle = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    shade: number
  ) => {
    positions.push(...a, ...b, ...c);
    const color = shadePalette[shade % shadePalette.length]!;
    for (let vertex = 0; vertex < 3; vertex += 1) {
      colors.push(color.r, color.g, color.b);
    }
  };

  // A slender branch with layered, tapered needles. The geometry is instanced
  // around each tier so the tree stays detailed without hundreds of draw calls.
  addTriangle([0, 0, -0.012], [1, -1, -0.012], [1, -1, 0.012], 3);
  addTriangle([0, 0, -0.012], [1, -1, 0.012], [0, 0, 0.012], 3);

  for (let index = 1; index <= 15; index += 1) {
    const t = index / 16;
    const fullness = Math.sin(Math.PI * t) * (0.82 + 0.18 * (1 - t));
    const needle = 0.19 * (1 - t * 0.38);
    const center: [number, number, number] = [t, -t, 0];
    const shade = index % 4;

    for (const side of [-1, 1]) {
      const tip: [number, number, number] = [
        t - needle * 0.34,
        -t + side * 0.13 * fullness,
        side * 0.15 * fullness,
      ];
      const outer: [number, number, number] = [
        t + needle * 0.64,
        -t + side * 0.045 * fullness,
        side * 0.055 * fullness,
      ];
      const inner: [number, number, number] = [
        t - needle * 0.08,
        -t - side * 0.045 * fullness,
        -side * 0.035 * fullness,
      ];
      addTriangle(center, tip, outer, shade);
      addTriangle(center, outer, inner, (shade + 1) % 4);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function getCanopyRadiusAtY(y: number): number {
  return MAGNIFICAT_TREE_FOLIAGE_TIERS.reduce((outerRadius, tier) => {
    const baseY = tier.y - tier.height / 2;
    const topY = tier.y + tier.height / 2;
    if (y < baseY || y > topY) return outerRadius;
    return Math.max(outerRadius, tier.radius * (1 - (y - baseY) / tier.height));
  }, 0);
}

function buildSpiralFairyLights(): THREE.Group {
  const group = new THREE.Group();
  group.name = "glowing-spiral-fairy-lights";

  const startY = MAGNIFICAT_TREE_FOLIAGE_TIERS[0]!.y - MAGNIFICAT_TREE_FOLIAGE_TIERS[0]!.height / 2;
  const topTier = MAGNIFICAT_TREE_FOLIAGE_TIERS[MAGNIFICAT_TREE_FOLIAGE_TIERS.length - 1]!;
  const endY = topTier.y + topTier.height / 2;
  const turns = 6;
  const wirePoints: THREE.Vector3[] = [];
  const wireSteps = 600;

  for (let step = 0; step <= wireSteps; step += 1) {
    const t = step / wireSteps;
    const y = startY + t * (endY - startY);
    const angle = t * Math.PI * 2 * turns;
    const radius = getCanopyRadiusAtY(y) * 1.01;
    wirePoints.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }

  const wireCurve = new THREE.CatmullRomCurve3(wirePoints);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, wireSteps, 0.014, 5, false),
    new THREE.MeshStandardMaterial({
      color: 0xa5783e,
      metalness: 0.48,
      roughness: 0.43,
    })
  );
  group.add(wire);

  const bulbCount = 144;
  const bulbGeometry = new THREE.SphereGeometry(0.072, 12, 10);
  const bulbMaterial = new THREE.MeshBasicMaterial({
    color: 0xffe5a1,
    toneMapped: false,
  });
  const bulbs = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, bulbCount);
  bulbs.name = "warm-white-spiral-bulbs";

  const haloGeometry = new THREE.SphereGeometry(0.14, 10, 8);
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc45d,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const halos = new THREE.InstancedMesh(haloGeometry, haloMaterial, bulbCount);
  halos.name = "warm-spiral-light-halos";

  const transform = new THREE.Object3D();
  const bulbTints = [new THREE.Color(0xfff1c7), new THREE.Color(0xffd477), new THREE.Color(0xffe5a1)];
  const haloTints = [new THREE.Color(0xffd886), new THREE.Color(0xffae45), new THREE.Color(0xffc45d)];
  const pointLightIndices = new Set([12, 36, 60, 84, 108, 132]);

  for (let index = 0; index < bulbCount; index += 1) {
    const t = (index + 0.35) / bulbCount;
    const y = startY + t * (endY - startY);
    const angle = t * Math.PI * 2 * turns;
    const radius = getCanopyRadiusAtY(y) * 1.035;
    transform.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    transform.scale.setScalar(index % 6 === 0 ? 1.12 : 1);
    transform.updateMatrix();
    bulbs.setMatrixAt(index, transform.matrix);
    halos.setMatrixAt(index, transform.matrix);
    bulbs.setColorAt(index, bulbTints[index % bulbTints.length]!);
    halos.setColorAt(index, haloTints[index % haloTints.length]!);

    if (pointLightIndices.has(index)) {
      const glow = new THREE.PointLight(0xffc96b, 0.28, 1.35, 1.8);
      glow.position.copy(transform.position);
      group.add(glow);
    }
  }

  bulbs.instanceMatrix.needsUpdate = true;
  halos.instanceMatrix.needsUpdate = true;
  if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  if (halos.instanceColor) halos.instanceColor.needsUpdate = true;
  group.add(halos, bulbs);
  return group;
}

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

  // Dark evergreen cores give the layered needles a full, natural silhouette.
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x173c27,
    roughness: 0.92,
    flatShading: true,
  });
  MAGNIFICAT_TREE_FOLIAGE_TIERS.forEach((tier, idx) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.radius * 0.88, tier.height, 32),
      foliageMat
    );
    cone.position.y = tier.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    cone.name = `tree_tier_${idx}`;
    treeGroup.add(cone);
  });

  const sprigGeometry = createPineSprigGeometry();
  const sprigMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.01,
  });
  const branchesPerRing = 22;
  const branchStartRings = [0, 0.24, 0.48];
  const sprigCount = MAGNIFICAT_TREE_FOLIAGE_TIERS.length * branchesPerRing * branchStartRings.length;
  const sprigs = new THREE.InstancedMesh(sprigGeometry, sprigMaterial, sprigCount);
  sprigs.name = "tree_tier_layered_pine_boughs";
  sprigs.castShadow = true;
  sprigs.receiveShadow = true;
  const sprigTransform = new THREE.Object3D();
  const branchTint = new THREE.Color();
  let sprigIndex = 0;

  MAGNIFICAT_TREE_FOLIAGE_TIERS.forEach((tier, tierIndex) => {
    const topY = tier.y + tier.height / 2;
    branchStartRings.forEach((startFraction, ringIndex) => {
      for (let branchIndex = 0; branchIndex < branchesPerRing; branchIndex += 1) {
        const angle =
          (branchIndex / branchesPerRing) * Math.PI * 2 +
          tierIndex * 0.18 +
          ringIndex * 0.09;
        const startRadius = tier.radius * startFraction;
        const lengthFraction = 1 - startFraction;
        sprigTransform.position.set(
          Math.cos(angle) * startRadius,
          topY - tier.height * startFraction,
          Math.sin(angle) * startRadius
        );
        sprigTransform.rotation.set(0, -angle, 0);
        sprigTransform.scale.set(
          tier.radius * lengthFraction,
          tier.height * lengthFraction,
          tier.radius * 0.34
        );
        sprigTransform.updateMatrix();
        sprigs.setMatrixAt(sprigIndex, sprigTransform.matrix);
        branchTint.setHSL(
          0.31 + ((branchIndex + tierIndex) % 3) * 0.012,
          0.25,
          0.9 + ((branchIndex * 7 + ringIndex) % 5) * 0.018
        );
        sprigs.setColorAt(sprigIndex, branchTint);
        sprigIndex += 1;
      }
    });
  });
  sprigs.instanceMatrix.needsUpdate = true;
  if (sprigs.instanceColor) sprigs.instanceColor.needsUpdate = true;
  treeGroup.add(sprigs);

  treeGroup.add(buildSpiralFairyLights());

  return treeGroup;
}

function buildRedBowTopper(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 7.7, 0);
  const ribbon = new THREE.MeshStandardMaterial({
    color: 0xc82e35,
    emissive: 0x3d080d,
    emissiveIntensity: 0.25,
    roughness: 0.38,
    metalness: 0.08,
  });
  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0x9f1722, roughness: 0.35 })
  );
  knot.scale.set(1, 0.82, 0.72);
  group.add(knot);

  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 18), ribbon);
    loop.position.set(side * 0.22, 0.08, 0);
    loop.rotation.z = -side * 0.36;
    loop.scale.set(1.1, 0.62, 0.36);
    group.add(loop);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0.08);
    tailShape.lineTo(side * 0.17, -0.47);
    tailShape.lineTo(side * 0.31, -0.36);
    tailShape.lineTo(side * 0.18, -0.04);
    tailShape.closePath();
    const tailGeometry = new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    tailGeometry.translate(0, 0, -0.02);
    const tail = new THREE.Mesh(tailGeometry, ribbon);
    tail.position.x = side * 0.06;
    group.add(tail);
  }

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
  const gold = new THREE.MeshStandardMaterial({
    color: 0xd7ad55,
    metalness: 0.78,
    roughness: 0.27,
  });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), gold);
  cord.position.y = 0.25;
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 18), gold);
  loop.position.y = 0.32;
  group.add(cord, loop);

  if (type === 'red_bauble' || type === 'gold_bauble') {
    const color = type === 'red_bauble' ? 0xd32f2f : 0xffb300;
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.62,
      roughness: 0.2,
      emissive: color,
      emissiveIntensity: 0.08,
    });
    const bauble = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 24), mat);
    bauble.castShadow = true;
    group.add(bauble);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.072, 0.065, 12), gold);
    cap.position.y = 0.18;
    group.add(cap);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 28), gold);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.04;
    group.add(band);
    for (let dot = 0; dot < 8; dot += 1) {
      const angle = (dot / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), gold);
      stud.position.set(Math.cos(angle) * 0.185, 0, Math.sin(angle) * 0.185);
      group.add(stud);
    }
  } else if (type === 'gift_box') {
    const gift = new THREE.MeshStandardMaterial({ color: 0x9e222b, roughness: 0.42 });
    const ribbon = new THREE.MeshStandardMaterial({ color: 0xf1d28b, metalness: 0.28, roughness: 0.36 });
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.31, 0.29),
      gift
    );
    const ribbon1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.33, 0.32, 0.07),
      ribbon
    );
    const ribbon2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.32, 0.3),
      ribbon
    );
    const bowLeft = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 14, Math.PI * 1.65), ribbon);
    bowLeft.position.set(-0.07, 0.19, 0);
    bowLeft.rotation.z = 0.45;
    const bowRight = bowLeft.clone();
    bowRight.position.x = 0.07;
    bowRight.rotation.z = Math.PI - 0.45;
    group.add(box, ribbon1, ribbon2, bowLeft, bowRight);
  } else if (type === 'bell') {
    const bell = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.035, 0.16),
          new THREE.Vector2(0.065, 0.09),
          new THREE.Vector2(0.12, 0.03),
          new THREE.Vector2(0.17, -0.08),
          new THREE.Vector2(0.2, -0.15),
          new THREE.Vector2(0.17, -0.18),
          new THREE.Vector2(0.08, -0.17),
          new THREE.Vector2(0, -0.15),
        ],
        24
      ),
      new THREE.MeshStandardMaterial({ color: 0xd6a72e, metalness: 0.8, roughness: 0.24 })
    );
    bell.castShadow = true;
    const clapper = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x7a481b, metalness: 0.42, roughness: 0.42 })
    );
    clapper.position.y = -0.2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 8, 24), gold);
    rim.position.y = -0.15;
    group.add(bell, clapper, rim);
  } else if (type === 'candy_cane') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0, 0.09, 0),
      new THREE.Vector3(0.015, 0.2, 0),
      new THREE.Vector3(0.12, 0.22, 0),
      new THREE.Vector3(0.19, 0.15, 0),
    ]);
    const cane = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, 0.065, 10, false),
      new THREE.MeshStandardMaterial({ color: 0xf8efe0, roughness: 0.3 })
    );
    const stripeMaterial = new THREE.MeshStandardMaterial({ color: 0xb51f2b, roughness: 0.32 });
    group.add(cane);
    for (let stripeIndex = 0; stripeIndex < 5; stripeIndex += 1) {
      const t = 0.08 + stripeIndex * 0.14;
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 6, 16), stripeMaterial);
      stripe.position.copy(curve.getPoint(t));
      stripe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangent(t).normalize());
      group.add(stripe);
    }
  } else {
    // A six-point heirloom snowflake with small split tips and a gold center.
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd9eef0,
      metalness: 0.48,
      roughness: 0.3,
    });
    for (let armIndex = 0; armIndex < 6; armIndex += 1) {
      const angle = (armIndex * Math.PI) / 3;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.4, 8), mat);
      arm.position.set(Math.cos(angle) * 0.12, Math.sin(angle) * 0.12, 0);
      arm.rotation.z = -angle;
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.13, 6), mat);
      branch.position.set(Math.cos(angle) * 0.15, Math.sin(angle) * 0.15, 0);
      branch.rotation.z = -angle - 0.58;
      const branch2 = branch.clone();
      branch2.rotation.z = -angle + 0.58;
      group.add(arm, branch, branch2);
    }
    const crystal = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), gold);
    group.add(crystal);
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
  const [pendingSlotIndex, setPendingSlotIndex] = useState<number | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState<boolean>(false);
  const [activeWish, setActiveWish] = useState<WishOrnament | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Composer Form State
  const [authorName, setAuthorName] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const ornamentsRef = useRef(ornaments);
  useEffect(() => {
    ornamentsRef.current = ornaments;
  }, [ornaments]);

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
    camera.position.set(0, 5.1, isNarrowViewport ? 15.2 : 13.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.cursor = CHRISTMAS_GRAB;

    const controls = new OrbitControls(camera, renderer.domElement);
    // Keep horizontal gestures for tree rotation while allowing vertical page scroll on touchscreens.
    renderer.domElement.style.touchAction = 'pan-y';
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

    const topperGroup = buildRedBowTopper();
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
          const clickedPosition = hit.point.clone().addScaledVector(normal, 0.16);
          const usedSlots = new Set(ornamentsRef.current.map((wish) => wish.slotIndex));
          const slotIndex = getNearestMagnificatWishSlotIndex(clickedPosition, usedSlots);
          if (slotIndex !== null) {
            const slotPosition = getMagnificatWishPosition(slotIndex);
            previewMeshRef.current.position.set(slotPosition.x, slotPosition.y, slotPosition.z);
            previewMeshRef.current.visible = true;
            renderer.domElement.style.cursor = 'crosshair';
          } else {
            previewMeshRef.current.visible = false;
            renderer.domElement.style.cursor = 'default';
          }
        } else if (previewMeshRef.current) {
          previewMeshRef.current.visible = false;
          renderer.domElement.style.cursor = CHRISTMAS_CURSOR;
        }
      } else {
        if (previewMeshRef.current) {
          previewMeshRef.current.visible = false;
          renderer.domElement.style.cursor = CHRISTMAS_CURSOR;
        }
        const objects = Array.from(ornamentMeshMapRef.current.values());
        const hits = raycaster.intersectObjects(objects, true);
        renderer.domElement.style.cursor = hits.length > 0 ? CHRISTMAS_POINTER : CHRISTMAS_GRAB;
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
          const clickedPosition = hit.point.clone().addScaledVector(normal, 0.16);
          const usedSlots = new Set(ornamentsRef.current.map((wish) => wish.slotIndex));
          const slotIndex = getNearestMagnificatWishSlotIndex(clickedPosition, usedSlots);
          if (slotIndex === null) return;
          const slotPosition = getMagnificatWishPosition(slotIndex);

          setPendingPosition(slotPosition);
          setPendingSlotIndex(slotIndex);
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
      const responsiveDistance = narrow ? 15.2 : 13.2;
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
    if (!pendingPosition || pendingSlotIndex === null || !message.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const payload: Omit<WishOrnament, 'id' | 'createdAt'> = {
        authorName: isAnonymous ? 'Anonymous' : authorName.trim() || 'Guest',
        isAnonymous,
        message: message.trim(),
        ornamentType: selectedOrnamentType,
        position: pendingPosition,
        slotIndex: pendingSlotIndex,
      };

      const savedWish = await onSaveWish(payload);

      setOrnaments((prev) => [...prev, savedWish]);
      setIsComposerOpen(false);
      setPendingPosition(null);
      setPendingSlotIndex(null);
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
        height: 'min(110svh, 980px)',
        minHeight: '680px',
        overflow: 'hidden',
        background: 'transparent',
        fontFamily: "var(--font-cormorant-garamond), Georgia, serif",
        userSelect: 'none',
      }}
    >
      {/* Component-local styling for the supplied tree artwork */}
      <style>{`
        .m-calligraphy { font-family: 'Bickham Script Pro', var(--font-pinyon-script), cursive; }
        .m-serif-poster { font-family: var(--font-bodoni-moda), 'Bodoni 72', Georgia, serif; }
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
      <div ref={mountRef} data-tree-canvas-mount="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1 }} />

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
            Choose an ornament, then tap or click a free spot on the tree.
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
