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
  tex.anisotropy = Math.max(1, Math.min(16, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  roadMap: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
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
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [ce, em] = makeCanvas(S, S);

  // Subtle vertical plaster gradient (darker base weathering -> sunlit upper)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, S);
  wallGrad.addColorStop(0, baseHex);
  wallGrad.addColorStop(0.75, baseHex);
  wallGrad.addColorStop(1, '#262b33');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, 0, S, 24);
  em.fillStyle = '#000000';
  em.fillRect(0, 0, S, S);

  // Architectural stone/stucco texture noise
  for (let i = 0; i < 1400; i++) {
    const x = (i * 137) % S;
    const y = (i * 89) % S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, style === 'station' ? 22 : 10, style === 'station' ? 8 : 14);
  }

  // Horizontal cornices & floor ledges
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, S, 22);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 22, S, 6);
  for (let r = 1; r < rows; r++) {
    const y = Math.floor((r / rows) * 408) + 18;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y - 5, S, 8);
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, y - 1, S, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y - 1, S, 2);
  }

  // Ground floor arcade / modern Riau ruko shopfront
  ctx.fillStyle = 'rgba(15,23,34,0.6)';
  ctx.fillRect(0, 404, S, 108);
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 396, S, 10);

  const cellW = S / cols;
  const cellH = 384 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + cellW * 0.19;
      const wy = r * cellH + 34;
      const ww = cellW * 0.62;
      const wh = cellH * 0.58;

      // Subtle window recess shadow
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.fillRect(wx - 4, wy - 4, ww + 12, wh + 14);

      // Shutters / vertical aluminum fins
      if (style === 'oldtown' || style === 'river') {
        ctx.fillStyle = style === 'oldtown' ? '#2c4c3b' : '#334155';
        ctx.fillRect(wx - 8, wy, 7, wh);
        ctx.fillRect(wx + ww + 1, wy, 7, wh);
      }

      // Outer frame
      ctx.fillStyle = style === 'cathedral' ? '#e2dac8' : '#f1f5f9';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Sky-reflective glass pane
      const grad = ctx.createLinearGradient(wx, wy, wx + ww * 0.5, wy + wh);
      grad.addColorStop(0, '#13273d');
      grad.addColorStop(0.42, '#2e577e');
      grad.addColorStop(0.5, '#5e8bb0');
      grad.addColorStop(0.62, '#1f3a57');
      grad.addColorStop(1, '#0f1d2e');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Diagonal glass glare streak
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh * 0.25);
      ctx.lineTo(wx + ww * 0.48, wy);
      ctx.lineTo(wx + ww * 0.66, wy);
      ctx.lineTo(wx, wy + wh * 0.42);
      ctx.closePath();
      ctx.fill();

      // Mullion cross
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.5, ww, 4);

      // Window sill & AC mini-box on selected floors
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 8, wy + wh + 3, ww + 16, 7);
      if ((r + col) % 3 === 1 && style !== 'cathedral') {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(wx + ww - 20, wy + wh + 10, 22, 13);
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx + ww - 16, wy + wh + 13, 10, 7);
      }

      // Warm lit window emissive
      const seed = ((r * 7 + col * 13 + baseHex.charCodeAt(1)) * 2654435761) >>> 0;
      if (seed % 10 < 6) {
        const eg = em.createLinearGradient(wx, wy, wx, wy + wh);
        eg.addColorStop(0, seed % 3 === 0 ? '#ffe4a8' : '#ffd080');
        eg.addColorStop(1, '#f59e0b');
        em.fillStyle = eg;
        em.fillRect(wx, wy, ww, wh);
        em.fillStyle = '#1f1810';
        em.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        em.fillRect(wx, wy + wh * 0.5, ww, 4);
      }
    }
  }

  // Shopfront glass bays & striped awnings
  for (let col = 0; col < cols; col++) {
    const sx = col * cellW + cellW * 0.12;
    const sw = cellW * 0.76;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sx, 420, sw, 82);
    const sg = ctx.createLinearGradient(sx, 420, sx, 502);
    sg.addColorStop(0, '#1e3a5f');
    sg.addColorStop(1, '#09111a');
    ctx.fillStyle = sg;
    ctx.fillRect(sx + 4, 424, sw - 8, 74);

    if (col % 2 === 0) {
      const awningColor = style === 'oldtown' ? '#b91c1c' : style === 'river' ? '#0f766e' : '#1d4ed8';
      ctx.fillStyle = awningColor;
      ctx.fillRect(sx - 4, 412, sw + 8, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      for (let ax = sx; ax < sx + sw; ax += 18) {
        ctx.fillRect(ax, 412, 8, 18);
      }
      em.fillStyle = '#ffe5b4';
      em.fillRect(sx + 6, 434, sw - 12, 60);
    }
  }

  const map = finalizeTexture(c, anisotropy, true, 1, 1);
  const emissiveMap = finalizeTexture(ce, anisotropy, true, 1, 1);
  return { map, emissiveMap };
}

