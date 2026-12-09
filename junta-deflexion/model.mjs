// Modelo de la deflexión de vía. No importa nada: lo usan la build (Node) y la página.
// Riel como viga sobre cimentación elástica (Winkler): w(ξ) = Pβ/2k · e^(−β|ξ|) (cos β|ξ| + sin β|ξ|).
// Unidades SI: metros, newtons, segundos.
export function makeModel() {
  const EI = 210e9 * 39.5e-6; // riel 136RE: E = 210 GPa, I = 39.5e6 mm⁴ → 8.3 MN·m²
  const HALF = 1.75; // la depresión bajo una rueda mide 3.5 m (primer cruce por cero a ±1.75 m)
  const beta = (3 * Math.PI) / (4 * HALF); // 1/m
  const k = 4 * EI * beta ** 4; // módulo de vía por riel que da esa longitud (N/m²)
  const P = 159e3; // carga por rueda: carro de 286 000 lb cargado ÷ 8 ruedas ≈ 159 kN
  const w0 = (P * beta) / (2 * k); // deflexión bajo una rueda sola, lejos de la junta
  const RHO = 0.45; // fracción del momento que pasa la planchuela de un riel al otro
  const BJ = 2.6; // 1/m, forma corta del golpe en la punta del riel
  const CAR = 18.237; // carro DOT-117 entre caras de tracción
  const TRUCK = 14.211; // entre centros de bogíes
  const AXLE = 1.778 / 2; // semidistancia entre ejes del bogíe
  const END = (CAR - TRUCK) / 2; // del centro del bogíe al enganche
  // ejes de un par de bogíes, medidos desde el enganche (+x = sentido de marcha)
  const AXLES = [END + AXLE, END - AXLE, -END + AXLE, -END - AXLE];

  const shape = (xi) => {
    const a = beta * Math.abs(xi);
    return Math.exp(-a) * (Math.cos(a) + Math.sin(a));
  };
  const G = (xi) => w0 * shape(xi);

  // Deflexión estática en x por una rueda en a, con la junta en x = 0.
  // Mismo lado: la viga trabaja casi como extremo libre (imagen en −a). Lado opuesto: sólo pasa ρ por la planchuela.
  function staticOne(x, a) {
    const sx = x < 0 ? -1 : 1;
    const sa = a < 0 ? -1 : 1;
    if (sx === sa) return G(x - a) + (1 - RHO) * G(x + a);
    return RHO * G(x - a);
  }

  // Golpe de cada rueda al cruzar el hueco: el riel que la recibe baja de golpe y rebota.
  const IMP = { f: 34, zeta: 0.28 }; // riel y planchuela
  const BED = { f: 11, zeta: 0.17 }; // durmientes de la junta sobre el balasto
  const pulse = (tau, { f, zeta }) => (tau < 0 ? 0 : Math.exp(-zeta * 2 * Math.PI * f * tau) * Math.sin(2 * Math.PI * f * tau));
  const local = (x) => {
    const a = BJ * Math.abs(x);
    return Math.exp(-a) * (Math.cos(a) + Math.sin(a));
  };
  // recibe la rueda el lado +x (sentido de marcha); el lado que la suelta rebota menos
  const sideWeight = (x) => (x >= 0 ? 1 : 0.35);
  const sleeperWeight = (x) => (x >= 0 ? 1 : 0.55) * Math.exp(-(((Math.abs(x) - 0.3) / 0.45) ** 2));

  // Golpes recientes: τ desde que cada eje cruzó la junta. s = posición del enganche de referencia.
  function hits(s, v) {
    const out = [];
    if (v <= 0) return out;
    const back = v * 1.2; // basta con los últimos 1.2 s
    for (const d of AXLES) {
      // el eje d cruza x = 0 cuando s = n·CAR − d
      const n1 = Math.floor((s + d) / CAR);
      for (let n = n1; n >= n1 - 3; n--) {
        const sc = n * CAR - d;
        const dist = s - sc;
        if (dist < 0) continue;
        if (dist > back) break;
        out.push(dist / v);
      }
    }
    return out;
  }
  const amp = (v) => 0.5 * w0 * Math.min(2.2, v / 11.11); // a 40 km/h el golpe añade media deflexión

  // Posiciones de los ejes cercanos (de todos los pares de bogíes a menos de `reach` de la junta).
  function axlesNear(s, reach = 14) {
    const out = [];
    const n0 = Math.round(s / CAR);
    for (let n = n0 - 2; n <= n0 + 2; n++) {
      const xc = s - n * CAR;
      for (const d of AXLES) {
        const a = xc + d;
        if (Math.abs(a) < reach) out.push(a);
      }
    }
    return out;
  }

  // Deflexión total del riel en x (positiva hacia abajo), y la parte dinámica por separado.
  function rail(x, axles, hitTimes, v) {
    let w = 0;
    for (const a of axles) w += staticOne(x, a);
    let dyn = 0;
    if (hitTimes.length) {
      const A = amp(v);
      for (const tau of hitTimes) dyn += A * (pulse(tau, IMP) * local(x) * sideWeight(x) + 0.6 * pulse(tau, BED) * sleeperWeight(x));
    }
    return { w: w + dyn, dyn };
  }
  // Rebote propio del durmiente de la junta y de las piedras bajo él (adimensional, ~ −1…1).
  function bed(hitTimes, v) {
    let b = 0;
    for (const tau of hitTimes) b += pulse(tau, BED);
    return b * Math.min(2.2, v / 11.11);
  }

  return { EI, HALF, beta, k, P, w0, RHO, CAR, TRUCK, AXLE, END, AXLES, staticOne, rail, bed, hits, axlesNear, amp, G };
}
