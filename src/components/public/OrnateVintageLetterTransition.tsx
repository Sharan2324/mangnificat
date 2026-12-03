"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import styles from './ChristmasEventLetter.module.css';

/**
 * ============================================================================
 * TYPESCRIPT INTERFACES & TYPES
 * ============================================================================
 */
type TransitionStage =
  | 'closed'
  | 'cracking'
  | 'flap-open'
  | 'extracting'
  | 'unfolding'
  | 'opened'
  | 'closing-fold'
  | 'closing-tuck'
  | 'closing-flap';

interface LetterContentState {
  kicker: string;
  heading: string;
  greeting: string;
  paragraphOne: string;
  paragraphTwo: string;
  closing: string;
  signature: string;
}

interface TextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface WaxSealTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

/**
 * ============================================================================
 * CUSTOM HOOK: WEB AUDIO API SYNTHESIZER (Wax Crack, Paper Rustle, Chime)
 * ============================================================================
 */
function useVintageAudio() {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (!audioCtxRef.current && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playWaxCrack = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const duration = 0.16;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.18));
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.Q.setValueAtTime(2.0, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
    } catch {
      // Ignore audio errors gracefully
    }
  }, [soundEnabled, ensureAudioContext]);

  const playPaperRustle = useCallback(
    (duration = 0.78) => {
      if (!soundEnabled) return;
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const bufferSize = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(840, now);
        filter.frequency.linearRampToValueAtTime(1750, now + duration * 0.45);
        filter.frequency.linearRampToValueAtTime(650, now + duration);
        filter.Q.setValueAtTime(1.3, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + duration * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start(now);
      } catch {
        // Ignore audio errors gracefully
      }
    },
    [soundEnabled, ensureAudioContext]
  );

  const playWarmChime = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77];

      notes.forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + index * 0.085);

        gain.gain.setValueAtTime(0.001, now + index * 0.085);
        gain.gain.linearRampToValueAtTime(0.042, now + index * 0.085 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + index * 0.085 + 1.25);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + index * 0.085);
        osc.stop(now + index * 0.085 + 1.3);
      });
    } catch {
      // Ignore audio errors gracefully
    }
  }, [soundEnabled, ensureAudioContext]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev);
  }, []);

  return {
    soundEnabled,
    toggleSound,
    playWaxCrack,
    playPaperRustle,
    playWarmChime,
  };
}

/**
 * ============================================================================
 * PROCEDURAL HIGH-RES 3D TEXTURE GENERATORS (Diffuse, Bump & Roughness Maps)
 * ============================================================================
 */
