import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  roadMap: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  facadeOldTown: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  facadeStation: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  facadeRiver: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  facadeCathedral: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  mirrorFallback: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  dispose: () => void;
}

function buildFacadePair(
  baseHex: string,
  trimHex: string,
  rows: number,
  cols: number,
  style: 'oldtown' | 'station' | 'river' | 'cathedral',
  anisotropy: number,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  const [ce, em] = makeCanvas(256, 256);

  // Base wall
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  em.fillStyle = '#000000';
  em.fillRect(0, 0, 256, 256);

  // Subtle vertical plaster / brick grain
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, style === 'station' ? 14 : 6, style === 'station' ? 5 : 10);
  }

  // Horizontal cornices
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 240, 256, 16);
  for (let r = 1; r < rows; r++) {
    const y = Math.floor((r / rows) * 232) + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y - 3, 256, 4);
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, y - 1, 256, 3);
  }

  // Ground floor shopfront band
  ctx.fillStyle = 'rgba(20,26,34,0.34)';
  ctx.fillRect(0, 200, 256, 56);

  const cellW = 256 / cols;
  const cellH = 192 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + cellW * 0.22;
      const wy = r * cellH + 18;
      const ww = cellW * 0.56;
      const wh = cellH * 0.56;

      // Shutters for Old Town / River
      if (style === 'oldtown' || style === 'river') {
        ctx.fillStyle = style === 'oldtown' ? '#3d5a45' : '#4a607a';
        ctx.fillRect(wx - 4, wy, 4, wh);
        ctx.fillRect(wx + ww, wy, 4, wh);
      }

      // Window frame
      ctx.fillStyle = style === 'cathedral' ? '#d4cbb8' : '#eae4d7';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Glass
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, '#1e3044');
      grad.addColorStop(1, '#314c69');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Mullion cross
      ctx.fillStyle = '#d8d2c5';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.45, ww, 2);

      // Sill
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);

      // Lit warm window emissive map (approx 60% lit at night for lively city feel)
      const seed = ((r * 7 + col * 13 + baseHex.charCodeAt(1)) * 2654435761) >>> 0;
      if (seed % 10 < 6) {
        em.fillStyle = seed % 3 === 0 ? '#ffd28a' : '#ffbf66';
        em.fillRect(wx, wy, ww, wh);
        em.fillStyle = '#201810';
        em.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        em.fillRect(wx, wy + wh * 0.45, ww, 2);
      }
    }
  }

  // Shopfront arches/windows
  for (let col = 0; col < cols; col++) {
    const sx = col * cellW + cellW * 0.14;
    const sw = cellW * 0.72;
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(sx, 208, sw, 38);
    if (col % 2 === 0) {
      ctx.fillStyle = style === 'oldtown' ? '#a63a2e' : '#1d4f6a';
      ctx.fillRect(sx - 2, 204, sw + 4, 8);
      em.fillStyle = '#ffe1a8';
      em.fillRect(sx + 2, 212, sw - 4, 30);
    }
  }

  const map = finalizeTexture(c, anisotropy, true, 1, 1);
  const emissiveMap = finalizeTexture(ce, anisotropy, true, 1, 1);
  return { map, emissiveMap };
}

