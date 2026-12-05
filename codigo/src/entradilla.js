// ÁGORA · Entradilla animada del logo (solo web del pasajero)
//
// Secuencia sobre fondo marrón #663F34 con el logo en beige:
//   1. las letras del logo 5 (ÁGORA en una línea) aparecen una a una, con un pequeño rebote;
//   2. la "O" se ensancha hasta el logo 6 y las letras se desplazan;
//   3. la "O" se alarga hasta el logo 4 (dos filas) mientras los colores se invierten desde la O
//      (fondo beige, letras marrones);
//   4. la "O" se estira a lo ancho y a lo alto (sin escalar el logo: el grosor y las esquinas no cambian)
//      empujando fuera de la pantalla a "AG" por la izquierda y a "RA" por la derecha, hasta que su
//      agujero ocupa toda la pantalla y deja ver la web.
//
// Las letras no son imágenes: sus trazados (codigo/src/logo-datos.js, generado desde web/marca/logo-*.svg)
// se interpolan número a número entre los tres logos, por eso la transformación es continua.
// Tocar la pantalla (o pulsar una tecla) salta la entradilla.
import { LOGO } from './logo-datos.js';

const NS = 'http://www.w3.org/2000/svg';
const MARRON = '#663F34';
const BEIGE = '#F2EBE7';

// Tiempos en milisegundos (se pueden retocar a gusto)
const RETRASO = 180;       // espera inicial, para que la página termine de pintarse
const POP_ENTRE = 110;     // desfase entre letra y letra
const POP_DUR = 560;       // duración de la aparición de cada letra
const ENTRADA = RETRASO + 4 * POP_ENTRE + POP_DUR;
const PAUSA_1 = 450;
const A_LOGO_6 = 900;
const PAUSA_2 = 380;
const A_LOGO_4 = 1300;
const PAUSA_3 = 450;
const ZOOM = 1500;
const FUNDIDO = 350;       // al repetirla tras la inactividad: tiempo en cubrir la pantalla

const T_A6 = ENTRADA + PAUSA_1;
const T_A4 = T_A6 + A_LOGO_6 + PAUSA_2;
const T_ZOOM = T_A4 + A_LOGO_4 + PAUSA_3;
const T_FIN = T_ZOOM + ZOOM;

// Letras de izquierda a derecha → piezas del logo (ver herramientas/logo-a-datos.mjs):
// 0 G · 1 R · 2 O · 3 A final · 4 y 5 A inicial (triángulo superior y cuerpo)
const LETRAS = [[4, 5], [0], [2], [1], [3]];
const PIEZA_O = 2;

// ---------------------------------------------------------------- utilidades
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mezcla = (a, b, t) => a + (b - a) * t;
const salidaAtras = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const entradaSalidaCubica = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const entradaSalidaAtras = (t) => {
  const c1 = 1.0, c2 = c1 * 1.525;
  return t < 0.5 ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2 : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
};
const r2 = (v) => Math.round(v * 100) / 100;
const NUM_POR_COMANDO = { M: 2, L: 2, C: 6, Z: 0 };
const contar = (cmds) => [...cmds].reduce((n, c) => n + NUM_POR_COMANDO[c], 0);

function trazado(cmds, nums, dx = 0, dy = 0) {
  let d = '', k = 0;
  for (const c of cmds) {
    d += c;
    for (let j = 0; j < NUM_POR_COMANDO[c]; j++, k++) d += (j ? ',' : '') + r2(nums[k] + (k % 2 ? dy : dx));
  }
  return d;
}
const mezclar = (a, b, t) => a.map((v, i) => mezcla(v, b[i], t));
const caja = (nums) => {
  const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
function el(tag, attrs = {}, padre) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (padre) padre.appendChild(e);
  return e;
}

// ---------------------------------------------------------------- geometría del logo
const TAM = LOGO.viewBox.map(v => [v[2], v[3]]);
const TRASL = TAM.map(([w, h]) => [-w / 2, -h / 2]); // centra cada logo en el origen
// El agujero de la O es su segundo subtrazado
const O = LOGO.piezas[PIEZA_O];
const I2 = O.cmds.indexOf('M', 1);
const AGUJERO_CMDS = O.cmds.slice(I2);
const AGUJERO_NUMS = O.nums.map(n => n.slice(contar(O.cmds.slice(0, I2))));
const CAJA_AGUJERO = caja(AGUJERO_NUMS[2]);
const CENTRO_O = [
  (CAJA_AGUJERO.x0 + CAJA_AGUJERO.x1) / 2 + TRASL[2][0],
  (CAJA_AGUJERO.y0 + CAJA_AGUJERO.y1) / 2 + TRASL[2][1],
];
const MEDIA_AGUJERO = [(CAJA_AGUJERO.x1 - CAJA_AGUJERO.x0) / 2, (CAJA_AGUJERO.y1 - CAJA_AGUJERO.y0) / 2];
const CAJA_O = caja(O.nums[2]);
const CENTRO_O_CRUDO = [(CAJA_O.x0 + CAJA_O.x1) / 2, (CAJA_O.y0 + CAJA_O.y1) / 2];
// Estira la O como un marco: los puntos a la derecha/abajo del centro se desplazan +d y los de la izquierda/arriba -d.
// Así crece el agujero pero el grosor del aro y el radio de las esquinas se conservan.
const estirar = (nums, dx, dy) => nums.map((v, i) => i % 2 === 0
  ? v + (v > CENTRO_O_CRUDO[0] ? dx : -dx)
  : v + (v > CENTRO_O_CRUDO[1] ? dy : -dy));
