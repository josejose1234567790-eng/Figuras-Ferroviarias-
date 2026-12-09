// Deflexión de vía en una junta con planchuela — figura Anatomy.
// node junta-deflexion/build.mjs   escribe junta-deflexion.html en la raíz del repo
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../.claude/skills/anatomy/kit/iso-kit.mjs";
import * as G from "../.claude/skills/anatomy/kit/lathe.mjs";
import { kitScript } from "../.claude/skills/anatomy/scripts/inline-kit.mjs";
import { makeModel } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const M = makeModel();

// ---------------------------------------------------------------------------
// Medidas. Una unidad del mundo = 25 mm. x a lo largo de la vía (+x = sentido de marcha),
// y a lo ancho (+y = lado del lector), z hacia arriba desde la superficie del tablero.
const U = 40; // unidades por metro
const mm = (v) => v / 25;
const XL = 4.2 * U; // la vía del tablero llega a ±4.2 m de la junta
const BOARD = { x: -XL - 10, y: -104, w: 2 * XL + 20, d: 208, r: 8 };
const BOARD_H = 10;
const FOOT_H = 6;
const ZB = 16; // superficie del balasto (cresta) sobre el tablero
const SHOULDER = 62; // media anchura de la cresta
const TOE = 88; // media anchura al pie del talud
const SL = { w: mm(260), len: mm(2600), z0: ZB - 6, z1: ZB + 3 }; // durmiente monobloque de concreto
const PAD = 0.4;
const Z0 = SL.z1 + PAD; // patín del riel
const RAIL_H = mm(185.7);
const ZR = Z0 + RAIL_H; // cara de rodadura
const YR = mm(1435 / 2 + 37); // eje de cada riel
const GAP = mm(12) / 2; // medio hueco de dilatación
const SLEEPERS = [];
for (let i = -7; i <= 6; i++) SLEEPERS.push((0.3 + 0.6 * i) * U); // la junta queda suspendida entre dos durmientes
const WR = mm(914) / 2; // rueda de 36 in
const ZA = ZR + WR; // eje
const AX = M.AXLE * U;
const BACK = mm(1360) / 2; // cara interior de la rueda (trocha entre caras 1360 mm)
const WW = mm(140); // ancho de la rueda
const SF = 40; // plano medio del bastidor lateral del bogíe
const END = M.END * U;
const FP = mm(914) / 2; // media planchuela de 36 in, 6 tornillos
const BOLTS = [-362, -210, -57, 57, 210, 362].map(mm);

// Perfil del riel 136RE en mm (y, z) partido en tres piezas convexas: patín, alma, hongo.
const P_FOOT = [[-76, 0], [76, 0], [76, 11], [10, 30], [-10, 30], [-76, 11]].map(([y, z]) => [mm(y), mm(z)]);
const P_WEB = [[-8.7, 29], [8.7, 29], [8.7, 133], [-8.7, 133]].map(([y, z]) => [mm(y), mm(z)]);
const P_HEAD = [[-15, 128], [15, 128], [37, 141], [37, 172], [29, 185.7], [-29, 185.7], [-37, 172], [-37, 141]].map(([y, z]) => [mm(y), mm(z)]);
// Planchuela (eclisa): barra entre el patín y el hongo, apoyada contra el alma.
const P_PLATE = (s) => [[9.5, 40], [31, 34], [35, 44], [35, 118], [29, 128], [9.5, 124]].map(([y, z]) => [s * mm(y), mm(z)]);

// ---------------------------------------------------------------------------
// Cámaras: isométrica general y lateral a ras de vía.
const W = 1280;
const FIT = [...k.boxCorners(BOARD, -BOARD_H - FOOT_H, 0), [-XL, 0, ZR + 50], [XL, 0, ZR + 50], [0, -60, ZR + 46], [0, 60, ZR + 46]];
const VIEWS = {
  iso: { P: k.fitProjection(FIT, W, 600, { pad: 20, azimuth: 58, elevation: 24 }), H: 600 },
  lateral: { P: k.fitProjection([[-3.6 * U, 30, ZB - 4], [3.6 * U, 30, ZB - 4], [-3.6 * U, 30, ZA + WR + 22], [3.6 * U, 30, ZA + WR + 22]], W, 380, { pad: 12, azimuth: 88, elevation: 3.5 }), H: 380 },
};