export function createProceduralTextures(anisotropy: number): ProceduralTexturePack {
  // 1. Road Asphalt (U = across width [-8..+8], V = along length repeating)
  const [roadC, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#2d3138';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate speckles & tire tracks
  for (let i = 0; i < 6500; i++) {
    const x = (i * 197 + 13) % 512;
    const y = (i * 353 + 29) % 512;
    const v = 36 + (i % 24);
    rctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Darker tire wear grooves in both lanes (left & right)
  rctx.fillStyle = 'rgba(12,14,18,0.28)';
  for (const laneCenter of [128, 384]) {
    rctx.fillRect(laneCenter - 44, 0, 26, 512);
    rctx.fillRect(laneCenter + 18, 0, 26, 512);
  }

  // Crisp edge lines
  rctx.fillStyle = '#dfe4ea';
  rctx.fillRect(14, 0, 9, 512);
  rctx.fillRect(489, 0, 9, 512);

  // Center double-line / dashed divider (clean European dashed white line)
  rctx.fillStyle = '#e8ecf1';
  for (let y = 16; y < 512; y += 128) {
    rctx.fillRect(250, y, 12, 68);
  }
  // Subtle shoulder curb stain
  rctx.fillStyle = 'rgba(10,10,12,0.25)';
  rctx.fillRect(0, 0, 14, 512);
  rctx.fillRect(498, 0, 14, 512);

  const roadMap = finalizeTexture(roadC, anisotropy, true, 1, 1);

  // Roughness map (subtle variation so wet rain makes puddles shine!)
  const [rrC, rrCtx] = makeCanvas(256, 256);
  rrCtx.fillStyle = '#c8c8c8';
  rrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const x = (i * 89) % 256;
    const y = (i * 151) % 256;
    const rad = 8 + (i % 18);
    const shade = 140 + (i % 90);
    rrCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rrCtx.beginPath();
    rrCtx.arc(x, y, rad, 0, Math.PI * 2);
    rrCtx.fill();
  }
  const roadRoughness = finalizeTexture(rrC, anisotropy, false, 1, 1);

  // 2. Sidewalk stone pavers
  const [swC, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#a8a298';
  swCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const offset = r % 2 === 0 ? 0 : 16;
    for (let c = -1; c < 9; c++) {
      const shade = 148 + ((r * 13 + c * 29) % 28);
      swCtx.fillStyle = `rgb(${shade + 4},${shade + 1},${shade - 6})`;
      swCtx.fillRect(c * 32 + offset + 1, r * 32 + 1, 30, 30);
    }
  }
  const sidewalkMap = finalizeTexture(swC, anisotropy, true, 1, 1);

  // 3. Meadow grass terrain
  const [grC, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#4e7a41';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = (i * 61) % 256;
    const y = (i * 113) % 256;
    const g = 104 + (i % 38);
    grCtx.fillStyle = `rgba(${Math.floor(g * 0.6)},${g},${Math.floor(g * 0.5)},0.35)`;
    grCtx.fillRect(x, y, 6, 6);
  }
  const grassMap = finalizeTexture(grC, anisotropy, true, 32, 32);

  // 4. Shimmering River Water texture
  const [wC, wCtx] = makeCanvas(256, 256);
  const wGrad = wCtx.createLinearGradient(0, 0, 256, 256);
  wGrad.addColorStop(0, '#1c5a78');
  wGrad.addColorStop(0.5, '#256f8f');
  wGrad.addColorStop(1, '#184e69');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.strokeStyle = 'rgba(186,230,253,0.22)';
  wCtx.lineWidth = 2;
  for (let y = 8; y < 256; y += 22) {
    wCtx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin((x / 256) * Math.PI * 2 + y * 0.15) * 4;
      if (x === 0) wCtx.moveTo(x, yy);
      else wCtx.lineTo(x, yy);
    }
    wCtx.stroke();
  }
  const waterMap = finalizeTexture(wC, anisotropy, true, 6, 18);

  // 5. Soft Radial Contact Shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 6. Roof terracotta tile texture
  const [rfC, rfCtx] = makeCanvas(128, 128);
  rfCtx.fillStyle = '#8b4331';
  rfCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    rfCtx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,200,150,0.08)';
    rfCtx.fillRect(0, y, 128, 4);
    for (let x = (y % 32 === 0 ? 0 : 8); x < 128; x += 16) {
      rfCtx.fillStyle = 'rgba(0,0,0,0.12)';
      rfCtx.fillRect(x, y, 2, 16);
    }
  }
  const roofTileMap = finalizeTexture(rfC, anisotropy, true, 2, 2);

  // 7. Side mirror fallback stylized glass reflection
  const [mfC, mfCtx] = makeCanvas(128, 160);
  const mfG = mfCtx.createLinearGradient(0, 0, 0, 160);
  mfG.addColorStop(0, '#5f8bb0');
  mfG.addColorStop(0.45, '#b8d1e5');
  mfG.addColorStop(0.52, '#454e59');
  mfG.addColorStop(1, '#262b32');
  mfCtx.fillStyle = mfG;
  mfCtx.fillRect(0, 0, 128, 160);
  mfCtx.fillStyle = 'rgba(255,255,255,0.22)';
  mfCtx.beginPath();
  mfCtx.moveTo(0, 0);
  mfCtx.lineTo(48, 0);
  mfCtx.lineTo(0, 90);
  mfCtx.closePath();
  mfCtx.fill();
  const mirrorFallback = new THREE.CanvasTexture(mfC);
  mirrorFallback.colorSpace = THREE.SRGBColorSpace;

  const facadeOldTown = buildFacadePair('#e2c39d', '#cbb191', 3, 3, 'oldtown', anisotropy);
  const facadeStation = buildFacadePair('#985a4a', '#555d66', 3, 4, 'station', anisotropy);
  const facadeRiver = buildFacadePair('#c7d5de', '#eef2f5', 4, 3, 'river', anisotropy);
  const facadeCathedral = buildFacadePair('#d9d1c0', '#b5aa95', 3, 3, 'cathedral', anisotropy);

  return {
    roadMap,
    roadRoughness,
    sidewalkMap,
    grassMap,
    waterMap,
    contactShadow,
    facadeOldTown,
    facadeStation,
    facadeRiver,
    facadeCathedral,
    mirrorFallback,
    roofTileMap,
    dispose() {
      const all = [
        roadMap,
        roadRoughness,
        sidewalkMap,
        grassMap,
        waterMap,
        contactShadow,
        facadeOldTown.map,
        facadeOldTown.emissiveMap,
        facadeStation.map,
        facadeStation.emissiveMap,
        facadeRiver.map,
        facadeRiver.emissiveMap,
        facadeCathedral.map,
        facadeCathedral.emissiveMap,
        mirrorFallback,
        roofTileMap,
      ];
      all.forEach((t) => t.dispose());
    },
  };
}

export function createLedSignTexture(lineCode: string, text: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#090b0e';
  ctx.fillRect(0, 0, 512, 96);

  // Subtle LED matrix grid
  ctx.fillStyle = '#14181e';
  for (let y = 4; y < 96; y += 8) {
    for (let x = 4; x < 512; x += 8) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  // Amber line box
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, 12, 108, 72);
  ctx.fillStyle = '#0b1118';
  ctx.font = 'bold 52px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineCode, 64, 50);

  // Glowing destination text
  ctx.fillStyle = '#ffbf3f';
  ctx.font = 'bold 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text.toUpperCase(), 138, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateLedSignCanvas(
  tex: THREE.CanvasTexture,
  lineCode: string,
  text: string,
): void {
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b0e';
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = '#151920';
  for (let y = 4; y < 96; y += 8) {
    for (let x = 4; x < 512; x += 8) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, 12, 108, 72);
  ctx.fillStyle = '#0b1118';
  ctx.font = 'bold 52px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineCode, 64, 50);

  ctx.fillStyle = '#ffbf3f';
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text.toUpperCase(), 136, 50);
  tex.needsUpdate = true;
}