const CENTRO_LETRA = LETRAS.map(piezas => {
  const todo = piezas.flatMap(i => LOGO.piezas[i].nums[0]);
  const c = caja(todo);
  return [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
});

// ---------------------------------------------------------------- la entradilla
let activa = null; // solo una a la vez

/** Reproduce la entradilla. Devuelve una promesa que se cumple al terminar (o al saltarla).
 *  alCubrir: se llama cuando la pantalla ya está tapada (para reiniciar la web por debajo). */
export function reproducirEntradilla({ alCubrir = () => {} } = {}) {
  if (activa) return activa.promesa;
  const cuerpo = document.body;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let caja_ = document.getElementById('entradilla');
  const primera = !!caja_;
  if (reducido || (!primera && cuerpo.classList.contains('calma'))) {
    alCubrir();
    if (caja_) caja_.remove();
    cuerpo.classList.remove('con-entradilla');
    return Promise.resolve();
  }
  if (!caja_) {
    caja_ = document.createElement('div');
    caja_.id = 'entradilla';
    caja_.setAttribute('aria-hidden', 'true');
    caja_.style.opacity = '0';
    cuerpo.appendChild(caja_);
  }
  cuerpo.classList.add('con-entradilla');

  const W = innerWidth, H = innerHeight;
  const K0 = Math.min(0.36 * W / TAM[2][0], 0.275 * H / TAM[2][1]); // tamaño del logo: la mitad que en la primera versión
  // cuánto hay que estirar la O para que su agujero (más 16 unidades de margen por las esquinas) cubra la pantalla
  const DX = W / (2 * K0) + Math.abs(CENTRO_O[0]) + 16 - MEDIA_AGUJERO[0];
  const DY = H / (2 * K0) + Math.abs(CENTRO_O[1]) + 16 - MEDIA_AGUJERO[1];
  const E = 1.6 * Math.max(W, H) / K0 + Math.hypot(...CENTRO_O); // medio lado del "papel" (en unidades del logo)
  const R_DISCO = Math.hypot(W, H) / K0 * 0.62 + Math.hypot(...CENTRO_O);
  const S0 = [W / 2 + K0 * CENTRO_O[0], H / 2 + K0 * CENTRO_O[1]];

  // ---- construir el SVG
  caja_.style.background = 'transparent';
  caja_.textContent = '';
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'presentation' }, caja_);
  svg.style.cssText = 'display:block;width:100%;height:100%';
  const defs = el('defs', {}, svg);
  const mascara = (id, fondo, disco) => {
    const m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -E, y: -E, width: 2 * E, height: 2 * E }, defs);
    el('rect', { x: -E, y: -E, width: 2 * E, height: 2 * E, fill: fondo }, m);
    return el('circle', { cx: CENTRO_O[0], cy: CENTRO_O[1], r: 0, fill: disco }, m);
  };
  const ID = 'ent' + Date.now().toString(36);
  const circFuera = mascara(ID + '-fuera', '#fff', '#000');
  const circDentro = mascara(ID + '-dentro', '#000', '#fff');

  const zoom = el('g', { transform: `translate(${r2(S0[0])} ${r2(S0[1])}) scale(${K0.toFixed(4)}) translate(${r2(-CENTRO_O[0])} ${r2(-CENTRO_O[1])})` }, svg);
  const papelMarron = el('rect', { x: -E, y: -E, width: 2 * E, height: 2 * E, fill: MARRON }, zoom);
  const disco = el('circle', { cx: CENTRO_O[0], cy: CENTRO_O[1], r: 0, fill: BEIGE }, zoom);
  const papelAgujero = el('path', { fill: BEIGE, 'fill-rule': 'evenodd', display: 'none' }, zoom);
  const capaBeige = el('g', { mask: `url(#${ID}-fuera)` }, zoom);
  const capaMarron = el('g', { mask: `url(#${ID}-dentro)` }, zoom);
  const trBeige = el('g', {}, capaBeige);
  const trMarron = el('g', {}, capaMarron);
  const envoltorios = LETRAS.map(() => [el('g', {}, trBeige), el('g', {}, trMarron)]);
  const trazos = LOGO.piezas.map(() => null);
  LETRAS.forEach((piezas, g) => piezas.forEach(i => {
    trazos[i] = [el('path', { fill: BEIGE }, envoltorios[g][0]), el('path', { fill: MARRON }, envoltorios[g][1])];
  }));

  // ---- dibujar un instante
  let fase = 0; // 0 antes del zoom · 1 durante el zoom
  function pintar(t) {
    let desde = 0, hasta = 1, p = 0;
    if (t >= T_A4) { desde = 1; hasta = 2; p = entradaSalidaCubica(lim((t - T_A4) / A_LOGO_4)); }
    else if (t >= T_A6) { p = entradaSalidaAtras(lim((t - T_A6) / A_LOGO_6)); }
    const pz = lim((t - T_ZOOM) / ZOOM);
    const est = Math.pow(pz, 2.2); // el estirón arranca suave y va a más
    const dx = est * DX, dy = est * DY;
    LOGO.piezas.forEach((pieza, i) => {
      if (!trazos[i]) return;
      let nums = mezclar(pieza.nums[desde], pieza.nums[hasta], p);
      if (i === PIEZA_O && pz > 0) nums = estirar(nums, dx, dy);
      const d = trazado(pieza.cmds, nums);
      trazos[i][0].setAttribute('d', d); trazos[i][1].setAttribute('d', d);
    });
    const tr = [mezcla(TRASL[desde][0], TRASL[hasta][0], p), mezcla(TRASL[desde][1], TRASL[hasta][1], p)];
    const trTexto = `translate(${r2(tr[0])} ${r2(tr[1])})`;
    trBeige.setAttribute('transform', trTexto); trMarron.setAttribute('transform', trTexto);

    // aparición de las letras
    envoltorios.forEach((par, g) => {
      const q = lim((t - RETRASO - g * POP_ENTRE) / POP_DUR);
      const e = salidaAtras(q), [cx, cy] = CENTRO_LETRA[g];
      const tf = q >= 1 ? '' : `translate(${r2(cx)} ${r2(cy + (1 - e) * 24)}) scale(${r2(0.5 + 0.5 * e)}) translate(${r2(-cx)} ${r2(-cy)})`;
      const op = q >= 1 ? '1' : String(r2(lim(q * 3)));
      par.forEach(g2 => { g2.setAttribute('transform', tf); g2.setAttribute('opacity', op); });
    });

    // tinta beige que se extiende desde la O
    const pd = entradaSalidaCubica(lim((t - T_A4 - 0.16 * A_LOGO_4) / (0.84 * A_LOGO_4)));
    const rd = String(r2(pd * R_DISCO));
    disco.setAttribute('r', rd); circFuera.setAttribute('r', rd); circDentro.setAttribute('r', rd);

    // estirón de la O: empuja "AG" a la izquierda y "RA" a la derecha, fuera de la pantalla
    if (pz > 0) {
      if (!fase) {
        fase = 1;
        papelMarron.setAttribute('display', 'none'); disco.setAttribute('display', 'none');
        capaBeige.setAttribute('display', 'none'); capaMarron.removeAttribute('mask');
        papelAgujero.removeAttribute('display');
      }
      const hueco = trazado(AGUJERO_CMDS, estirar(AGUJERO_NUMS[2], dx, dy), TRASL[2][0], TRASL[2][1]);
      papelAgujero.setAttribute('d', `M${-E},${-E}H${E}V${E}H${-E}Z${hueco}`);
      [[0, -dx], [1, -dx], [3, dx], [4, dx]].forEach(([g, mov]) => envoltorios[g][1].setAttribute('transform', `translate(${r2(mov)} 0)`));
    }
  }

  // ---- ciclo de animación
  let resolver, raf = 0, inicio = 0, cubierta = false, terminada = false;
  const promesa = new Promise(r => { resolver = r; });
  function terminar(natural) {
    if (terminada) return; terminada = true;
    cancelAnimationFrame(raf);
    removeEventListener('pointerdown', saltar, true); removeEventListener('keydown', saltar, true);
    const quitar = () => { caja_.remove(); cuerpo.classList.remove('con-entradilla'); activa = null; resolver(); };
    if (natural) quitar();
    else { caja_.style.transition = 'opacity .25s'; caja_.style.opacity = '0'; setTimeout(quitar, 260); }
  }
  function saltar(e) { if (e && e.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(e.key)) return; terminar(false); }
  addEventListener('pointerdown', saltar, true); addEventListener('keydown', saltar, true);

  function bucle(ahora) {
    if (terminada) return;
    if (!inicio) inicio = ahora;
    const t = ahora - inicio;
    pintar(t);
    if (t >= T_FIN) terminar(true); else raf = requestAnimationFrame(bucle);
  }
  function arrancar() {
    if (!cubierta) { cubierta = true; alCubrir(); }
    pintar(0);
    raf = requestAnimationFrame(bucle);
  }
  pintar(0);
  if (primera) arrancar();
  else {
    // repetición tras la inactividad: primero se tapa la web con un fundido
    caja_.style.transition = `opacity ${FUNDIDO}ms`;
    requestAnimationFrame(() => { caja_.style.opacity = '1'; });
    setTimeout(() => { if (terminada) return; caja_.style.transition = ''; arrancar(); }, FUNDIDO + 30);
  }
  activa = { promesa };
  return promesa;
}
