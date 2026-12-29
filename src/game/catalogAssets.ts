import * as THREE from 'three';

/**
 * Procedural asset builders derived from the user's 5 reference catalogs:
 * - 7 Bus themes (Itasha full-wrap texture + theme trims)
 * - 7 Riau Landmarks (Istana Siak, Candi Muara Takus, Balai Adat Melayu Riau, etc.)
 * - 35 Traffic vehicles (12 Cars, 12 Motorcycles, 11 Trucks/Pickups)
 * - 15 Original NPC character archetypes
 * - 15 Original geometric building models
 */

export type VehicleClass =
  | 'sports'
  | 'suv'
  | 'hatch'
  | 'mpv'
  | 'ev_sedan'
  | 'offroad_box'
  | 'luxury_sedan'
  | 'muscle'
  | 'moto_scooter'
  | 'moto_sport'
  | 'moto_adv'
  | 'moto_vespa'
  | 'moto_cruiser'
  | 'moto_ev'
  | 'truck_heavy'
  | 'truck_aero'
  | 'truck_dump'
  | 'truck_canter'
  | 'truck_box'
  | 'truck_wingbox'
  | 'truck_ev'
  | 'pickup'
  | 'truck_6x6';

export interface CatalogVehicleDef {
  id: number;
  name: string;
  category: 'car' | 'moto' | 'truck';
  kind: VehicleClass;
  color: string;
  accent: string;
  length: number;
  speedMult: number;
}