// ---------------------------------------------------------------------------
// Utilidades
function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const fx = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------------------
// Una vista completa: capa de fondo (estática) y capa viva (lo que se mueve).
function buildView(name) {
  const { P } = VIEWS[name];
  const at = (p) => k.iso(p, P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const Ln = (d, style) => k.lineSvg(d, style);
  const Dots = (pts, style) => k.dotsSvg(pts, style);
  const depth = (p) => k.depthOf(p, P);
  const alongX = (o) => G.frameOf(o, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const alongY = (o) => G.frameOf(o, [0, 1, 0], [1, 0, 0], [0, 0, 1]);
  const alongZ = (o) => G.frameOf(o, [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const box = (x0, x1, y0, y1, z0, z1) => G.prismOf(alongY([0, 0, 0]), [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, P);

  // ----- tablero, regla y placa
  const back = [];
  back.push(`<path class="iso-halo" d="${k.haloOf(BOARD, -BOARD_H - FOOT_H, BOARD_H, P)}"/>`);
  const feet = k.corners(BOARD, 26).sort((a, b) => depth([a[0], a[1], 0]) - depth([b[0], b[1], 0]));
  for (const [x, y] of feet) {
    back.push(S(k.cylinder(x, y, 8, -BOARD_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    back.push(S(k.cylinder(x, y, 6, -BOARD_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  const groove = k.insetPlan(BOARD, 4);
  back.push(S(k.slabOf(BOARD, -BOARD_H, BOARD_H, P, 8, 1.2), { tone: "lo", inner: Ln(k.sideSeam(BOARD, -BOARD_H / 2, P), { tone: "faint" }) }));
  back.push(Ln(k.planOutline(groove, 0, P), { tone: "faint" }));
  back.push(Dots(k.corners(BOARD, 9).map(([x, y]) => at([x, y, 0])), { size: 0.55, tone: "mid" }));
  // regla en el borde cercano: marcas cada 10 cm, mayores cada metro, cero en la junta
  const RY = BOARD.y + BOARD.d - 11;
  back.push(S(k.slabOf({ x: -XL, y: RY, w: 2 * XL, d: 6, r: 0.8 }, 0, 0.6, P, 4, 0.2), { tone: "mid", crease: "none" }));
  const ticks = k.topTicks(-XL, XL, 4, 10, RY + 0.2, 0.6, [2, 6.4], P);
  back.push(Ln(ticks.minor, { tone: "lo" }), Ln(ticks.major, { tone: "mid" }), Ln(k.lineOnTop([0, RY], [0, RY + 6], 0.6, P), { tone: "hi" }));
  // marcas de 3.5 m centradas en la junta (largo de una depresión)
  back.push(Dots([at([-1.75 * U, RY + 5, 0.6]), at([1.75 * U, RY + 5, 0.6])], { size: 0.7, tone: "hi" }));
  // placa de identificación con tres renglones
  const LP = { x: BOARD.x + 12, y: BOARD.y + BOARD.d - 30, w: 40, d: 14, r: 1.2 };
  back.push(S(k.slabOf(LP, 0, 0.8, P, 6, 0.3), { tone: "mid", crease: "none" }));
  for (let i = 0; i < 3; i++) back.push(Ln(k.lineOnTop([LP.x + 4, LP.y + 4 + i * 3], [LP.x + 4 + (i === 2 ? 18 : 32), LP.y + 4 + i * 3], 0.8, P), { tone: "faint", free: true }));
  back.push(Dots(k.corners(LP, 1.8).map(([x, y]) => at([x, y, 0.8])), { size: 0.4, tone: "mid" }));

  // ----- terraplén de balasto
  back.push(S(G.prismOf(alongX([0, 0, 0]), [[-TOE, 0], [TOE, 0], [SHOULDER, ZB], [-SHOULDER, ZB]], -XL, XL, P), { tone: "lo", crease: "none" }));

  // ----- piedras sueltas (cara superior de cada piedra, en orden de profundidad)
  const R = rng(1435);
  const stones = [];
  const inSleeper = (x, y) => Math.abs(y) < SL.len / 2 + 0.6 && SLEEPERS.some((s) => Math.abs(x - s) < SL.w / 2 + 0.6);
  const surfZ = (y) => (Math.abs(y) <= SHOULDER ? ZB : ZB * (1 - (Math.abs(y) - SHOULDER) / (TOE - SHOULDER)));
  const CELL = 2.5;
  for (let gx = -XL + 1; gx < XL - 1; gx += CELL) {
    for (let gy = -TOE + 2; gy < TOE - 1; gy += CELL) {
      const x = gx + R() * CELL;
      const y = gy + R() * CELL;
      if (Math.abs(x) > XL - 1) continue;
      if (y < -SHOULDER - 2 && name === "iso") continue; // talud lejano: no se ve
      if (name === "lateral" && (y < 10 || Math.abs(x) > 3.75 * U)) continue; // a ras de vía sólo se ve la mitad cercana
      if (inSleeper(x, y)) continue;
      const r = 0.95 + R() * 0.6;
      const n = 5 + Math.floor(R() * 3);
      const rot = R() * Math.PI * 2;
      const z = surfZ(y) + 0.25 + R() * 0.7;
      const slope = Math.abs(y) > SHOULDER ? -Math.sign(y) * (ZB / (TOE - SHOULDER)) : 0;
      const ring = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2 + (R() - 0.5) * 0.7;
        const rr = r * (0.7 + R() * 0.45);
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr * 0.85;
        ring.push([px, py, z + slope * (py - y) + (R() - 0.5) * 0.3]);
      }
      // junto a los durmientes de la junta las piedras se mueven: van en la capa viva
      const live = Math.abs(y) < SL.len / 2 + 2 && Math.abs(x) < SLEEPERS[7] + SL.w / 2 + 7;
      stones.push({ x, y, z, ring, tone: 1 + Math.floor(R() * 3), live, jit: [R() - 0.5, R() - 0.5, R()] });
    }
  }
  stones.sort((a, b) => depth([a.x, a.y, a.z]) - depth([b.x, b.y, b.z]));
  const stoneSvg = (s) => {
    const pts = s.ring.map(at);
    const sh = s.ring.map(([x, y, z]) => at([x, y, z - 0.9]));
    const d = k.pathOf(hull([...pts, ...sh]), true);
    return `<path class="bl-side" d="${d}"/><path class="bl-top" data-t="${s.tone}" d="${k.pathOf(pts, true)}"/>`;
  };
  back.push(`<g class="bl">${stones.filter((s) => !s.live).map(stoneSvg).join("")}</g>`);
  const liveStones = stones.filter((s) => s.live).map((s, i) => ({ svg: `<g data-st="${i}">${stoneSvg(s)}</g>`, x: s.x, jit: s.jit }));

  // ----- capa viva
  const live = [];
  live.push(`<g class="bl">${liveStones.map((s) => s.svg).join("")}</g>`);

  // durmientes con asientos, cojinetes y grapas elásticas; cada uno recortado sobre el balasto
  const defs = [];
  const sleeperOrder = SLEEPERS.map((x, i) => ({ x, i })).sort((a, b) => depth([a.x, 0, 0]) - depth([b.x, 0, 0]));
  for (const { x, i } of sleeperOrder) {
    const plan = { x: x - SL.w / 2, y: -SL.len / 2, w: SL.w, d: SL.len, r: 1.2 };
    const out = [];
    out.push(S(k.slabOf(plan, SL.z0, SL.z1 - SL.z0, P, 6, 0.7), { tone: "mid", inner: Ln(k.planOutline(k.insetPlan(plan, 1.6), SL.z1, P), { tone: "faint" }) }));
    for (const yr of [-YR, YR]) {
      out.push(S(k.slabOf({ x: x - 3.3, y: yr - 3.5, w: 6.6, d: 7, r: 0.4 }, SL.z1, PAD, P, 3), { tone: "lo", crease: "none" }));
      for (const sd of [-1, 1]) {
        const ys = yr + sd * (mm(76) + 1.1);
        out.push(S(box(x - 1.6, x + 1.6, ys - 0.8, ys + 0.8, SL.z1, SL.z1 + 2.2), { tone: "lo", crease: "faint" }));
        // grapa en "e": del hombro al patín
        const pts = [[x - 1.2, ys, SL.z1 + 2.0], [x - 1.4, ys - sd * 1.2, SL.z1 + 2.6], [x, ys - sd * 2.0, SL.z1 + 2.2], [x + 1.4, ys - sd * 1.2, SL.z1 + 2.6], [x + 1.2, ys - sd * 2.4, Z0 + 0.5]];
        out.push(Ln(k.pathOf(pts.map(at)), { tone: "hi" }), Dots([at(pts[4])], { size: 0.45, tone: "hi" }));
      }
    }
    // recorte: sólo lo que queda sobre las piedras
    const zc = ZB + 1.2;
    const corners = [];
    for (const [px, py] of [[plan.x - 0.8, plan.y - 0.8], [plan.x + plan.w + 0.8, plan.y - 0.8], [plan.x + plan.w + 0.8, plan.y + plan.d + 0.8], [plan.x - 0.8, plan.y + plan.d + 0.8]])
      for (const pz of [zc, ZR + 40]) corners.push(at([px, py, pz]));
    defs.push(`<clipPath id="cl-${name}-${i}"><path d="${k.pathOf(hull(corners), true)}"/></clipPath>`);
    live.push(`<g clip-path="url(#cl-${name}-${i})"><g data-sl="${i}">${out.join("")}</g></g>`);
  }

  // rieles en tramos cortos; planchuelas en tramos con sus tuercas
  const seams = (side) => {
    const xs = side < 0 ? [-XL] : [GAP];
    if (side < 0) {
      for (let x = -XL + 12; x < -GAP - 6; x += 12) xs.push(x);
      xs.push(-GAP);
    } else {
      for (let x = 12; x < XL - 6; x += 12) xs.push(x);
      xs.push(XL);
    }
    const out = [];
    for (let i = 0; i < xs.length - 1; i++) out.push([xs[i], xs[i + 1]]);
    return out;
  };
  const segs = [];
  const railSvg = (yr) => {
    const F = alongX([0, yr, Z0]);
    const list = [...seams(-1), ...seams(1)].map(([a, b]) => ({ a, b, d: depth([(a + b) / 2, yr, Z0]) })).sort((p, q) => p.d - q.d);
    return list
      .map(({ a, b }) => {
        const id = segs.length;
        segs.push({ a, b, y: yr, z: Z0 + RAIL_H / 2, kind: "riel" });
        const end = a === -GAP || b === GAP;
        const head = S(G.prismOf(F, P_HEAD, a, b, P), { tone: "hi", lit: true, crease: end ? "faint" : "none" });
        return `<g data-sg="${id}">${S(G.prismOf(F, P_FOOT, a, b, P), { tone: "lo", crease: "none" })}${S(G.prismOf(F, P_WEB, a, b, P), { tone: "lo", crease: "none" })}${head}</g>`;
      })
      .join("");
  };
  const plateSvg = (yr, sd) => {
    const F = alongX([0, yr, Z0]);
    const xs = [-FP, -FP + 12.2, -FP + 24.4, 0, FP - 24.4, FP - 12.2, FP];
    const list = [];
    for (let i = 0; i < xs.length - 1; i++) list.push({ a: xs[i], b: xs[i + 1], d: depth([(xs[i] + xs[i + 1]) / 2, yr + sd * 1.2, Z0]) });
    list.sort((p, q) => p.d - q.d);
    return list
      .map(({ a, b }) => {
        const id = segs.length;
        segs.push({ a, b, y: yr + sd * 1, z: Z0 + mm(84), kind: "plancha" });
        let svg = S(G.prismOf(F, P_PLATE(sd), a, b, P), { tone: "mid", crease: "none" });
        // tuercas en la cara visible (la que da al lector)
        if (sd > 0)
          for (const bx of BOLTS.filter((v) => v > a && v <= b)) {
            const Fn = alongY([bx, yr + mm(35), Z0 + mm(84)]);
            svg += S(G.disc(0, 1.0, 0.9, Fn, P, { steps: 6 }), { tone: "mid", crease: "faint" }) + Dots([at([bx, yr + mm(35) + 1.5, Z0 + mm(84)])], { size: 0.35, tone: "hi" });
          }
        return `<g data-sg="${id}">${svg}</g>`;
      })
      .join("");
  };

  // ruedas: grupos por eje, lado lejano y lado cercano por separado
  const wheelHalf = (sd, which = "all") => {
    const F = alongY([0, 0, ZA]);
    const out = [];
    const face = sd * (BACK + WW);
    let parts = [
      [sd * (BACK + WW + 3.2), sd * (BACK + WW + 5.4), mm(160) / 2, "lo"], // tapa del rodamiento
      [sd * (BACK + WW), sd * (BACK + WW + 3.2), mm(240) / 2, "mid"], // adaptador
      [sd * (BACK + 1.2), face, WR, "mid"], // llanta (banda de rodadura)
      [sd * BACK, sd * (BACK + 1.2), WR + 1.1, "lo"], // pestaña
    ];
    if (which === "flange") parts = parts.slice(3);
    if (which === "outer") parts = parts.slice(0, 3);
    // de lejos a cerca respecto al lector (+y)
    const ordered = sd < 0 ? parts : [...parts].reverse();
    for (const [s0, s1, r, tone] of ordered) out.push(S(G.disc(Math.min(s0, s1), Math.max(s0, s1), r, F, P), { tone, crease: "faint" }));
    // marca de giro en la cara visible
    const yf = sd < 0 ? -BACK : face;
    if (which !== "flange") out.push(`<path class="iso-line" data-tone="hi" data-free="" data-wm="${sd}" data-y="${yf}" d=""/>`);
    if (sd < 0) out.push(S(G.disc(-BACK, BACK, mm(165) / 2, F, P), { tone: "lo", crease: "none" })); // eje
    return out.join("");
  };
  // bogíe: bastidores laterales, resortes y travesaño
  const sideFrame = (sd) => {
    const y0 = sd * SF - 1.6;
    const y1 = sd * SF + 1.6;
    const zr = ZR;
    const out = [];
    const pieces = [
      [[-AX - 6, zr + 12], [-AX + 6, zr + 12], [-AX + 6, zr + 27], [-AX - 6, zr + 27]],
      [[AX - 6, zr + 12], [AX + 6, zr + 12], [AX + 6, zr + 27], [AX - 6, zr + 27]],
      [[-AX - 2, zr + 26], [AX + 2, zr + 26], [AX - 2, zr + 31.5], [-AX + 2, zr + 31.5]],
      [[-AX + 6, zr + 12], [-14, zr + 6], [-14, zr + 11.5], [-AX + 6, zr + 17.5]],
      [[AX - 6, zr + 12], [AX - 6, zr + 17.5], [14, zr + 11.5], [14, zr + 6]],
      [[-14, zr + 6], [14, zr + 6], [14, zr + 11.5], [-14, zr + 11.5]],
      [[-14, zr + 11.5], [-10, zr + 11.5], [-10, zr + 26], [-14, zr + 26]],
      [[10, zr + 11.5], [14, zr + 11.5], [14, zr + 26], [10, zr + 26]],
    ];
    const springs = [];
    for (const sx of [-6, 0, 6]) {
      const F = alongZ([sx, sd * SF, zr + 11.5]);
      const inner = [2, 3.5, 5, 6.5].map((s) => G.arcOf(F, s, 2.4, P, { trim: 0.2 })).join("");
      springs.push(S(G.disc(0, 8.2, 2.4, F, P, { steps: 20 }), { tone: "lo", crease: "none", inner: Ln(inner, { tone: "faint" }) }));
    }
    const frame = pieces.map((poly) => S(G.prismOf(alongY([0, 0, 0]), poly, y0, y1, P), { tone: "mid", crease: "faint" })).join("");
    // los resortes quedan dentro de la ventana: el bastidor lejano se dibuja antes, el cercano después
    return sd < 0 ? frame + springs.join("") : springs.join("") + frame + Dots([at([-AX, y1, zr + 18]), at([AX, y1, zr + 18])], { size: 0.5, tone: "hi" });
  };
  const bolster = () => S(box(-6, 6, -SF + 1.6, SF - 1.6, ZR + 20, ZR + 27), { tone: "mid", crease: "faint" }) + S(G.disc(ZR + 27, ZR + 28.6, 5, alongZ([0, 0, 0]), P), { tone: "lo" });
  // extremo del carro: viga de tope, travesaño, plataforma, enganche y manguera de aire (e = lado del carro)
  const slab = (x0, x1, y0, y1, z0, z1, style, bevel = 0.5) => S(k.slabOf({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), d: Math.abs(y1 - y0), r: 0.6 }, z0, z1 - z0, P, 3, bevel), style);
  const rivets = (x0, x1, y, z, step = 3.2) => {
    const pts = [];
    for (let x = Math.min(x0, x1) + 1.5; x < Math.max(x0, x1) - 1; x += step) pts.push(at([x, y, z]));
    return Dots(pts, { size: 0.35, tone: "mid" });
  };
  // extremo del carro: travesaño del cuerpo, viga de tope, testero, plataforma y enganche (e = lado del carro)
  const carEnd = (e) => {
    const out = [];
    const xc = -e * END; // el grupo se arma con el bogíe en x = 0; el enganche queda a −e·END
    // travesaño del cuerpo con sus apoyos laterales sobre el travesaño del bogíe
    for (const yy of [-30, 30]) out.push(slab(-3, 3, yy - 3, yy + 3, ZR + 28.6, ZR + 31, { tone: "lo" }, 0.3));
    out.push(slab(-7, 7, -44, 44, ZR + 31, ZR + 37, { tone: "mid" }) + rivets(-6, 6, 44, ZR + 34, 3));
    // viga de tope (stub sill) del travesaño al testero
    out.push(slab(xc + e * 22, 5 * e, -6, 6, ZR + 31, ZR + 41, { tone: "mid" }) + rivets(xc + e * 22, 5 * e, 6, ZR + 38.5) + rivets(xc + e * 22, 5 * e, 6, ZR + 33.5));
    // testero (viga extrema) con el hueco del enganche
    out.push(slab(xc + e * 20, xc + e * 23, -52, 52, ZR + 29, ZR + 41, { tone: "mid" }));
    // plataforma de rejilla del extremo
    const p0 = Math.min(xc + e * 23, xc + e * 50);
    const p1 = Math.max(xc + e * 23, xc + e * 50);
    const slats = [];
    for (let y = -50; y <= 50.1; y += 4) slats.push(k.lineOnTop([p0, y], [p1, y], ZR + 42.4, P));
    out.push(S(k.slabOf({ x: p0, y: -54, w: p1 - p0, d: 108, r: 0.8 }, ZR + 41, 1.4, P, 4, 0.3), { tone: "lo", inner: Ln(slats.join(""), { tone: "faint" }) }));
    // enganche: vástago, cabeza y nudillo
    out.push(slab(xc + e * 20, xc + e * 3.5, -3, 3, ZR + 32.5, ZR + 37.5, { tone: "lo" }, 0.4));
    out.push(slab(xc + e * 3.6, xc + e * 0.1, -6, 4.5, ZR + 29.5, ZR + 40.5, { tone: "hi" }, 0.6));
    out.push(Dots([at([xc + e * 1.8, 4.5, ZR + 38.5]), at([xc + e * 1.8, 4.5, ZR + 31.5])], { size: 0.45, tone: "hi" }));
    // palanca de desenganche sobre el testero
    const lv = [at([xc + e * 21.5, -50, ZR + 41]), at([xc + e * 21.5, -50, ZR + 43.5]), at([xc + e * 21.5, -2, ZR + 43.5]), at([xc + e * 21.5, -2, ZR + 41])];
    out.push(Ln(k.pathOf(lv), { tone: "mid" }), Dots([lv[0], lv[3]], { size: 0.45, tone: "mid" }));
    // manguera de aire con su mano de acople, colgando hasta el enganche
    out.push(k.wireSvg(at([xc + e * 20, 18, ZR + 33]), at([xc + e * 0.8, 15, ZR + 21]), { via: [at([xc + e * 12, 18, ZR + 22]), at([xc + e * 4, 16, ZR + 19.5])], tone: "lo", size: 0.8 }));
    return out.join("");
  };

  // orden: bastidores lejanos, riel lejano, ruedas lejanas, travesaños, riel cercano, ruedas cercanas, bastidores cercanos, carros
  for (let t = 0; t < 2; t++) live.push(`<g data-tk="${t}" data-p="far">${sideFrame(-1)}</g>`);
  live.push(plateSvg(-YR, -1), railSvg(-YR), plateSvg(-YR, 1));
  for (let a = 0; a < 4; a++) live.push(`<g data-ax="${a}" data-p="far">${wheelHalf(-1)}</g>`);
  for (let t = 0; t < 2; t++) live.push(`<g data-tk="${t}" data-p="mid">${bolster()}</g>`);
  for (let a = 0; a < 4; a++) live.push(`<g data-ax="${a}" data-p="nearin">${wheelHalf(1, "flange")}</g>`);
  live.push(plateSvg(YR, -1), railSvg(YR), plateSvg(YR, 1));
  for (let a = 0; a < 4; a++) live.push(`<g data-ax="${a}" data-p="near">${wheelHalf(1, "outer")}</g>`);
  for (let t = 0; t < 2; t++) live.push(`<g data-tk="${t}" data-p="near">${sideFrame(1)}</g>`);
  for (let t = 0; t < 2; t++) live.push(`<g data-tk="${t}" data-p="car">${carEnd(t === 0 ? 1 : -1)}</g>`);

  const label =
    name === "iso"
      ? "Tramo de vía sobre un tablero: balasto en piedras sueltas, durmientes de concreto con grapas elásticas, dos rieles en tramos cortos unidos por una junta con planchuela y seis tornillos. Pasa un par de bogíes de carros-tanque y el riel se hunde bajo cada rueda; en la junta la punta que recibe la rueda baja de golpe y los durmientes rebotan."
      : "Vista lateral a ras de vía del mismo tramo: se ve la ola de deflexión del riel que avanza con las ruedas.";
  const svgBack = k.figureSvg({ width: W, height: VIEWS[name].H, label, body: back, className: `jd-back jd-${name}` });
  const svgLive = k.figureSvg({ width: W, height: VIEWS[name].H, label: "", body: [`<defs>${defs.join("")}</defs>`, ...live], className: `jd-live jd-${name}` });
  return { svgBack, svgLive, segs, stones: liveStones.map((s) => ({ x: s.x, jit: s.jit })) };
}

const views = Object.keys(VIEWS).map((name) => [name, buildView(name)]);

// ---------------------------------------------------------------------------
// Página
const DATA = {
  U,
  XL,
  YR,
  Z0,
  ZR,
  ZA,
  WR,
  AX,
  END,
  FP,
  SLEEPERS,
  views: Object.fromEntries(views.map(([name, v]) => [name, { P: VIEWS[name].P, segs: v.segs, stones: v.stones }])),
};
const modelSrc = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");
const live = readFileSync(join(HERE, "live.js"), "utf8").replace("__DATA__", JSON.stringify(DATA));

const CSS = `<style>
.jd-stage{position:relative}
.jd-stage .jd-live{position:absolute;inset:0}
.jd-stage .jd-back{will-change:transform}
.jd-stage svg.jd-lateral{overflow:hidden}
.jd-view[hidden]{display:none}
.bl-side{fill:var(--anatomy-shade-0);stroke:var(--anatomy-lo);stroke-width:.35;stroke-linejoin:round}
.iso[data-theme="light"] .bl-side{fill:#cfcfca}
.iso[data-theme="light"] .bl-top[data-t="1"]{fill:#dcdcd6}
.iso[data-theme="light"] .bl-top[data-t="2"]{fill:#e7e7e2}
.iso[data-theme="light"] .bl-top[data-t="3"]{fill:#f3f3ef}
.bl-top{stroke:none}
.bl-top[data-t="1"]{fill:var(--anatomy-shade-2)}
.bl-top[data-t="2"]{fill:var(--anatomy-shade-3)}
.bl-top[data-t="3"]{fill:var(--anatomy-top)}
.jd-bar{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;padding:12px 4px 2px;font:12px/1.3 var(--anatomy-mono);color:var(--anatomy-text)}
.jd-bar .jd-seg{display:inline-flex;border:1px solid var(--anatomy-faint);border-radius:6px;overflow:hidden}
.jd-bar button{font:inherit;color:var(--anatomy-text);background:transparent;border:0;padding:7px 10px;min-height:32px;cursor:pointer}
.jd-bar .jd-seg button+button{border-left:1px solid var(--anatomy-faint)}
.jd-bar button[aria-pressed="true"]{background:var(--anatomy-strong);color:var(--anatomy-card)}
.jd-bar label{display:inline-flex;align-items:center;gap:8px}
.jd-bar input[type=range]{width:130px;accent-color:var(--anatomy-strong)}
.jd-bar output{min-width:56px;color:var(--anatomy-strong)}
.jd-bar button:focus-visible,.jd-bar input:focus-visible,.jd-stage:focus-visible{outline:2px solid var(--anatomy-strong);outline-offset:2px}
@media (max-width:560px){.iso-plate-corner[data-corner="readout"]{white-space:normal;left:0;text-align:right;line-height:1.35}.iso-plate-corner[data-corner="hint"]{bottom:34px}.jd-bar input[type=range]{width:100px}}
</style>`;

const stageViews = views
  .map(([name, v]) => `<div class="jd-view" data-view="${name}"${name === "iso" ? "" : " hidden"}>${v.svgBack}${v.svgLive}</div>`)
  .join("");
const bar = `<div class="jd-bar" role="group" aria-label="Controles de la figura">
<span class="jd-seg" role="group" aria-label="Cámara lenta">${["1/16", "1/8", "1/4", "1/2", "1x"].map((t, i) => `<button type="button" data-ts="${[0.0625, 0.125, 0.25, 0.5, 1][i]}" aria-pressed="${i === 4}">${t}</button>`).join("")}</span>
<button type="button" data-play aria-pressed="false">Pausa</button>
<label>Exageración <input type="range" data-ex min="1" max="200" step="1" value="80"><output data-exo>×80</output></label>
<label>Tren <input type="range" data-kmh min="10" max="80" step="5" value="40"><output data-kmho>40 km/h</output></label>
<span class="jd-seg" role="group" aria-label="Vista">${[["iso", "Isométrica"], ["lateral", "A ras de vía"]].map(([v, t], i) => `<button type="button" data-v="${v}" aria-pressed="${i === 0}">${t}</button>`).join("")}</span>
</div>`;

const w0 = M.w0 * 1000;
const page =
  CSS +
  k.plateHtml({
    fig: "Fig 1",
    title: "Deflexión en una junta de riel",
    hint: "Espacio pausa · 1–5 cámara lenta · V vista",
    readout: "",
    keys: [
      { mark: "lit", label: "Cara de rodadura del riel: la ola de deflexión, exagerada" },
      { mark: "raised", label: "Junta: planchuelas de 36 in y seis tornillos; hueco de dilatación de 12 mm" },
      { mark: "edge", label: "Durmientes de concreto a 0.60 m sobre balasto en piedras sueltas" },
    ],
    caption: `El riel es una viga sobre cimentación elástica (Winkler): bajo cada rueda de 159 kN (carro de 286 000 lb cargado) se hunde ${w0.toFixed(2).replace(".", ",")} mm en una depresión de 3,5 m, con un levantamiento de ${(Math.exp(-Math.PI) * w0 * 1000).toFixed(0)} µm antes y después; EI del riel 136RE = 8,3 MN·m² y módulo de vía ajustado a ${(M.k / 1e6).toFixed(0)} MPa para esa longitud (en vía real suele ser 30–70 MPa y la depresión es más larga). Las depresiones de ruedas cercanas se suman. En la junta la planchuela sólo pasa el ${Math.round(M.RHO * 100)} % del momento: la punta que carga la rueda se hunde casi como un extremo libre (hasta 1,5 mm), y al cruzar el hueco la punta que la recibe baja de golpe, con un impacto amortiguado de unos 34 Hz; los dos durmientes que rodean la junta suspendida se hunden y rebotan a unos 11 Hz y las piedras de su alrededor se mueven. La amplitud del golpe crece con la velocidad. Los tanques de los carros se omiten para ver la vía; el hueco y los rebotes se ven mejor a 1/16.`,
    body: `<div class="jd-stage" tabindex="0" aria-label="Figura animada: tren pasando por una junta de riel">${stageViews}</div>${bar}`,
  });

const theme = process.argv.includes("--dark") ? "dark" : "light";
const out = join(HERE, "..", "junta-deflexion.html");
const SEARCH = "Figura técnica animada de un tramo de vía con una junta de riel con planchuela: balasto en piedras sueltas, durmientes de concreto y un par de bogíes de carros-tanque que pasan. El riel se hunde bajo cada rueda con la deflexión exagerada y la junta da un golpe visible. Tiene cámara lenta, control de exageración y una vista lateral a ras de vía; se parece a un modelo de banco de pruebas o a un dibujo isométrico de taller.";
const html = k
  .pageHtml({ title: "Deflexión en junta", theme, body: page, script: kitScript() + modelSrc + live, width: 1100 })
  .replace('<html lang="en">', '<html lang="es">')
  .replace("</title>", `</title><meta name="claude:search" content="${SEARCH}"><meta name="claude:viewport-fit-sides" content="cover">`);
writeFileSync(out, html);
console.log("escrito", out, `w0=${w0.toFixed(3)} mm  k=${(M.k / 1e6).toFixed(1)} MPa  piedras vivas iso=${views[0][1].stones.length}`);
