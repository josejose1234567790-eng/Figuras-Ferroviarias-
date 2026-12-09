
// Animación: un tren sin fin de carros-tanque pasa sobre la junta; el modelo da la deflexión de cada pieza.
const DATA = __DATA__;
const MODEL = makeModel();
const stage = document.querySelector(".jd-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
// tema: el de la página anfitriona (data-theme en la raíz) o, si no hay, el del sistema
function applyTheme() {
  const root = document.documentElement.dataset.theme;
  const dark = root ? root === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.body.dataset.theme = dark ? "dark" : "light";
}
applyTheme();
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

const st = { ts: 1, ex: 80, kmh: 40, play: true, view: "iso", s: 18.237 - 7.5, t: 0 }; // empieza con un par de bogíes entrando
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- por vista: vectores de pantalla y referencias a los elementos vivos
function setup(name) {
  const P = DATA.views[name].P;
  const root = document.querySelector(`.jd-view[data-view="${name}"] .jd-live`);
  const o = iso([0, 0, 0], P);
  const ex = iso([1, 0, 0], P).map((v, i) => v - o[i]);
  const ez = iso([0, 0, 1], P).map((v, i) => v - o[i]);
  const U = (x, y, z) => iso([x, y, z], P)[0];
  const segs = DATA.views[name].segs.map((s, i) => ({ ...s, el: root.querySelector(`[data-sg="${i}"]`), u0: U(0, s.y, s.z), last: "" }));
  const sleepers = DATA.SLEEPERS.map((x, i) => ({ x, el: root.querySelector(`[data-sl="${i}"]`), last: "" }));
  const stones = DATA.views[name].stones.map((s, i) => ({ ...s, el: root.querySelector(`[data-st="${i}"]`), last: "" }));
  const axles = [0, 1, 2, 3].map((a) => ({ els: [...root.querySelectorAll(`[data-ax="${a}"]`)], marks: [...root.querySelectorAll(`[data-ax="${a}"] [data-wm]`)] }));
  const trucks = [0, 1].map((t) => ({ els: [...root.querySelectorAll(`[data-tk="${t}"]`)], u0: U(0, 0, DATA.ZA) }));
  return { P, ex, ez, segs, sleepers, stones, axles, trucks };
}
const V = { iso: setup("iso"), lateral: setup("lateral") };

// Transformación afín de una pieza armada en x local: se corre dx en x y se hunde z(x) lineal entre (xa, za) y (xb, zb).
// En pantalla la vertical es exacta y la dependencia en x se toma de la coordenada horizontal (pieza angosta en y).
function affine(v, u0, dx, xa, xb, za, zb) {
  const m = (zb - za) / (xb - xa || 1);
  const exu = v.ex[0] || 1e-6;
  const b = (v.ez[1] * m) / exu;
  const e = v.ex[0] * dx;
  const f = v.ex[1] * dx + v.ez[1] * (za + m * (dx - xa)) - b * u0;
  return `matrix(1 ${b.toFixed(5)} 0 1 ${e.toFixed(2)} ${f.toFixed(2)})`;
}
const set = (item, el, text) => {
  if (item.last !== text) {
    el.setAttribute("transform", text);
    item.last = text;
  }
};

// ---- un cuadro
function frame() {
  const v = V[st.view];
  const vel = st.kmh / 3.6;
  const sM = st.s; // posición del enganche de referencia (m)
  const axlesM = MODEL.axlesNear(sM, 14);
  const hits = MODEL.hits(sM, vel);
  const E = st.ex * DATA.U; // unidades del dibujo por metro de deflexión
  const W = (xU) => MODEL.rail(xU / DATA.U, axlesM, hits, vel).w * E; // hundimiento (unidades) en x (unidades)
  const z = (xU) => -W(xU);

  for (const sg of v.segs) {
    let za, zb;
    if (sg.kind === "plancha") {
      // la planchuela une las dos puntas: pasa de la curva de un riel a la del otro
      const blend = (x) => {
        const t = smooth(-9, 9, x);
        const a = z(Math.min(x, -0.3));
        const b = z(Math.max(x, 0.3));
        return a * (1 - t) + b * t;
      };
      za = blend(sg.a);
      zb = blend(sg.b);
    } else {
      // cada tramo toma la deflexión de su propio lado de la junta
      const side = (sg.a + sg.b) / 2 < 0 ? -1 : 1;
      const clampX = (x) => (side < 0 ? Math.min(x, -0.01) : Math.max(x, 0.01));
      za = z(clampX(sg.a));
      zb = z(clampX(sg.b));
    }
    set(sg, sg.el, affine(v, sg.u0, 0, sg.a, sg.b, za, zb));
  }
  const bounce = MODEL.bed(hits, vel) * MODEL.w0 * E * 0.35;
  for (const sl of v.sleepers) set(sl, sl.el, `translate(0 ${(v.ez[1] * z(sl.x)).toFixed(2)})`);
  for (const p of v.stones) {
    const near = Math.exp(-(((Math.abs(p.x) - 12) / 14) ** 2)) * (p.x > 0 ? 1 : 0.6);
    const d = bounce * near;
    const dx = p.jit[0] * d * 0.5;
    const dy = v.ez[1] * -d * (0.35 + p.jit[2] * 0.65) + p.jit[1] * d * 0.3;
    set(p, p.el, `translate(${(v.ex[0] * dx).toFixed(2)} ${dy.toFixed(2)})`);
  }

  // par de bogíes visible: el más cercano a la junta
  const n = Math.round(sM / MODEL.CAR);
  const xcM = sM - n * MODEL.CAR;
  const xc = xcM * DATA.U;
  const trucksX = [xc + DATA.END, xc - DATA.END];
  const axX = [trucksX[0] + DATA.AX, trucksX[0] - DATA.AX, trucksX[1] + DATA.AX, trucksX[1] - DATA.AX];
  // altura de cada eje: la rueda va sobre el riel en su propio punto
  const axZ = axX.map((x) => z(x === 0 ? 0.01 : x));
  const fade = (x) => smooth(DATA.XL + 30, DATA.XL - 40, Math.abs(x));
  const ang = (sM * DATA.U) / DATA.WR; // giro de la rueda (rad)
  v.axles.forEach((a, i) => {
    const x = axX[i];
    const tr = affine(v, 0, x, x - 1, x + 1, axZ[i], axZ[i]);
    const op = fade(x).toFixed(3);
    for (const el of a.els) {
      if (el.dataset.last !== tr) {
        el.setAttribute("transform", tr);
        el.dataset.last = tr;
      }
      el.style.opacity = op;
    }
    for (const mk of a.marks) {
      const y = +mk.dataset.y;
      const r0 = DATA.WR * 0.28;
      const r1 = DATA.WR * 0.86;
      const c = Math.cos(-ang);
      const s = Math.sin(-ang);
      const p0 = iso([r0 * c, y, DATA.ZA + r0 * s], v.P);
      const p1 = iso([r1 * c, y, DATA.ZA + r1 * s], v.P);
      mk.setAttribute("d", `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`);
    }
  });
  v.trucks.forEach((t, i) => {
    const za = axZ[i * 2 + 1];
    const zb = axZ[i * 2];
    const x = trucksX[i];
    const tr = affine(v, t.u0, x, x - DATA.AX, x + DATA.AX, za, zb);
    const op = fade(x).toFixed(3);
    for (const el of t.els) {
      if (el.dataset.last !== tr) {
        el.setAttribute("transform", tr);
        el.dataset.last = tr;
      }
      el.style.opacity = op;
    }
  });

  // lectura: la mayor deflexión real bajo una rueda dentro del tablero y la punta de la junta
  let wMax = 0;
  for (const x of axX) if (Math.abs(x) < DATA.XL) wMax = Math.max(wMax, W(x === 0 ? 0.01 : x) / E);
  const wJ = Math.max(W(-0.01), W(0.01)) / E;
  const f = (m) => (Math.abs(m) < 5e-6 ? 0 : m * 1000).toFixed(2).replace(".", ",");
  const ts = st.ts === 1 ? "1x" : `1/${Math.round(1 / st.ts)}`;
  readout.textContent = `×${st.ex} · ${st.kmh} km/h · ${ts} · bajo rueda ${f(wMax)} mm · junta ${f(wJ)} mm`;
}

// ---- reloj
let last = 0;
let raf = 0;
let visible = true;
function tick(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  if (st.play && !still.matches) st.s += (st.kmh / 3.6) * dt * st.ts;
  if (st.s > 1e6) st.s = 0;
  frame();
  raf = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => {
  if (!raf && visible) {
    last = 0;
    raf = requestAnimationFrame(tick);
  }
};
new IntersectionObserver((e) => {
  visible = e[e.length - 1].isIntersecting;
  if (visible) run();
}, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) {
  st.s = MODEL.CAR - MODEL.END - MODEL.AXLE + 0.4; // reducido: cuadro fijo con un eje justo pasando la junta
}

// ---- controles
const q = (s) => document.querySelector(s);
const press = (sel, on) => document.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", String(on(b))));
function setTs(t) {
  st.ts = t;
  press("[data-ts]", (b) => +b.dataset.ts === t);
  frame();
}
function setPlay(p) {
  st.play = p;
  q("[data-play]").textContent = p ? "Pausa" : "Reanudar";
  q("[data-play]").setAttribute("aria-pressed", String(!p));
}
function setView(name) {
  st.view = name;
  document.querySelectorAll(".jd-view").forEach((el) => (el.hidden = el.dataset.view !== name));
  press("[data-v]", (b) => b.dataset.v === name);
  for (const v of Object.values(V)) for (const list of [v.segs, v.sleepers, v.stones]) for (const it of list) it.last = "";
  frame();
}
function setEx(x) {
  st.ex = Math.round(x);
  q("[data-ex]").value = st.ex;
  q("[data-exo]").textContent = `×${st.ex}`;
  frame();
}
document.querySelectorAll("[data-ts]").forEach((b) => (b.onclick = () => setTs(+b.dataset.ts)));
q("[data-play]").onclick = () => setPlay(!st.play);
document.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
q("[data-ex]").oninput = (e) => setEx(+e.target.value);
q("[data-kmh]").oninput = (e) => {
  st.kmh = +e.target.value;
  q("[data-kmho]").textContent = `${st.kmh} km/h`;
  frame();
};
addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" && e.key !== " ") return;
  const key = e.key.toLowerCase();
  if (key === " ") {
    e.preventDefault();
    setPlay(!st.play);
  } else if ("12345".includes(key) && key.length === 1) setTs([0.0625, 0.125, 0.25, 0.5, 1][+key - 1]);
  else if (key === "v") setView(st.view === "iso" ? "lateral" : "iso");
  else if (key === "arrowup" || key === "+") setEx(Math.min(200, st.ex + 10));
  else if (key === "arrowdown" || key === "-") setEx(Math.max(1, st.ex - 10));
});
window.JD = { st, frame, setView, setTs, setEx, setPlay, MODEL, V, iso };
frame();
run();