/** Complete 35-model traffic vehicle catalog (12 Cars, 12 Motorcycles, 11 Trucks & Pickups). */
export const TRAFFIC_VEHICLE_CATALOG: CatalogVehicleDef[] = [
  // A. 12 Cars
  { id: 1, name: 'Toyota GR Supra (A90)', category: 'car', kind: 'sports', color: '#dc2626', accent: '#111827', length: 4.38, speedMult: 1.18 },
  { id: 2, name: 'Toyota Land Cruiser 300', category: 'car', kind: 'suv', color: '#f1f5f9', accent: '#334155', length: 4.95, speedMult: 1.0 },
  { id: 3, name: 'Honda Civic Type R (FL5)', category: 'car', kind: 'hatch', color: '#f8fafc', accent: '#dc2626', length: 4.58, speedMult: 1.15 },
  { id: 4, name: 'Hyundai Stargazer X', category: 'car', kind: 'mpv', color: '#94a3b8', accent: '#0f172a', length: 4.5, speedMult: 0.96 },
  { id: 5, name: 'Tesla Model 3 Highland', category: 'car', kind: 'ev_sedan', color: '#e2e8f0', accent: '#0ea5e9', length: 4.72, speedMult: 1.12 },
  { id: 6, name: 'Porsche 911 GT3 RS', category: 'car', kind: 'sports', color: '#facc15', accent: '#0f172a', length: 4.57, speedMult: 1.24 },
  { id: 7, name: 'Suzuki Jimny 5-Door', category: 'car', kind: 'offroad_box', color: '#65a30d', accent: '#18181b', length: 3.98, speedMult: 0.92 },
  { id: 8, name: 'BMW M4 Competition', category: 'car', kind: 'sports', color: '#0284c7', accent: '#0f172a', length: 4.79, speedMult: 1.2 },
  { id: 9, name: 'Mercedes-Benz S-Class', category: 'car', kind: 'luxury_sedan', color: '#111827', accent: '#cbd5e1', length: 5.18, speedMult: 1.06 },
  { id: 10, name: 'BYD Seal Performance', category: 'car', kind: 'ev_sedan', color: '#0f766e', accent: '#38bdf8', length: 4.8, speedMult: 1.14 },
  { id: 11, name: 'Ford Mustang GT (S650)', category: 'car', kind: 'muscle', color: '#1d4ed8', accent: '#f8fafc', length: 4.81, speedMult: 1.18 },
  { id: 12, name: 'Mitsubishi Pajero Sport', category: 'car', kind: 'suv', color: '#334155', accent: '#cbd5e1', length: 4.82, speedMult: 0.98 },

  // B. 12 Motorcycles
  { id: 13, name: 'Yamaha NMAX Turbo', category: 'moto', kind: 'moto_scooter', color: '#1e293b', accent: '#f59e0b', length: 2.05, speedMult: 1.04 },
  { id: 14, name: 'Yamaha YZF-R1M', category: 'moto', kind: 'moto_sport', color: '#2563eb', accent: '#e2e8f0', length: 2.1, speedMult: 1.2 },
  { id: 15, name: 'Honda PCX 160 ABS', category: 'moto', kind: 'moto_scooter', color: '#f1f5f9', accent: '#b45309', length: 2.0, speedMult: 1.0 },
  { id: 16, name: 'Honda Africa Twin', category: 'moto', kind: 'moto_adv', color: '#dc2626', accent: '#f8fafc', length: 2.28, speedMult: 1.08 },
  { id: 17, name: 'Kawasaki Z H2', category: 'moto', kind: 'moto_sport', color: '#16a34a', accent: '#111827', length: 2.08, speedMult: 1.18 },
  { id: 18, name: 'Kawasaki Ninja ZX-25R', category: 'moto', kind: 'moto_sport', color: '#22c55e', accent: '#0f172a', length: 2.02, speedMult: 1.14 },
  { id: 19, name: 'Vespa GTS 300', category: 'moto', kind: 'moto_vespa', color: '#0d9488', accent: '#e2e8f0', length: 1.98, speedMult: 0.95 },
  { id: 20, name: 'Ducati Panigale V4 S', category: 'moto', kind: 'moto_sport', color: '#b91c1c', accent: '#111827', length: 2.1, speedMult: 1.24 },
  { id: 21, name: 'BMW R 1300 GS', category: 'moto', kind: 'moto_adv', color: '#f8fafc', accent: '#1d4ed8', length: 2.25, speedMult: 1.1 },
  { id: 22, name: 'Harley Fat Boy 114', category: 'moto', kind: 'moto_cruiser', color: '#0f172a', accent: '#d4d4d8', length: 2.38, speedMult: 1.0 },
  { id: 23, name: 'Honda ADV 160', category: 'moto', kind: 'moto_scooter', color: '#78350f', accent: '#1f2937', length: 2.02, speedMult: 1.0 },
  { id: 24, name: 'ALVA Cervo EV', category: 'moto', kind: 'moto_ev', color: '#38bdf8', accent: '#0f172a', length: 1.98, speedMult: 1.05 },

  // C. 11 Trucks & Pickups
  { id: 25, name: 'Scania R 500 V8', category: 'truck', kind: 'truck_heavy', color: '#1d4ed8', accent: '#f8fafc', length: 7.4, speedMult: 0.84 },
  { id: 26, name: 'Volvo FH16 Aero', category: 'truck', kind: 'truck_aero', color: '#0f172a', accent: '#38bdf8', length: 7.5, speedMult: 0.86 },
  { id: 27, name: 'Mercedes-Benz Actros 2651', category: 'truck', kind: 'truck_dump', color: '#f59e0b', accent: '#1e293b', length: 7.1, speedMult: 0.8 },
  { id: 28, name: 'Mitsubishi Fuso Canter', category: 'truck', kind: 'truck_canter', color: '#eab308', accent: '#1e293b', length: 5.8, speedMult: 0.88 },
  { id: 29, name: 'Isuzu Elf NMR 81', category: 'truck', kind: 'truck_box', color: '#f8fafc', accent: '#0284c7', length: 6.0, speedMult: 0.88 },
  { id: 30, name: 'Hino 500 Wingbox', category: 'truck', kind: 'truck_wingbox', color: '#16a34a', accent: '#f8fafc', length: 7.6, speedMult: 0.82 },
  { id: 31, name: 'Tesla Semi EV', category: 'truck', kind: 'truck_ev', color: '#e2e8f0', accent: '#0f172a', length: 7.3, speedMult: 0.94 },
  { id: 32, name: 'Toyota Hilux GR Sport', category: 'truck', kind: 'pickup', color: '#dc2626', accent: '#111827', length: 5.25, speedMult: 1.02 },
  { id: 33, name: 'Ford F-150 Raptor R', category: 'truck', kind: 'pickup', color: '#ea580c', accent: '#0f172a', length: 5.55, speedMult: 1.06 },
  { id: 34, name: 'UD Trucks Quester', category: 'truck', kind: 'truck_box', color: '#334155', accent: '#cbd5e1', length: 7.2, speedMult: 0.82 },
  { id: 35, name: 'MAN TGS 6x6 Expedition', category: 'truck', kind: 'truck_6x6', color: '#4d7c0f', accent: '#1c1917', length: 6.9, speedMult: 0.85 },
];