function createEnvelopeTextures(): TextureSet {
  const width = 1024;
  const height = 720;

  // 1. Diffuse Canvas
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = width;
  diffCanvas.height = height;
  const ctx = diffCanvas.getContext('2d')!;

  // 2. Bump Canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  // 3. Roughness Canvas
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base parchment fill
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#b5a17e');
  baseGrad.addColorStop(0.5, '#9d8866');
  baseGrad.addColorStop(1, '#857050');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, width, height);

  rCtx.fillStyle = '#dcdcdc'; // High roughness for matte paper
  rCtx.fillRect(0, 0, width, height);

  // Organic paper fiber grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const len = Math.random() * 14 + 3;
    const angle = Math.random() * Math.PI * 2;
    ctx.strokeStyle =
      Math.random() > 0.5 ? 'rgba(255, 240, 205, 0.06)' : 'rgba(58, 42, 22, 0.06)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();

    bCtx.strokeStyle =
      Math.random() > 0.5 ? 'rgba(155, 155, 155, 0.14)' : 'rgba(95, 95, 95, 0.14)';
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    bCtx.stroke();
  }

  // Vintage gold leaf distressed smudges
  const goldPatches = [
    { x: width * 0.54, y: height * 0.25, rx: 140, ry: 42, rot: -0.35 },
    { x: width * 0.36, y: height * 0.32, rx: 95, ry: 28, rot: 0.22 },
    { x: width * 0.72, y: height * 0.19, rx: 110, ry: 32, rot: -0.18 },
    { x: width * 0.22, y: height * 0.72, rx: 85, ry: 35, rot: 0.4 },
    { x: width * 0.82, y: height * 0.68, rx: 90, ry: 30, rot: -0.3 },
  ];

  goldPatches.forEach((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    const g = ctx.createRadialGradient(0, 0, 5, 0, 0, p.rx);
    g.addColorStop(0, 'rgba(222, 174, 78, 0.42)');
    g.addColorStop(0.55, 'rgba(186, 138, 52, 0.22)');
    g.addColorStop(1, 'rgba(186, 138, 52, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lower roughness on gold smudges so candlelight glints off them
    rCtx.save();
    rCtx.translate(p.x, p.y);
    rCtx.rotate(p.rot);
    const rg = rCtx.createRadialGradient(0, 0, 5, 0, 0, p.rx);
    rg.addColorStop(0, 'rgba(75, 75, 75, 0.7)');
    rg.addColorStop(1, 'rgba(220, 220, 220, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  });

  // Helper to draw raised metallic baroque filigree onto diffuse, bump, and roughness
  const drawFiligreeOnAll = (
    drawFn: (c: CanvasRenderingContext2D, mode: 'diff' | 'bump' | 'rough') => void
  ) => {
    drawFn(ctx, 'diff');
    drawFn(bCtx, 'bump');
    drawFn(rCtx, 'rough');
  };

  drawFiligreeOnAll((c, mode) => {
    c.save();
    if (mode === 'diff') {
      const goldStroke = c.createLinearGradient(0, 0, width, height);
      goldStroke.addColorStop(0, '#fae598');
      goldStroke.addColorStop(0.35, '#cf9938');
      goldStroke.addColorStop(0.7, '#875a14');
      goldStroke.addColorStop(1, '#efd078');
      c.strokeStyle = goldStroke;
      c.fillStyle = goldStroke;
      c.shadowColor = 'rgba(26, 14, 4, 0.65)';
      c.shadowBlur = 7;
      c.shadowOffsetY = 4;
    } else if (mode === 'bump') {
      c.strokeStyle = '#ffffff';
      c.fillStyle = '#ffffff';
      c.shadowColor = '#b0b0b0';
      c.shadowBlur = 4;
    } else {
      c.strokeStyle = '#363636'; // Glossy metallic gold
      c.fillStyle = '#363636';
    }

    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Side Flourishes (Left & Right)
    [-1, 1].forEach((dir) => {
      c.save();
      c.translate(dir === -1 ? 44 : width - 44, 175);
      c.scale(dir === -1 ? 1.35 : -1.35, 1.35);

      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(22, 10);
      c.bezierCurveTo(8, 12, 4, 30, 18, 36);
      c.bezierCurveTo(28, 40, 32, 28, 24, 24);
      c.stroke();

      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(24, 12);
      c.bezierCurveTo(42, 18, 52, 44, 46, 72);
      c.bezierCurveTo(42, 92, 56, 122, 44, 150);
      c.bezierCurveTo(36, 168, 52, 175, 58, 164);
      c.stroke();

      // Acanthus leaves
      c.beginPath();
      c.moveTo(45, 68);
      c.bezierCurveTo(22, 58, 10, 68, 22, 80);
      c.bezierCurveTo(34, 90, 44, 80, 45, 68);
      c.fill();

      c.beginPath();
      c.moveTo(46, 72);
      c.bezierCurveTo(68, 62, 78, 76, 62, 86);
      c.bezierCurveTo(52, 92, 46, 82, 46, 72);
      c.fill();

      c.beginPath();
      c.arc(45, 74, 7, 0, Math.PI * 2);
      c.fill();
      c.restore();
    });

    // Bottom Center Baroque Cherub/Medallion & Acanthus Wings
    c.save();
    c.translate(width / 2, height * 0.79);
    c.scale(1.45, 1.45);

    // Central Medallion Crest
    c.beginPath();
    c.moveTo(0, -42);
    c.bezierCurveTo(18, -42, 26, -24, 20, -6);
    c.bezierCurveTo(15, 10, 6, 20, 0, 26);
    c.bezierCurveTo(-6, 20, -15, 10, -20, -6);
    c.bezierCurveTo(-26, -24, -18, -42, 0, -42);
    c.fill();

    // Symmetrical Acanthus Scroll Wings
    [-1, 1].forEach((side) => {
      c.save();
      c.scale(side, 1);

      c.lineWidth = 5.5;
      c.beginPath();
      c.moveTo(-20, -12);
      c.bezierCurveTo(-58, -32, -92, -52, -118, -34);
      c.bezierCurveTo(-136, -22, -124, 4, -102, -4);
      c.stroke();

      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-22, -2);
      c.bezierCurveTo(-66, -12, -106, 8, -144, -6);
      c.bezierCurveTo(-178, -18, -202, -42, -222, -22);
      c.bezierCurveTo(-240, -4, -214, 24, -188, 12);
      c.stroke();

      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(-18, 8);
      c.bezierCurveTo(-56, 16, -94, 34, -138, 22);
      c.bezierCurveTo(-174, 12, -210, 26, -242, 42);
      c.bezierCurveTo(-264, 52, -278, 36, -264, 24);
      c.stroke();

      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-10, 18);
      c.bezierCurveTo(-42, 44, -84, 56, -122, 38);
      c.bezierCurveTo(-146, 28, -162, 56, -192, 50);
      c.stroke();

      // Wing leaf fills
      c.beginPath();
      c.moveTo(-24, -6);
      c.bezierCurveTo(-52, -16, -78, -14, -92, -4);
      c.bezierCurveTo(-72, 4, -46, 6, -22, 4);
      c.fill();

      c.restore();
    });

    c.restore();
    c.restore();
  });

  // Subtle inner frame border
  ctx.strokeStyle = 'rgba(218, 175, 88, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 8;

  return { map, bumpMap, roughnessMap };
}

function createWaxSealTextures(): WaxSealTextureSet {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;

  // 1. Base Glossy Crimson Wax (Diffuse), Neutral Height (Bump), Smooth Wax (Roughness), Non-metal (Metalness)
  const waxGrad = dCtx.createRadialGradient(cx * 0.85, cy * 0.82, size * 0.05, cx, cy, size * 0.5);
  waxGrad.addColorStop(0, '#9e131e');
  waxGrad.addColorStop(0.55, '#7e0c15');
  waxGrad.addColorStop(0.88, '#5c060c');
  waxGrad.addColorStop(1, '#440307');
  dCtx.fillStyle = waxGrad;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#3c3c3c'; // Glossy wax surface
  rCtx.fillRect(0, 0, size, size);

  mCtx.fillStyle = '#080808'; // Non-metallic wax base
  mCtx.fillRect(0, 0, size, size);

  // 2. Sculpted Outer Wax Rim & Recessed Stamp Well
  const lipGrad = bCtx.createRadialGradient(cx, cy, size * 0.34, cx, cy, size * 0.49);
  lipGrad.addColorStop(0, '#727272');
  lipGrad.addColorStop(0.52, '#ffffff');
  lipGrad.addColorStop(1, '#4a4a4a');
  bCtx.fillStyle = lipGrad;
  bCtx.beginPath();
  bCtx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  bCtx.fill();

  // Slightly darker recessed crimson stamp bed
  dCtx.fillStyle = 'rgba(48, 3, 7, 0.42)';
  dCtx.beginPath();
  dCtx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  dCtx.fill();

  bCtx.fillStyle = '#505050';
  bCtx.beginPath();
  bCtx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  bCtx.fill();

  // 3. Draw Golden Embossed Double Border Ring + CMS Musical Logo across Diffuse, Bump, Roughness & Metalness
  const renderGoldMotif = (
    ctx: CanvasRenderingContext2D,
    mode: 'diff' | 'bump' | 'rough' | 'metal'
  ) => {
    ctx.save();

    if (mode === 'diff') {
      const goldGrad = ctx.createLinearGradient(cx - 260, cy - 260, cx + 260, cy + 260);
      goldGrad.addColorStop(0, '#fff0ad');
      goldGrad.addColorStop(0.28, '#f0c456');
      goldGrad.addColorStop(0.55, '#c78c1e');
      goldGrad.addColorStop(0.8, '#f6d678');
      goldGrad.addColorStop(1, '#9e6b12');
      ctx.strokeStyle = goldGrad;
      ctx.fillStyle = goldGrad;
      ctx.shadowColor = 'rgba(28, 2, 4, 0.85)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 5;
    } else if (mode === 'bump') {
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#9e9e9e';
      ctx.shadowBlur = 5;
    } else if (mode === 'rough') {
      ctx.strokeStyle = '#2e2e2e'; // Lustrous brushed gold specular finish
      ctx.fillStyle = '#2e2e2e';
    } else {
      ctx.strokeStyle = '#f5f5f5'; // High metallic reflectivity for gold foil/stamp
      ctx.fillStyle = '#f5f5f5';
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer & Inner Golden Stamp Rings
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.345, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.322, 0, Math.PI * 2);
    ctx.stroke();

    // Scale, center, and rotate the CMS Musical Logo 90 degrees anti-clockwise (-Math.PI / 2)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 2);
    const logoScale = 1.08;
    ctx.scale(logoScale, logoScale);
    ctx.translate(-250, -250);

    // -----------------------------------------------------------------------
    // PART 1 (LEFT): Bold Sweeping Serif 'C' + Curl Terminal + Vertical Bow Line
    // -----------------------------------------------------------------------
    // Tall vertical string/bow line intersecting the 'C'
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(173, 24);
    ctx.lineTo(173, 476);
    ctx.stroke();

    // Crescent body of the 'C' (thick tapered spine on left, fine upper/lower arms)
    ctx.beginPath();
    ctx.moveTo(173, 389);
    ctx.bezierCurveTo(84, 389, 25, 326, 25, 236);
    ctx.bezierCurveTo(25, 144, 88, 84, 176, 84);
    ctx.bezierCurveTo(214, 84, 235, 106, 235, 129);
    ctx.bezierCurveTo(235, 147, 221, 159, 204, 159);
    ctx.bezierCurveTo(188, 159, 179, 147, 182, 134);
    ctx.bezierCurveTo(184, 126, 192, 122, 198, 124);
    ctx.bezierCurveTo(202, 112, 191, 95, 172, 95);
    ctx.bezierCurveTo(106, 95, 62, 152, 62, 236);
    ctx.bezierCurveTo(62, 320, 108, 382, 173, 383);
    ctx.closePath();
    ctx.fill();

    // Ball terminal accent inside upper 'C' curl
    ctx.beginPath();
    ctx.arc(206, 133, 22, 0, Math.PI * 2);
    ctx.fill();

    // -----------------------------------------------------------------------
    // PART 2 (CENTER): Symmetrical Acoustic Soundwave 'M' Bars & Top Arcs
    // -----------------------------------------------------------------------
    // Left and right inward-curving top arches
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(192, 243);
    ctx.quadraticCurveTo(218, 276, 247, 290);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(334, 243);
    ctx.quadraticCurveTo(308, 276, 279, 290);
    ctx.stroke();

    // Vertical equalizer bars tapering toward the center dot
    const leftBarHeights = [132, 118, 102, 86, 70, 52, 32];
    const barBottomY = 388;
    ctx.lineWidth = 4.2;

    leftBarHeights.forEach((h, idx) => {
      const bx = 192 + idx * 10;
      ctx.beginPath();
      ctx.moveTo(bx, barBottomY - h);
      ctx.lineTo(bx, barBottomY);
      ctx.stroke();
    });

    // Center focal dot
    ctx.beginPath();
    ctx.arc(263, 304, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Right mirrored bars
    const rightBarHeights = [...leftBarHeights].reverse();
    rightBarHeights.forEach((h, idx) => {
      const bx = 274 + idx * 10;
      ctx.beginPath();
      ctx.moveTo(bx, barBottomY - h);
      ctx.lineTo(bx, barBottomY);
      ctx.stroke();
    });

    // -----------------------------------------------------------------------
    // PART 3 (RIGHT): Violin/Cello Scroll, Pegs, 4 Strings, Calligraphic 'S' & f-hole
    // -----------------------------------------------------------------------
    // Scroll finial & pegbox
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(396, 48);
    ctx.bezierCurveTo(386, 52, 383, 62, 390, 66);
    ctx.lineTo(388, 96);
    ctx.lineTo(404, 96);
    ctx.lineTo(402, 66);
    ctx.bezierCurveTo(409, 62, 406, 52, 396, 48);
    ctx.closePath();
    ctx.stroke();

    // Crown scroll cap
    ctx.beginPath();
    ctx.arc(396, 54, 7, 0, Math.PI * 2);
    ctx.stroke();

    // Tuning pegs (2 left, 2 right)
    ctx.lineWidth = 2.6;
    // Left pegs
    ctx.beginPath();
    ctx.moveTo(389, 72);
    ctx.lineTo(379, 72);
    ctx.moveTo(388, 86);
    ctx.lineTo(379, 86);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(377, 72, 2.8, 0, Math.PI * 2);
    ctx.arc(377, 86, 2.8, 0, Math.PI * 2);
    ctx.stroke();

    // Right pegs
    ctx.beginPath();
    ctx.moveTo(403, 68);
    ctx.lineTo(413, 68);
    ctx.moveTo(404, 83);
    ctx.lineTo(413, 83);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(415, 68, 3.6, 0, Math.PI * 2);
    ctx.arc(415, 83, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    // Four vertical violin/cello strings extending down through the 'S'
    const stringOffsets = [-5.5, -1.8, 1.8, 5.5];
    stringOffsets.forEach((dx, sIdx) => {
      ctx.lineWidth = sIdx === 0 ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(396 + dx, 96);
      ctx.lineTo(396 + dx, 294 + sIdx * 3);
      ctx.stroke();
    });

    // Horizontal bridge bar across strings
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(384, 281);
    ctx.lineTo(407, 281);
    ctx.stroke();

    // Double-loop calligraphic 'S' ribbon wrapping around the strings
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(448, 198);
    ctx.bezierCurveTo(466, 182, 456, 174, 424, 182);
    ctx.bezierCurveTo(376, 194, 344, 224, 354, 252);
    ctx.bezierCurveTo(364, 278, 412, 276, 444, 288);
    ctx.bezierCurveTo(476, 300, 478, 348, 444, 372);
    ctx.bezierCurveTo(414, 392, 376, 390, 355, 386);
    ctx.stroke();

    // Secondary parallel ribbon stroke giving the double-lined calligraphic 'S' loop
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(456, 186);
    ctx.bezierCurveTo(468, 198, 434, 222, 396, 242);
    ctx.bezierCurveTo(364, 258, 368, 276, 408, 282);
    ctx.bezierCurveTo(454, 290, 474, 330, 448, 366);
    ctx.bezierCurveTo(426, 392, 382, 391, 355, 386);
    ctx.stroke();

    // Delicate violin f-hole inside lower curve of the 'S'
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(413, 314);
    ctx.bezierCurveTo(404, 314, 405, 326, 411, 332);
    ctx.bezierCurveTo(416, 338, 416, 348, 408, 348);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(413, 315, 2.2, 0, Math.PI * 2);
    ctx.arc(408, 347, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  };

  renderGoldMotif(dCtx, 'diff');
  renderGoldMotif(bCtx, 'bump');
  renderGoldMotif(rCtx, 'rough');
  renderGoldMotif(mCtx, 'metal');

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 8;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.anisotropy = 8;

  return { map, bumpMap, roughnessMap, metalnessMap };
}

/**
 * Generates the high-DPI 1200x1600 Opened Holly-Framed Letter Texture
 */
function renderOpenedLetterCanvas(
  canvas: HTMLCanvasElement,
  content: LetterContentState
): void {
  const w = 1200;
  const h = 1600;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Warm Antique Parchment Gradient
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 80, w * 0.5, h * 0.5, h * 0.68);
  bg.addColorStop(0, '#fcf1d6');
  bg.addColorStop(0.58, '#e8c78e');
  bg.addColorStop(1, '#c79b5b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle aged paper fibers & vignette
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255, 248, 228, 0.09)' : 'rgba(110, 68, 22, 0.05)';
    ctx.fillRect(x, y, Math.random() * 8 + 2, 1.2);
  }

  // Soft fold crease shadows across horizontal thirds so 3D folds look authentic
  const creaseYs = [h / 3, (h * 2) / 3];
  creaseYs.forEach((cy) => {
    const cg = ctx.createLinearGradient(0, cy - 18, 0, cy + 18);
    cg.addColorStop(0, 'rgba(90, 52, 16, 0)');
    cg.addColorStop(0.5, 'rgba(90, 52, 16, 0.14)');
    cg.addColorStop(1, 'rgba(90, 52, 16, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(40, cy - 18, w - 80, 36);
  });

  // 2. Distressed Double Gold Border Frames
  ctx.save();
  ctx.strokeStyle = 'rgba(154, 108, 38, 0.8)';
  ctx.lineWidth = 5;
  ctx.strokeRect(46, 46, w - 92, h - 92);

  ctx.strokeStyle = 'rgba(176, 130, 52, 0.58)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(64, 64, w - 128, h - 128);
  ctx.restore();

  // 3. Detailed Holly Leaves & Red Berries Corner Garlands
  const drawHollyCorner = (ox: number, oy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sx * 1.65, sy * 1.65);

    ctx.shadowColor = 'rgba(28, 10, 6, 0.38)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;

    // Curling vines
    ctx.strokeStyle = '#6c5e2c';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20, 24);
    ctx.bezierCurveTo(65, 14, 135, 14, 210, 22);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(24, 20);
    ctx.bezierCurveTo(14, 72, 14, 145, 22, 215);
    ctx.stroke();

    // Helper for serrated holly leaf
    const drawLeaf = (
      x1: number,
      y1: number,
      cx1: number,
      cy1: number,
      tipX: number,
      tipY: number,
      cx2: number,
      cy2: number,
      c1: string,
      c2: string
    ) => {
      const lg = ctx.createLinearGradient(x1, y1, tipX, tipY);
      lg.addColorStop(0, c1);
      lg.addColorStop(1, c2);
      ctx.fillStyle = lg;
      ctx.strokeStyle = '#192b10';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx1, cy1, tipX, tipY);
      ctx.quadraticCurveTo(cx2, cy2, x1, y1);
      ctx.fill();
      ctx.stroke();

      // Central vein
      ctx.strokeStyle = 'rgba(186, 212, 146, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(tipX * 0.94, tipY * 0.94);
      ctx.stroke();
    };

    // Three main corner holly leaves
    drawLeaf(46, 42, 85, 16, 142, 26, 95, 66, '#628246', '#1e3414');
    drawLeaf(42, 46, 16, 88, 26, 148, 66, 98, '#58783e', '#192e10');
    drawLeaf(44, 44, 86, 52, 122, 114, 56, 88, '#779856', '#243c18');
    drawLeaf(132, 22, 162, 10, 195, 24, 162, 38, '#698a4b', '#233b17');
    drawLeaf(22, 138, 10, 168, 24, 202, 38, 168, '#698a4b', '#233b17');

    // Glossy Crimson Berries
    const drawBerry = (bx: number, by: number, br: number) => {
      const bgGrad = ctx.createRadialGradient(
        bx - br * 0.3,
        by - br * 0.3,
        br * 0.1,
        bx,
        by,
        br
      );
      bgGrad.addColorStop(0, '#ff686c');
      bgGrad.addColorStop(0.45, '#c4121a');
      bgGrad.addColorStop(1, '#580307');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();

      // Specular glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(bx - br * 0.32, by - br * 0.32, br * 0.24, 0, Math.PI * 2);
      ctx.fill();
    };

    drawBerry(48, 46, 11.5);
    drawBerry(67, 41, 9.5);
    drawBerry(57, 62, 9);
    drawBerry(120, 22, 5.5);
    drawBerry(148, 18, 4.5);
    drawBerry(22, 122, 5.5);
    drawBerry(18, 152, 4.5);

    ctx.restore();
  };

  drawHollyCorner(0, 0, 1, 1);
  drawHollyCorner(w, 0, -1, 1);
  drawHollyCorner(0, h, 1, -1);
  drawHollyCorner(w, h, -1, -1);

  // 4. Classic Letter Typography
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawFittedCenteredText = (
    text: string,
    y: number,
    fontFamily: string,
    startSize: number,
    minSize: number,
    weight = '400',
    style = ''
  ) => {
    const maxWidth = w - 220;
    let fontSize = startSize;
    const fontPrefix = style ? `${style} ${weight}` : weight;

    ctx.font = `${fontPrefix} ${fontSize}px ${fontFamily}`;
    while (ctx.measureText(text).width > maxWidth && fontSize > minSize) {
      fontSize -= 2;
      ctx.font = `${fontPrefix} ${fontSize}px ${fontFamily}`;
    }
    ctx.fillText(text, w / 2, y, maxWidth);
  };

  // Kicker
  ctx.font = '600 22px "Cinzel", Georgia, serif';
  ctx.fillStyle = '#7a3f18';
  ctx.fillText(content.kicker.toUpperCase(), w / 2, 260);

  // Main Script Heading
  ctx.fillStyle = '#6e0f14';
  drawFittedCenteredText(content.heading, 365, '"Great Vibes", cursive, Georgia, serif', 94, 48);

  // Ornamental Divider
  ctx.strokeStyle = '#9e7030';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 140, 445);
  ctx.lineTo(w / 2 - 26, 445);
  ctx.moveTo(w / 2 + 26, 445);
  ctx.lineTo(w / 2 + 140, 445);
  ctx.stroke();

  ctx.font = '24px Georgia, serif';
  ctx.fillStyle = '#8c181d';
  ctx.fillText('❖', w / 2, 445);

  // Greeting
  ctx.fillStyle = '#4a2b13';
  drawFittedCenteredText(content.greeting, 535, '"Cormorant Garamond", Georgia, serif', 42, 30, '600', 'italic');

  // Helper for centered word-wrapped body paragraphs
  const drawWrappedParagraph = (
    text: string,
    centerX: number,
    startY: number,
    maxWidth: number,
    lineHeight: number
  ): number => {
    const words = text.split(/\s+/);
    let line = '';
    let y = startY;

    for (let n = 0; n < words.length; n++) {
      const word = words[n] ?? '';
      const testLine = line ? `${line} ${word}` : word;
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line, centerX, y);
        line = word;
        y += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, centerX, y);
      y += lineHeight;
    }
    return y;
  };

  ctx.font = '400 36px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#3d2410';
  let nextY = drawWrappedParagraph(content.paragraphOne, w / 2, 635, 840, 52);
  nextY += 28;
  nextY = drawWrappedParagraph(content.paragraphTwo, w / 2, nextY, 840, 52);

  // Closing & Signature
  const sigStartY = Math.max(nextY + 55, 1185);
  ctx.fillStyle = '#5c3618';
  drawFittedCenteredText(content.closing, sigStartY, '"Cormorant Garamond", Georgia, serif', 36, 26, '400', 'italic');

  ctx.fillStyle = '#6e0f14';
  drawFittedCenteredText(content.signature, sigStartY + 86, '"Great Vibes", cursive, Georgia, serif', 84, 42);

  ctx.restore();
}