export function createProceduralTextures(anisotropy: number): ProceduralTexturePack {
  // 1. Crisp 1024x1024 Indonesian / Riau Arterial Asphalt Road
  const RS = 1024;
  const [roadC, rctx] = makeCanvas(RS, RS);
  const asphaltGrad = rctx.createLinearGradient(0, 0, RS, 0);
  asphaltGrad.addColorStop(0, '#22262c');
  asphaltGrad.addColorStop(0.08, '#2d323a');
  asphaltGrad.addColorStop(0.5, '#343942');
  asphaltGrad.addColorStop(0.92, '#2d323a');
  asphaltGrad.addColorStop(1, '#22262c');
  rctx.fillStyle = asphaltGrad;
  rctx.fillRect(0, 0, RS, RS);

  // Fine mineral aggregate noise
  for (let i = 0; i < 22000; i++) {
    const x = (i * 397 + 17) % RS;
    const y = (i * 613 + 31) % RS;
    const v = 34 + (i % 34);
    rctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.65)`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Larger light stone chips
  for (let i = 0; i < 2400; i++) {
    const x = (i * 211 + 53) % RS;
    const y = (i * 443 + 71) % RS;
    rctx.fillStyle = i % 2 === 0 ? 'rgba(130,138,148,0.16)' : 'rgba(14,16,20,0.22)';
    rctx.fillRect(x, y, 3, 3);
  }

  // Realistic dual lane tire wear tracks
  for (const laneCenter of [268, 756]) {
    const gL = rctx.createLinearGradient(laneCenter - 110, 0, laneCenter + 110, 0);
    gL.addColorStop(0, 'rgba(0,0,0,0)');
    gL.addColorStop(0.22, 'rgba(10,12,16,0.28)');
    gL.addColorStop(0.36, 'rgba(10,12,16,0.08)');
    gL.addColorStop(0.64, 'rgba(10,12,16,0.08)');
    gL.addColorStop(0.78, 'rgba(10,12,16,0.28)');
    gL.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = gL;
    rctx.fillRect(laneCenter - 120, 0, 240, RS);
  }

  // Subtle shoulder grime & grit
  rctx.fillStyle = 'rgba(10,12,14,0.34)';
  rctx.fillRect(0, 0, 32, RS);
  rctx.fillRect(RS - 32, 0, 32, RS);

  // Subtle longitudinal tar seal strip
  rctx.fillStyle = 'rgba(12,14,18,0.45)';
  rctx.fillRect(508, 0, 8, RS);

  // Crisp outer solid white edge lines + rumble blocks
  rctx.fillStyle = '#e8edf2';
  rctx.fillRect(36, 0, 18, RS);
  rctx.fillRect(RS - 54, 0, 18, RS);
  rctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let y = 0; y < RS; y += 64) {
    rctx.fillRect(22, y + 8, 10, 24);
    rctx.fillRect(RS - 32, y + 8, 10, 24);
  }

  // Crisp dashed white center line (modern Indonesian arterial style with amber center markers)
  rctx.fillStyle = '#eef2f6';
  for (let y = 32; y < RS; y += 256) {
    rctx.fillRect(502, y, 20, 148);
    // Subtle road cat's eye reflector
    rctx.fillStyle = '#fbbf24';
    rctx.fillRect(507, y + 196, 10, 12);
    rctx.fillStyle = '#eef2f6';
  }

  const roadMap = finalizeTexture(roadC, anisotropy, true, 1, 1);

  // Roughness map (512x512 with organic puddle streaks so rain sparkles naturally)
  const [rrC, rrCtx] = makeCanvas(512, 512);
  rrCtx.fillStyle = '#d4d4d4';
  rrCtx.fillRect(0, 0, 512, 512);
  // Smoother polished tire tracks
  rrCtx.fillStyle = '#9e9e9e';
  for (const laneCenter of [134, 378]) {
    rrCtx.fillRect(laneCenter - 46, 0, 24, 512);
    rrCtx.fillRect(laneCenter + 22, 0, 24, 512);
  }
  // Butiran halus saja: lingkaran besar membuat aspal terlihat seperti batu bulat
  for (let i = 0; i < 9000; i++) {
    const x = (i * 113 + (i >> 9) * 37) % 512;
    const y = (i * 227 + (i >> 9) * 91) % 512;
    const shade = 195 + (i % 30);
    rrCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rrCtx.fillRect(x, y, 2, 2);
  }
  const roadRoughness = finalizeTexture(rrC, anisotropy, false, 1, 1);

  // 2. Interlocking Concrete Pavers Sidewalk (512x512)
  const [swC, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#7c7872';
  swCtx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 16; r++) {
    const offset = r % 2 === 0 ? 0 : 16;
    for (let c = -1; c < 17; c++) {
      const n = (r * 37 + c * 59) % 34;
      const base = 152 + n;
      swCtx.fillStyle = (r + c) % 5 === 0 ? `rgb(${base + 14},${base - 6},${base - 18})` : `rgb(${base + 3},${base},${base - 6})`;
      swCtx.fillRect(c * 32 + offset + 2, r * 32 + 2, 28, 28);
      swCtx.fillStyle = 'rgba(255,255,255,0.12)';
      swCtx.fillRect(c * 32 + offset + 2, r * 32 + 2, 28, 3);
    }
  }
  const sidewalkMap = finalizeTexture(swC, anisotropy, true, 1, 1);

  // 3. Indonesian Black-and-White Painted Road Curb
  const [cbC, cbCtx] = makeCanvas(64, 256);
  for (let y = 0; y < 256; y += 64) {
    cbCtx.fillStyle = (y / 64) % 2 === 0 ? '#e5e7eb' : '#18181b';
    cbCtx.fillRect(0, y, 64, 64);
    cbCtx.fillStyle = 'rgba(0,0,0,0.15)';
    cbCtx.fillRect(0, y + 58, 64, 6);
  }
  const curbMap = finalizeTexture(cbC, anisotropy, true, 1, 1);

  // 4. Rich Tropical Riau Grass & Soil Ground (512x512, crisp repeat)
  const [grC, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#3f6d34';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const x = (i * 127 + 19) % 512;
    const y = (i * 239 + 41) % 512;
    const g = 88 + (i % 52);
    const soil = i % 17 === 0;
    grCtx.fillStyle = soil
      ? 'rgba(102,78,52,0.34)'
      : `rgba(${Math.floor(g * 0.56)},${g},${Math.floor(g * 0.42)},0.42)`;
    grCtx.fillRect(x, y, soil ? 8 : 5, soil ? 6 : 9);
  }
  const grassMap = finalizeTexture(grC, anisotropy, true, 96, 96);

  // 5. Shimmering Tropical River Water (Sungai Siak / Kampar)
  const [wC, wCtx] = makeCanvas(512, 512);
  const wGrad = wCtx.createLinearGradient(0, 0, 512, 512);
  wGrad.addColorStop(0, '#134e69');
  wGrad.addColorStop(0.5, '#1d6b8a');
  wGrad.addColorStop(1, '#103e54');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 512, 512);
  wCtx.strokeStyle = 'rgba(186,230,253,0.22)';
  wCtx.lineWidth = 3;
  for (let y = 10; y < 512; y += 26) {
    wCtx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const yy = y + Math.sin((x / 512) * Math.PI * 4 + y * 0.14) * 5;
      if (x === 0) wCtx.moveTo(x, yy);
      else wCtx.lineTo(x, yy);
    }
    wCtx.stroke();
  }
  const waterMap = finalizeTexture(wC, anisotropy, true, 8, 22);

  // 6. Soft Radial Contact Shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.72)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 7. Roof terracotta tile texture
  const [rfC, rfCtx] = makeCanvas(256, 256);
  rfCtx.fillStyle = '#8b3e2b';
  rfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    rfCtx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.2)' : 'rgba(255,205,155,0.09)';
    rfCtx.fillRect(0, y, 256, 5);
    for (let x = y % 32 === 0 ? 0 : 8; x < 256; x += 16) {
      rfCtx.fillStyle = 'rgba(0,0,0,0.16)';
      rfCtx.fillRect(x, y, 3, 16);
    }
  }
  const roofTileMap = finalizeTexture(rfC, anisotropy, true, 3, 3);

  // 8. Side mirror fallback stylized glass reflection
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

  const facadeOldTown = buildFacadePair('#e5cfa8', '#cbb191', 3, 3, 'oldtown', anisotropy);
  const facadeStation = buildFacadePair('#a26250', '#4f5761', 3, 4, 'station', anisotropy);
  const facadeRiver = buildFacadePair('#cedbe3', '#f1f5f9', 4, 3, 'river', anisotropy);
  const facadeCathedral = buildFacadePair('#ded6c5', '#b5aa95', 3, 3, 'cathedral', anisotropy);

  return {
    roadMap,
    roadRoughness,
    sidewalkMap,
    curbMap,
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
        curbMap,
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

  ctx.fillStyle = '#14181e';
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