/** Create a colorful pop-art anime-inspired full wrap texture for the Itasha bus. */
export function createItashaWrapTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, cv.width, cv.height);
  grad.addColorStop(0, '#ff4d94');
  grad.addColorStop(0.5, '#a855f7');
  grad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cv.width, cv.height);

  // Diagonal racing stripes
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let x = -120; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x - 56, 256);
    ctx.lineTo(x - 84, 256);
    ctx.closePath();
    ctx.fill();
  }
  // Pop-art starburst & geometric ribbon emblem
  const drawStar = (cx: number, cy: number, rOut: number, rIn: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? rOut : rIn;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawStar(105, 85, 34, 15, '#fde047');
  drawStar(400, 175, 40, 17, '#ffffff');
  drawStar(256, 70, 22, 10, '#f472b6');

  // Stylized mascot silhouette emblem (original geometric circle/cat-ears badge)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(256, 150, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(212, 118);
  ctx.lineTo(222, 74);
  ctx.lineTo(246, 104);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(300, 118);
  ctx.lineTo(290, 74);
  ctx.lineTo(266, 104);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.arc(236, 146, 9, 0, Math.PI * 2);
  ctx.arc(276, 146, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RIAU POP EXPRESS', 256, 232);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export interface BuildingMaterials {
  facades: THREE.Material[];
  roofTerracotta: THREE.Material;
  roofGreen: THREE.Material;
  plinth: THREE.Material;
  parapet: THREE.Material;
  glass: THREE.Material;
  darkSteel: THREE.Material;
  concrete: THREE.Material;
  solar: THREE.Material;
  greenery: THREE.Material;
}

/** Build one of the 15 original geometric building models from the architecture catalog. */
export function buildCatalogBuilding(
  modelIdx: number,
  w: number,
  h: number,
  d: number,
  mats: BuildingMaterials,
): THREE.Group {
  const g = new THREE.Group();
  const m = ((modelIdx % 15) + 15) % 15;
  const facade = mats.facades[m % mats.facades.length];

  // Deep concrete plinth anchored safely into terrain
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 4.8, d + 0.8), mats.plinth);
  plinth.position.y = -1.9;
  g.add(plinth);

  const baseY = 0.5;
  switch (m) {
    case 0: {
      // 01 Menara Kubus Bertumpuk (Stacked Offset Cubes)
      const tiers = 4;
      const th = h / tiers;
      for (let t = 0; t < tiers; t++) {
        const bw = w * (t % 2 === 0 ? 0.96 : 0.78);
        const bd = d * (t % 2 === 0 ? 0.88 : 0.96);
        const box = new THREE.Mesh(new THREE.BoxGeometry(bw, th - 0.12, bd), t % 2 === 0 ? facade : mats.glass);
        box.position.set((t % 2 === 0 ? -1 : 1) * w * 0.1, baseY + th * (t + 0.5), 0);
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);
      }
      break;
    }
    case 1: {
      // 02 Gedung Prisma Segitiga (Triangular Prism Tower)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.16, w * 0.62, h + 3.2, 3), mats.glass);
      tower.position.y = baseY + (h + 3.2) * 0.5;
      tower.castShadow = true;
      g.add(tower);
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.19, w * 0.65, 0.9, 3), mats.darkSteel);
      rib.position.y = baseY + h * 0.45;
      g.add(rib);
      break;
    }
    case 2: {
      // 03 Menara Bilah Vertikal (Vertical Fin Tower)
      const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h, d * 0.9), facade);
      core.position.y = baseY + h * 0.5;
      core.castShadow = true;
      g.add(core);
      for (let x = -w * 0.44; x <= w * 0.44; x += w * 0.22) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, h + 0.6, d * 0.98), mats.darkSteel);
        fin.position.set(x, baseY + h * 0.5 + 0.3, 0);
        g.add(fin);
      }
      break;
    }
    case 3: {
      // 04 Gedung Teras Berundak (Stepped Terrace Building)
      const steps = 4;
      const sh = h / steps;
      for (let s = 0; s < steps; s++) {
        const k = 1 - s * 0.18;
        const tier = new THREE.Mesh(new THREE.BoxGeometry(w * k, sh, d * k), s % 2 === 0 ? mats.concrete : mats.glass);
        tier.position.set(0, baseY + sh * (s + 0.5), s * 0.45);
        tier.castShadow = true;
        g.add(tier);
        const greenStrip = new THREE.Mesh(new THREE.BoxGeometry(w * k + 0.15, 0.32, d * k + 0.15), mats.greenery);
        greenStrip.position.set(0, baseY + sh * (s + 1) - 0.1, s * 0.45);
        g.add(greenStrip);
      }
      break;
    }
    case 4: {
      // 05 Menara Silinder Beralur (Fluted Cylinder Office)
      const rad = Math.min(w, d) * 0.46;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.03, h, 14), mats.glass);
      cyl.position.y = baseY + h * 0.5;
      cyl.castShadow = true;
      g.add(cyl);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, h + 0.4, 0.42), mats.concrete);
        rib.position.set(Math.cos(a) * rad, baseY + h * 0.5, Math.sin(a) * rad);
        rib.rotation.y = -a;
        g.add(rib);
      }
      break;
    }
    case 5: {
      // 06 Menara Puntir Halus (Soft Twisted Tower)
      const floors = 6;
      const fh = h / floors;
      for (let f = 0; f < floors; f++) {
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.78, fh - 0.1, d * 0.78),
          f % 2 === 0 ? mats.glass : mats.parapet,
        );
        slab.position.y = baseY + fh * (f + 0.5);
        slab.rotation.y = f * 0.14;
        slab.castShadow = true;
        g.add(slab);
      }
      break;
    }
    case 6: {
      // 07 Gedung Kulit Anyaman (Woven Diagrid Facade)
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h, d * 0.92), mats.glass);
      body.position.y = baseY + h * 0.5;
      body.castShadow = true;
      g.add(body);
      for (const zSide of [-d * 0.47, d * 0.47]) {
        for (const tilt of [0.55, -0.55]) {
          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.35, h * 1.15, 0.25), mats.darkSteel);
          diag.position.set(0, baseY + h * 0.5, zSide);
          diag.rotation.z = tilt;
          g.add(diag);
        }
      }
      break;
    }
    case 7: {
      // 08 Menara Kelopak Bunga (Petal-Shaped Pavilion)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.34, w * 0.42, h * 0.62, 10), mats.concrete);
      base.position.y = baseY + h * 0.31;
      g.add(base);
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, h * 0.55, 0.55), mats.parapet);
        petal.position.set(Math.cos(a) * w * 0.26, baseY + h * 0.72, Math.sin(a) * w * 0.26);
        petal.rotation.y = -a + Math.PI / 2;
        petal.rotation.x = 0.42;
        g.add(petal);
      }
      break;
    }
    case 8: {
      // 09 Gedung Berlubang Tengah (Central Void Atrium)
      const pW = w * 0.28;
      const topH = h * 0.25;
      const botH = h * 0.22;
      const midH = h - topH - botH;
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, botH, d * 0.86), mats.concrete);
      bottom.position.y = baseY + botH * 0.5;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, topH, d * 0.86), mats.concrete);
      top.position.y = baseY + h - topH * 0.5;
      const colL = new THREE.Mesh(new THREE.BoxGeometry(pW, midH, d * 0.84), facade);
      colL.position.set(-w * 0.5 + pW * 0.5, baseY + botH + midH * 0.5, 0);
      const colR = colL.clone();
      colR.position.x = w * 0.5 - pW * 0.5;
      const garden = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.5, d * 0.7), mats.greenery);
      garden.position.y = baseY + botH + 0.25;
      g.add(bottom, top, colL, colR, garden);
      break;
    }
    case 9: {
      // 10 Gedung Gelombang Horizontal (Horizontal Wave Facade)
      const rings = 5;
      const rh = h / rings;
      for (let r = 0; r < rings; r++) {
        const wave = 1 + Math.sin(r * 1.45) * 0.14;
        const deck = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46 * wave, w * 0.45 * wave, rh * 0.35, 16), mats.parapet);
        deck.position.y = baseY + rh * (r + 0.82);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.4, w * 0.4, rh, 14), mats.glass);
        core.position.y = baseY + rh * (r + 0.5);
        g.add(core, deck);
      }
      break;
    }
    case 10: {
      // 11 Menara Heksagonal Sarang Lebah (Hexagonal Modular Building)
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.44, h * 0.54, 6), mats.darkSteel);
      bot.position.y = baseY + h * 0.27;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.5, h * 0.52, 6), mats.glass);
      top.position.y = baseY + h * 0.76;
      top.rotation.y = Math.PI / 6;
      g.add(bot, top);
      break;
    }
    case 11: {
      // 12 Gedung Jembatan Penghubung (Twin Bridge Tower)
      const tw = w * 0.36;
      const tL = new THREE.Mesh(new THREE.BoxGeometry(tw, h + 1.8, d * 0.84), facade);
      tL.position.set(-w * 0.3, baseY + (h + 1.8) * 0.5, 0);
      tL.castShadow = true;
      const tR = tL.clone();
      tR.position.x = w * 0.3;
      const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 1.8, d * 0.46), mats.glass);
      bridge1.position.set(0, baseY + h * 0.48, 0);
      const bridge2 = bridge1.clone();
      bridge2.position.y = baseY + h * 0.82;
      g.add(tL, tR, bridge1, bridge2);
      break;
    }
    case 12: {
      // 13 Gedung Kantilever Melayang (Asymmetric Cantilever Office)
      const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.38, h, d * 0.82), mats.concrete);
      core.position.set(-w * 0.28, baseY + h * 0.5, 0);
      core.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.38, d * 0.86), mats.glass);
      head.position.set(w * 0.04, baseY + h * 0.82, 0);
      head.castShadow = true;
      g.add(core, head);
      break;
    }
    case 13: {
      // 14 Menara Panel Surya Miring (Angled Solar Facade)
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h, d * 0.84), mats.darkSteel);
      body.position.y = baseY + h * 0.5;
      body.castShadow = true;
      g.add(body);
      for (let s = 0; s < 4; s++) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.22, 0.36), mats.solar);
        panel.position.set(0, baseY + h * (0.2 + s * 0.22), d * 0.45);
        panel.rotation.x = -0.3;
        g.add(panel);
      }
      break;
    }
    default: {
      // 15 Gedung Brutalis Modern & Hijau (Neo-Brutalist Eco Block)
      const block = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h, d * 0.9), mats.concrete);
      block.position.y = baseY + h * 0.5;
      block.castShadow = true;
      g.add(block);
      for (const sx of [-w * 0.24, w * 0.24]) {
        for (let r = 0; r < 2; r++) {
          const planter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, h * 0.22, 0.65), mats.greenery);
          planter.position.set(sx, baseY + h * (0.32 + r * 0.38), d * 0.45);
          g.add(planter);
        }
      }
      break;
    }
  }
  return g;
}