/**
 * ============================================================================
 * MAIN APPLICATION COMPONENT (True Real-Time 3D Three.js Experience)
 * ============================================================================
 */
export interface OrnateVintageLetterProps {
  day: number;
  heading: string;
  greeting: string;
  paragraphs: readonly string[];
  closing: string;
  signature: string;
}

export const App: React.FC<OrnateVintageLetterProps> = ({
  day,
  heading,
  greeting,
  paragraphs,
  closing,
  signature,
}) => {
  const [stage, setStage] = useState<TransitionStage>('closed');
  const soundtrackRef = useRef<HTMLAudioElement | null>(null);
  const animationContainerRef = useRef<HTMLDivElement | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [letterText] = useState<LetterContentState>({
    kicker: `Magnificat 2026 · Letter ${String(day).padStart(2, '0')}`,
    heading,
    greeting,
    paragraphOne: paragraphs.slice(0, Math.ceil(paragraphs.length / 2)).join(' '),
    paragraphTwo: paragraphs.slice(Math.ceil(paragraphs.length / 2)).join(' '),
    closing,
    signature,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<TransitionStage>('closed');
  const timersRef = useRef<number[]>([]);

  // References to live-update the 3D letter canvas texture when user edits text
  const letterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const letterTextureRef = useRef<THREE.CanvasTexture | null>(null);

  const { playWaxCrack, playPaperRustle, playWarmChime } = useVintageAudio();

  useEffect(() => {
    const audio = soundtrackRef.current;
    if (!audio) return;
    audio.volume = 0.24;
    void audio.play().then(
      () => setMusicPlaying(true),
      () => setMusicPlaying(false)
    );
    return () => audio.pause();
  }, []);

  useEffect(() => {
    const updateFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === animationContainerRef.current);
    };
    document.addEventListener('fullscreenchange', updateFullscreenState);
    return () => document.removeEventListener('fullscreenchange', updateFullscreenState);
  }, []);

  const toggleFullscreen = async () => {
    const stageElement = animationContainerRef.current;
    if (!stageElement) return;
    try {
      if (document.fullscreenElement === stageElement) {
        await document.exitFullscreen();
      } else {
        await stageElement.requestFullscreen();
      }
    } catch {
      // Fullscreen can be unavailable in embedded or restricted browser contexts.
    }
  };

  const toggleMusic = async () => {
    const audio = soundtrackRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setMusicPlaying(false);
      }
    } else {
      audio.pause();
    }
  };

  // Keep stageRef synchronized with React state for the 60fps animation loop
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // Re-render the 3D letter texture whenever letterText changes
  useEffect(() => {
    if (letterCanvasRef.current && letterTextureRef.current) {
      renderOpenedLetterCanvas(letterCanvasRef.current, letterText);
      letterTextureRef.current.needsUpdate = true;
    }
  }, [letterText]);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  /**
   * Forward Choreography: Page 1 (3D Closed Envelope) -> Page 2 (3D Opened Letter)
   */
  const handleOpenEnvelope = useCallback(() => {
    if (stageRef.current !== 'closed') return;
    clearScheduledTimers();

    playWaxCrack();
    setStage('cracking');

    const t1 = window.setTimeout(() => {
      setStage('flap-open');
      playPaperRustle(0.68);
    }, 380);

    const t2 = window.setTimeout(() => {
      setStage('extracting');
      playPaperRustle(0.88);
    }, 1050);

    const t3 = window.setTimeout(() => {
      setStage('unfolding');
      playPaperRustle(0.85);
    }, 1850);

    const t4 = window.setTimeout(() => {
      setStage('opened');
      playWarmChime();
    }, 2750);

    timersRef.current = [t1, t2, t3, t4];
  }, [clearScheduledTimers, playWaxCrack, playPaperRustle, playWarmChime]);

  // Ref for click handler so Three.js scene setup doesn't re-run on callback identity changes
  const openEnvelopeRef = useRef(handleOpenEnvelope);
  useEffect(() => {
    openEnvelopeRef.current = handleOpenEnvelope;
  }, [handleOpenEnvelope]);

  /**
   * ==========================================================================
   * THREE.JS REAL-TIME 3D SCENE INITIALIZATION & ANIMATION LOOP
   * ==========================================================================
   */
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Scene & Camera
    const scene = new THREE.Scene();
    const darkBgColor = new THREE.Color('#130f0c');
    const crimsonBgColor = new THREE.Color('#3b0509');
    scene.background = darkBgColor.clone();
    scene.fog = new THREE.FogExp2('#130f0c', 0.045);

    const camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(0, 0.15, 7.6);

    const fitLetterInViewport = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      // Keep the entire unfolded page visible on narrow screens. Perspective
      // viewports lose horizontal space as their aspect ratio gets narrower.
      const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * camera.aspect);
      const letterWidth = 3.25 * 1.12;
      const letterHeight = 4.33 * 1.12;
      const distanceForWidth = letterWidth / (2 * Math.tan(horizontalHalfFov));
      const distanceForHeight = letterHeight / (2 * Math.tan(verticalHalfFov));
      const fitDistance = Math.max(distanceForWidth, distanceForHeight);
      camera.position.z = Math.max(7.6, 1.55 + fitDistance);
    };
    fitLetterInViewport();

    // 2. WebGL Renderer with Soft Shadows & High-DPI Support
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // 3. Candlelight & Studio Rim Lighting
    const ambientLight = new THREE.AmbientLight('#ffe9c8', 0.58);
    scene.add(ambientLight);

    // Warm key candlelight from upper front-left
    const candleKeyLight = new THREE.SpotLight('#ffd699', 2.4, 25, Math.PI / 4, 0.55, 1.2);
    candleKeyLight.position.set(-2.6, 3.6, 6.2);
    candleKeyLight.castShadow = true;
    candleKeyLight.shadow.mapSize.width = 1024;
    candleKeyLight.shadow.mapSize.height = 1024;
    candleKeyLight.shadow.bias = -0.0005;
    scene.add(candleKeyLight);

    // Golden rim light from upper right to catch filigree & wax bevels
    const goldRimLight = new THREE.PointLight('#ffaa44', 1.5, 18);
    goldRimLight.position.set(3.4, 2.2, 4.2);
    scene.add(goldRimLight);

    // Subtle crimson/warm under-fill
    const fillLight = new THREE.PointLight('#ff9d76', 0.75, 16);
    fillLight.position.set(0, -3.2, 4.5);
    scene.add(fillLight);

    // Hover halo point light right over the wax seal
    const sealHaloLight = new THREE.PointLight('#ffbe55', 0, 2.5);
    sealHaloLight.position.set(0, -0.1, 0.9);
    scene.add(sealHaloLight);

    // 4. Procedural Textures & Materials
    const envTextures = createEnvelopeTextures();
    const waxTextures = createWaxSealTextures();

    const envelopeMaterial = new THREE.MeshStandardMaterial({
      map: envTextures.map,
      bumpMap: envTextures.bumpMap,
      bumpScale: 0.025,
      roughnessMap: envTextures.roughnessMap,
      roughness: 0.72,
      metalness: 0.28,
      side: THREE.DoubleSide,
    });

    const envelopeInteriorMaterial = new THREE.MeshStandardMaterial({
      color: '#6b573c',
      roughness: 0.9,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    // 5. Build 3D Envelope Assembly
    const envelopeGroup = new THREE.Group();
    scene.add(envelopeGroup);

    const envW = 4.4;
    const envH = 3.05;

    // Back plate of envelope
    const backGeo = new THREE.PlaneGeometry(envW, envH);
    const backMesh = new THREE.Mesh(backGeo, envelopeInteriorMaterial);
    backMesh.position.z = -0.03;
    backMesh.receiveShadow = true;
    envelopeGroup.add(backMesh);

    // Helper to build custom triangular pocket flaps with normalized UVs matching the 1024x720 texture
    const createPocketFlapMesh = (
      pts: [number, number][],
      zOffset: number
    ): THREE.Mesh => {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i]![0], pts[i]![1]);
      }
      shape.closePath();

      const geo = new THREE.ShapeGeometry(shape);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        uv.setXY(i, (x + envW / 2) / envW, (y + envH / 2) / envH);
      }
      uv.needsUpdate = true;

      const mesh = new THREE.Mesh(geo, envelopeMaterial);
      mesh.position.z = zOffset;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Left, Right & Bottom Pocket Flaps
    const leftFlap = createPocketFlapMesh(
      [
        [-envW / 2, envH / 2],
        [0, -0.05],
        [-envW / 2, -envH / 2],
      ],
      0.015
    );
    const rightFlap = createPocketFlapMesh(
      [
        [envW / 2, envH / 2],
        [0, -0.05],
        [envW / 2, -envH / 2],
      ],
      0.015
    );
    const bottomFlap = createPocketFlapMesh(
      [
        [-envW / 2, -envH / 2],
        [0, 0.12],
        [envW / 2, -envH / 2],
      ],
      0.025
    );
    envelopeGroup.add(leftFlap, rightFlap, bottomFlap);

    // Hinged Top Triangular Flap (Pivot along top edge y = +envH / 2)
    const topFlapPivot = new THREE.Group();
    topFlapPivot.position.set(0, envH / 2, 0.035);
    envelopeGroup.add(topFlapPivot);

    const topShape = new THREE.Shape();
    topShape.moveTo(-envW / 2, 0);
    topShape.lineTo(envW / 2, 0);
    topShape.lineTo(0, -envH * 0.56);
    topShape.closePath();

    const topGeo = new THREE.ShapeGeometry(topShape);
    const tPos = topGeo.attributes.position as THREE.BufferAttribute;
    const tUv = topGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const y = tPos.getY(i); // 0 at top edge, negative downwards
      tUv.setXY(i, (x + envW / 2) / envW, (y + envH) / envH);
    }
    tUv.needsUpdate = true;

    const topFlapFront = new THREE.Mesh(topGeo, envelopeMaterial);
    topFlapFront.castShadow = true;
    topFlapFront.receiveShadow = true;
    topFlapPivot.add(topFlapFront);

    // 6. Sculpted 3D Crimson Wax Seal (Two halves so it splits dramatically on crack)
    const waxGroup = new THREE.Group();
    waxGroup.position.set(0, -0.14, 0.075);
    envelopeGroup.add(waxGroup);

    const waxMaterial = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: waxTextures.map,
      bumpMap: waxTextures.bumpMap,
      bumpScale: 0.042,
      roughnessMap: waxTextures.roughnessMap,
      roughness: 0.85,
      metalnessMap: waxTextures.metalnessMap,
      metalness: 0.92,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
    });

    // Organic sculpted wax disc (left & right halves + invisible hit collider)
    const waxRadius = 0.44;
    const waxLeftGeo = new THREE.CylinderGeometry(
      waxRadius,
      waxRadius * 1.06,
      0.075,
      48,
      1,
      false,
      Math.PI,
      Math.PI
    );
    waxLeftGeo.rotateX(Math.PI / 2);
    const waxLeftMesh = new THREE.Mesh(waxLeftGeo, waxMaterial);
    waxLeftMesh.castShadow = true;

    const waxRightGeo = new THREE.CylinderGeometry(
      waxRadius,
      waxRadius * 1.06,
      0.075,
      48,
      1,
      false,
      0,
      Math.PI
    );
    waxRightGeo.rotateX(Math.PI / 2);
    const waxRightMesh = new THREE.Mesh(waxRightGeo, waxMaterial);
    waxRightMesh.castShadow = true;

    // Invisible raycast hit cylinder
    const hitGeo = new THREE.CylinderGeometry(waxRadius * 1.18, waxRadius * 1.18, 0.16, 24);
    hitGeo.rotateX(Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const waxHitMesh = new THREE.Mesh(hitGeo, hitMat);

    waxGroup.add(waxLeftMesh, waxRightMesh, waxHitMesh);

    // 7. 3D Tri-Fold Parchment Letter Assembly (Unfolds from folded packet into full Page 2)
    const letterCanvas = document.createElement('canvas');
    renderOpenedLetterCanvas(letterCanvas, letterText);
    letterCanvasRef.current = letterCanvas;

    const letterTexture = new THREE.CanvasTexture(letterCanvas);
    letterTexture.colorSpace = THREE.SRGBColorSpace;
    letterTexture.anisotropy = 8;
    letterTextureRef.current = letterTexture;

    // Create 3 UV-mapped vertical panels (Top Third, Middle Third, Bottom Third)
    const fullLetterW = 3.25;
    const fullLetterH = 4.33; // 3:4 aspect ratio matching 1200x1600
    const panelH = fullLetterH / 3;

    const createPanelMaterial = (vMin: number, vMax: number) => {
      const clonedTex = letterTexture.clone();
      clonedTex.needsUpdate = true;
      clonedTex.repeat.set(1, vMax - vMin);
      clonedTex.offset.set(0, vMin);
      return new THREE.MeshStandardMaterial({
        map: clonedTex,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
    };

    const letterAssembly = new THREE.Group();
    letterAssembly.position.set(0, -0.05, 0.0);
    scene.add(letterAssembly);

    // Middle panel (center anchor)
    const midGeo = new THREE.PlaneGeometry(fullLetterW, panelH);
    const midMesh = new THREE.Mesh(midGeo, createPanelMaterial(1 / 3, 2 / 3));
    midMesh.castShadow = true;
    midMesh.receiveShadow = true;
    letterAssembly.add(midMesh);

    // Top panel hinged at y = +panelH / 2
    const topPanelPivot = new THREE.Group();
    topPanelPivot.position.set(0, panelH / 2, 0.004);
    letterAssembly.add(topPanelPivot);

    const topPanelGeo = new THREE.PlaneGeometry(fullLetterW, panelH);
    topPanelGeo.translate(0, panelH / 2, 0);
    const topPanelMesh = new THREE.Mesh(topPanelGeo, createPanelMaterial(2 / 3, 1));
    topPanelMesh.castShadow = true;
    topPanelMesh.receiveShadow = true;
    topPanelPivot.add(topPanelMesh);

    // Bottom panel hinged at y = -panelH / 2
    const botPanelPivot = new THREE.Group();
    botPanelPivot.position.set(0, -panelH / 2, 0.008);
    letterAssembly.add(botPanelPivot);

    const botPanelGeo = new THREE.PlaneGeometry(fullLetterW, panelH);
    botPanelGeo.translate(0, -panelH / 2, 0);
    const botPanelMesh = new THREE.Mesh(botPanelGeo, createPanelMaterial(0, 1 / 3));
    botPanelMesh.castShadow = true;
    botPanelMesh.receiveShadow = true;
    botPanelPivot.add(botPanelMesh);

    // Initialize letter folded compactly inside the envelope pocket
    topPanelPivot.rotation.x = Math.PI * 0.96;
    botPanelPivot.rotation.x = -Math.PI * 0.96;
    letterAssembly.scale.set(0.88, 0.88, 0.88);

    // 8. 3D Floating Candlelight Gold Dust Motes (THREE.Points)
    const dustCount = 160;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSpeeds = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 14;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 6 + 1;
      dustSpeeds[i] = Math.random() * 0.004 + 0.0015;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#f8d886',
      size: 0.055,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // 9. 3D Wax-Crack Sparkle Burst System
    const burstCount = 64;
    const burstPositions = new Float32Array(burstCount * 3);
    const burstVelocities: THREE.Vector3[] = [];
    for (let i = 0; i < burstCount; i++) {
      burstVelocities.push(new THREE.Vector3());
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
    const burstMat = new THREE.PointsMaterial({
      color: '#ffe082',
      size: 0.09,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstPoints = new THREE.Points(burstGeo, burstMat);
    scene.add(burstPoints);

    let burstActive = false;
    let burstLife = 0;

    const trigger3DSparkleBurst = () => {
      burstActive = true;
      burstLife = 1.0;
      burstMat.opacity = 1.0;
      const posAttr = burstGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < burstCount; i++) {
        posAttr.setXYZ(i, 0, -0.14, 0.25);
        const theta = Math.random() * Math.PI * 2;
        const speed = Math.random() * 0.08 + 0.025;
        burstVelocities[i]!.set(
          Math.cos(theta) * speed,
          Math.sin(theta) * speed + 0.02,
          Math.random() * 0.06 + 0.015
        );
      }
      posAttr.needsUpdate = true;
    };

    // 10. Pointer Parallax & Raycasting for Wax Seal Hover/Click
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2(-99, -99);
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;
    let hoveredCurrently = false;
    let previousStage: TransitionStage = 'closed';

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      targetMouseX = pointerNDC.x;
      targetMouseY = pointerNDC.y;
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
      if (stageRef.current === 'closed') {
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObject(waxHitMesh, false);
        if (hits.length > 0) {
          openEnvelopeRef.current();
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // 11. Responsive Resize Handler
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      fitLetterInViewport();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // 12. Real-Time 60fps Animation Loop
    let rafId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      timer.update();
      const elapsed = timer.getElapsed();
      const s = stageRef.current;

      // Detect transition into 'cracking' to fire 3D particle burst
      if (s === 'cracking' && previousStage === 'closed') {
        trigger3DSparkleBurst();
      }
      previousStage = s;

      // Smooth mouse parallax interpolation
      currentMouseX += (targetMouseX - currentMouseX) * 0.06;
      currentMouseY += (targetMouseY - currentMouseY) * 0.06;

      // Dynamic candlelight flicker
      candleKeyLight.intensity = 2.35 + Math.sin(elapsed * 5.2) * 0.12 + Math.cos(elapsed * 8.7) * 0.06;

      // Raycast hover detection on closed wax seal
      if (s === 'closed') {
        raycaster.setFromCamera(pointerNDC, camera);
        const intersects = raycaster.intersectObject(waxHitMesh, false);
        const isHit = intersects.length > 0;
        if (isHit !== hoveredCurrently) {
          hoveredCurrently = isHit;
          renderer.domElement.style.cursor = isHit ? 'pointer' : 'default';
        }
      } else if (hoveredCurrently) {
        hoveredCurrently = false;
        renderer.domElement.style.cursor = 'default';
      }

      // Wax seal hover halo & scale pulse
      const targetHalo = hoveredCurrently && s === 'closed' ? 2.2 : 0;
      sealHaloLight.intensity += (targetHalo - sealHaloLight.intensity) * 0.12;
      const targetSealScale = hoveredCurrently && s === 'closed' ? 1.09 : 1.0;
      waxGroup.scale.lerp(new THREE.Vector3(targetSealScale, targetSealScale, targetSealScale), 0.14);

      // Animate Wax Seal Split & Drop
      const isSealBroken =
        s === 'cracking' ||
        s === 'flap-open' ||
        s === 'extracting' ||
        s === 'unfolding' ||
        s === 'opened' ||
        s === 'closing-fold' ||
        s === 'closing-tuck';

      if (isSealBroken) {
        waxLeftMesh.position.x += (-0.28 - waxLeftMesh.position.x) * 0.12;
        waxLeftMesh.position.y += (-1.8 - waxLeftMesh.position.y) * 0.07;
        waxLeftMesh.rotation.z += (0.45 - waxLeftMesh.rotation.z) * 0.1;

        waxRightMesh.position.x += (0.28 - waxRightMesh.position.x) * 0.12;
        waxRightMesh.position.y += (-1.8 - waxRightMesh.position.y) * 0.07;
        waxRightMesh.rotation.z += (-0.45 - waxRightMesh.rotation.z) * 0.1;

        waxGroup.visible = waxLeftMesh.position.y > -1.45;
      } else {
        waxGroup.visible = true;
        waxLeftMesh.position.lerp(new THREE.Vector3(0, 0, 0), 0.15);
        waxRightMesh.position.lerp(new THREE.Vector3(0, 0, 0), 0.15);
        waxLeftMesh.rotation.z += (0 - waxLeftMesh.rotation.z) * 0.15;
        waxRightMesh.rotation.z += (0 - waxRightMesh.rotation.z) * 0.15;
      }

      // Animate 3D Top Flap Hinge (0 rad closed -> +Math.PI * 0.98 open)
      const isFlapOpen =
        s === 'flap-open' ||
        s === 'extracting' ||
        s === 'unfolding' ||
        s === 'opened' ||
        s === 'closing-fold' ||
        s === 'closing-tuck';

      const targetFlapRotX = isFlapOpen ? Math.PI * 0.98 : 0;
      topFlapPivot.rotation.x += (targetFlapRotX - topFlapPivot.rotation.x) * 0.09;

      // Animate Envelope Position & Visibility
      const isEnvHidden = s === 'unfolding' || s === 'opened';
      const targetEnvY =
        s === 'extracting'
          ? -1.15
          : isEnvHidden
          ? -4.8
          : Math.sin(elapsed * 1.4) * 0.05;
      envelopeGroup.position.y += (targetEnvY - envelopeGroup.position.y) * 0.075;
      envelopeGroup.visible = envelopeGroup.position.y > -4.3;

      // Parallax tilt on Envelope
      envelopeGroup.rotation.y = currentMouseX * 0.24;
      envelopeGroup.rotation.x = -currentMouseY * 0.18;

      // Animate 3D Letter Extraction & Tri-Fold Unfolding
      const isExtracted =
        s === 'extracting' ||
        s === 'unfolding' ||
        s === 'opened' ||
        s === 'closing-fold';
      const isUnfolded = s === 'unfolding' || s === 'opened';

      // Hide letter inside pocket when fully closed so there's zero z-fighting
      letterAssembly.visible = s !== 'closed' && s !== 'cracking';

      const targetLetterY =
        s === 'extracting'
          ? 0.95
          : isUnfolded
          ? Math.sin(elapsed * 1.1) * 0.035
          : s === 'closing-fold'
          ? 0.85
          : -0.05;
      const targetLetterZ = isUnfolded ? 1.55 : isExtracted ? 0.35 : -0.01;
      const targetLetterScale = isUnfolded ? 1.0 : 0.88;

      letterAssembly.position.y += (targetLetterY - letterAssembly.position.y) * 0.08;
      letterAssembly.position.z += (targetLetterZ - letterAssembly.position.z) * 0.08;
      letterAssembly.scale.lerp(
        new THREE.Vector3(targetLetterScale, targetLetterScale, targetLetterScale),
        0.08
      );

      // Tri-fold panel angles (0 = flat open, +/- PI = folded shut)
      const targetTopFold = isUnfolded ? 0 : Math.PI * 0.96;
      const targetBotFold = isUnfolded ? 0 : -Math.PI * 0.96;
      topPanelPivot.rotation.x += (targetTopFold - topPanelPivot.rotation.x) * 0.085;
      botPanelPivot.rotation.x += (targetBotFold - botPanelPivot.rotation.x) * 0.085;

      // Parallax tilt on Letter
      letterAssembly.rotation.y = currentMouseX * (isUnfolded ? 0.16 : 0.24);
      letterAssembly.rotation.x = -currentMouseY * (isUnfolded ? 0.12 : 0.18);

      // Smooth Background & Fog Transition (Dark Candlelit Study <-> Festive Crimson)
      const targetBg = isUnfolded ? crimsonBgColor : darkBgColor;
      (scene.background as THREE.Color).lerp(targetBg, 0.05);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetBg, 0.05);
      }

      // Animate Floating Gold Dust Motes
      const dPos = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let y = dPos.getY(i) + dustSpeeds[i]!;
        const x = dPos.getX(i) + Math.sin(elapsed * 0.6 + i) * 0.0012;
        if (y > 5) y = -5;
        dPos.setXY(i, x, y);
      }
      dPos.needsUpdate = true;

      // Animate Wax-Crack Sparkle Burst
      if (burstActive) {
        burstLife -= 0.022;
        if (burstLife <= 0) {
          burstActive = false;
          burstMat.opacity = 0;
        } else {
          burstMat.opacity = burstLife;
          const bPos = burstGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < burstCount; i++) {
            burstVelocities[i]!.y -= 0.0022; // gentle gravity
            bPos.setXYZ(
              i,
              bPos.getX(i) + burstVelocities[i]!.x,
              bPos.getY(i) + burstVelocities[i]!.y,
              bPos.getZ(i) + burstVelocities[i]!.z
            );
          }
          bPos.needsUpdate = true;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    // 13. Clean WebGL Disposal on Unmount
    return () => {
      cancelAnimationFrame(rafId);
      timer.disconnect();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);

      envTextures.map.dispose();
      envTextures.bumpMap.dispose();
      envTextures.roughnessMap.dispose();
      waxTextures.map.dispose();
      waxTextures.bumpMap.dispose();
      waxTextures.roughnessMap.dispose();
      waxTextures.metalnessMap.dispose();
      letterTexture.dispose();

      envelopeMaterial.dispose();
      envelopeInteriorMaterial.dispose();
      waxMaterial.dispose();
      dustMat.dispose();
      burstMat.dispose();

      backGeo.dispose();
      topGeo.dispose();
      waxLeftGeo.dispose();
      waxRightGeo.dispose();
      hitGeo.dispose();
      midGeo.dispose();
      topPanelGeo.dispose();
      botPanelGeo.dispose();
      dustGeo.dispose();
      burstGeo.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // The initial letter content is used to create the first texture; later edits update it separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={animationContainerRef} className={`${styles.animationStage} relative isolate my-6 w-full overflow-hidden rounded-2xl border border-[#daae60]/40 bg-[#130f0c] select-none`}>
      <audio
        ref={soundtrackRef}
        src="/videos/gemini_generated_video_0c4d1ba2.mp4"
        preload="metadata"
        loop
        onPlay={() => setMusicPlaying(true)}
        onPause={() => setMusicPlaying(false)}
        aria-label="Looping Christmas background music"
      />
      {/* Google Fonts Preload for Canvas & UI */}
      <style>{`
        .font-cinzel { font-family: var(--font-bodoni-moda), 'Bodoni 72', Georgia, serif; }
        .font-script { font-family: 'Bickham Script Pro', var(--font-pinyon-script), cursive; }
        .font-serif-body { font-family: var(--font-cormorant-garamond), Georgia, serif; }
        @keyframes gentlePulse {
          0%, 100% { opacity: 0.65; }
          50% { opacity: 1; }
        }
        .animate-gentle-pulse {
          animation: gentlePulse 3s ease-in-out infinite;
        }
      `}</style>

      {/* Full-Viewport Three.js WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 z-0 h-full w-full" />

      <header className="absolute top-4 right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label={isFullscreen ? 'Exit fullscreen animation' : 'View animation fullscreen'}
          className="inline-flex min-h-11 items-center rounded-full border border-[#daae60]/45 bg-[#1c100c]/80 px-4 py-2 font-cinzel text-xs uppercase tracking-widest text-[#f3dbb0] shadow-lg backdrop-blur-md"
        >
          {isFullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
        <button
          type="button"
          onClick={() => void toggleMusic()}
          aria-label={musicPlaying ? 'Pause background music' : 'Play background music'}
          aria-pressed={musicPlaying}
          className="inline-flex min-h-11 items-center rounded-full border border-[#daae60]/45 bg-[#1c100c]/80 px-4 py-2 font-cinzel text-xs uppercase tracking-widest text-[#f3dbb0] shadow-lg backdrop-blur-md"
        >
          {musicPlaying ? '♫ Pause music' : '♫ Play music'}
        </button>
      </header>

    </div>
  );
};

export default App;