export interface BuiltNpcPerson {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  color: number;
  skin: number;
}

interface NpcArchetypeStyle {
  shirt: number;
  pants: number;
  accent: number;
  hat?: 'witch' | 'chef' | 'straw' | 'bandana' | 'flatcap' | 'helm' | 'feather';
  prop?: 'staff' | 'clipboard' | 'backpack' | 'hammer' | 'book' | 'spear' | 'spoon' | 'lute' | 'wrench' | 'potion' | 'flowers' | 'net' | 'broom' | 'mailbag' | 'tray';
  glasses?: boolean;
  apron?: boolean;
}

const NPC_ARCHETYPES: NpcArchetypeStyle[] = [
  { shirt: 0x7c5c3e, pants: 0x3b2f2f, accent: 0xd6c7b2, prop: 'staff' }, // 01 Herbalis
  { shirt: 0x1d4ed8, pants: 0x1e293b, accent: 0xffffff, apron: true, prop: 'clipboard' }, // 02 Resepsionis
  { shirt: 0xd6c7a9, pants: 0x57534e, accent: 0x92400e, prop: 'backpack' }, // 03 Petualang
  { shirt: 0x451a03, pants: 0x292524, accent: 0x78350f, apron: true, prop: 'hammer' }, // 04 Pandai Besi
  { shirt: 0x166534, pants: 0x1e293b, accent: 0xf8fafc, glasses: true, prop: 'book' }, // 05 Pustakawan
  { shirt: 0x94a3b8, pants: 0x1e3a8a, accent: 0xeab308, hat: 'helm', prop: 'spear' }, // 06 Penjaga Kota
  { shirt: 0xdc2626, pants: 0x18181b, accent: 0xffffff, hat: 'chef', apron: true, prop: 'spoon' }, // 07 Koki
  { shirt: 0x15803d, pants: 0x713f12, accent: 0x84cc16, hat: 'feather', prop: 'lute' }, // 08 Penyair
  { shirt: 0x92400e, pants: 0x78350f, accent: 0xf8fafc, prop: 'wrench' }, // 09 Mekanik
  { shirt: 0x581c87, pants: 0x3b0764, accent: 0x38bdf8, hat: 'witch', prop: 'potion' }, // 10 Alkemis
  { shirt: 0x65a30d, pants: 0x4d7c0f, accent: 0xfef3c7, hat: 'straw', apron: true, prop: 'flowers' }, // 11 Pedagang Bunga
  { shirt: 0x1e40af, pants: 0x334155, accent: 0xdc2626, hat: 'bandana', prop: 'net' }, // 12 Nelayan
  { shirt: 0xf8fafc, pants: 0xdc2626, accent: 0xef4444, prop: 'broom' }, // 13 Gadis Kuil
  { shirt: 0xe7e5e4, pants: 0x57534e, accent: 0x78350f, hat: 'flatcap', prop: 'mailbag' }, // 14 Kurir
  { shirt: 0x78350f, pants: 0x451a03, accent: 0xfef3c7, apron: true, prop: 'tray' }, // 15 Pemilik Kedai
];

const NPC_SKINS = [0xe8be9e, 0xc6865e, 0xf3d2b8];

/** Build one of the 15 original stylized NPC character archetypes. */
export function buildCatalogNpc(idx: number, homeX: number, homeZ: number): BuiltNpcPerson {
  const style = NPC_ARCHETYPES[((idx % NPC_ARCHETYPES.length) + NPC_ARCHETYPES.length) % NPC_ARCHETYPES.length];
  const skin = NPC_SKINS[idx % NPC_SKINS.length];
  const g = new THREE.Group();

  const pantMat = new THREE.MeshStandardMaterial({ color: style.pants, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: style.shirt, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: style.accent, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: idx % 5 === 0 ? '#52525b' : '#18181b', roughness: 0.78 });

  const legGeo = new THREE.CapsuleGeometry(0.085, 0.48, 4, 8);
  const makeLeg = (sx: number) => {
    const lg = new THREE.Group();
    lg.position.set(sx, 0.74, 0);
    const ll = new THREE.Mesh(legGeo, pantMat);
    ll.position.y = -0.34;
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), shoeMat);
    sh.position.set(0, -0.68, 0.04);
    lg.add(ll, sh);
    return lg;
  };
  const legL = makeLeg(-0.11);
  const legR = makeLeg(0.11);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.34, 5, 10), shirtMat);
  torso.scale.set(1.15, 1, 0.72);
  torso.position.y = 1.07;
  g.add(legL, legR, torso);

  if (style.apron) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.06), accentMat);
    apron.position.set(0, 0.86, 0.14);
    g.add(apron);
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
  head.position.y = 1.6;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.184, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.set(0, 1.615, -0.015);
  g.add(head, hair);

  if (style.glasses) {
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.04), new THREE.MeshBasicMaterial({ color: '#0f172a' }));
    gl.position.set(0, 1.61, 0.16);
    g.add(gl);
  }

  // Distinct headgear per archetype
  if (style.hat === 'chef') {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.24, 10), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    hat.position.y = 1.82;
    g.add(hat);
  } else if (style.hat === 'straw') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 12), new THREE.MeshStandardMaterial({ color: '#eab308' }));
    brim.position.y = 1.74;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.14, 10), new THREE.MeshStandardMaterial({ color: '#facc15' }));
    crown.position.y = 1.81;
    g.add(brim, crown);
  } else if (style.hat === 'witch') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), shirtMat);
    brim.position.y = 1.74;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 10), shirtMat);
    cone.position.y = 1.94;
    g.add(brim, cone);
  } else if (style.hat === 'helm') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), shirtMat);
    helm.position.y = 1.64;
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.22), accentMat);
    plume.position.y = 1.84;
    g.add(helm, plume);
  } else if (style.hat === 'flatcap') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.09, 10), accentMat);
    cap.position.set(0, 1.74, 0.03);
    g.add(cap);
  } else if (style.hat === 'bandana') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.035, 6, 12), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.68;
    g.add(band);
  } else if (style.hat === 'feather') {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.22, 8), shirtMat);
    cap.position.y = 1.8;
    const fth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.08), accentMat);
    fth.position.set(0.15, 1.84, 0);
    fth.rotation.z = -0.35;
    g.add(cap, fth);
  }

  // Distinct signature props
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
  if (style.prop === 'staff' || style.prop === 'spear' || style.prop === 'broom') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 6), woodMat);
    stick.position.set(0.28, 0.86, 0.1);
    g.add(stick);
    if (style.prop === 'spear') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8 }));
      tip.position.set(0.28, 1.72, 0.1);
      g.add(tip);
    } else if (style.prop === 'broom') {
      const headB = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 8), new THREE.MeshStandardMaterial({ color: '#ca8a04' }));
      headB.position.set(0.28, 0.18, 0.1);
      g.add(headB);
    }
  } else if (style.prop === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), accentMat);
    pack.position.set(0, 1.12, -0.2);
    g.add(pack);
  } else if (style.prop === 'mailbag') {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.16), accentMat);
    bag.position.set(0.24, 0.86, 0.02);
    g.add(bag);
  } else if (style.prop === 'flowers') {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.16, 8), woodMat);
    basket.position.set(0.24, 0.9, 0.12);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: '#f472b6' }));
    bloom.position.set(0.24, 1.0, 0.12);
    g.add(basket, bloom);
  } else if (style.prop === 'potion') {
    const bottle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
    bottle.position.set(0.24, 0.98, 0.15);
    g.add(bottle);
  } else if (style.prop === 'book' || style.prop === 'clipboard') {
    const item = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.05), style.prop === 'book' ? accentMat : woodMat);
    item.position.set(0.16, 1.08, 0.2);
    g.add(item);
  } else if (style.prop === 'tray') {
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 10), woodMat);
    tray.position.set(0.22, 1.16, 0.18);
    g.add(tray);
  } else if (style.prop === 'hammer' || style.prop === 'wrench') {
    const tool = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7 }));
    tool.position.set(0.28, 1.1, 0.12);
    g.add(tool);
  }

  g.position.set(homeX, 0.14, homeZ);
  return { group: g, legL, legR, color: style.shirt, skin };
}
