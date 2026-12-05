// Lee los tres SVG del logo (web/marca/logo-5.svg, logo-6.svg y logo-4.svg) y genera
// codigo/src/logo-datos.js con los números de cada letra, listos para interpolar entre
// los tres estados de la entradilla.  Se ejecuta con:  cd codigo && npm run logo
// (solo hace falta si cambian los SVG; el resultado se sube al repositorio).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const marca = join(aqui, '../../web/marca');
const ESTADOS = ['5', '6', '4']; // orden de la animación: línea estrecha → O ancha → dos filas

const RE_TOKEN = /[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g;

// Convierte un trazado a comandos absolutos M / L / C / Z (h, v, s, relativos... se normalizan),
// para que dos SVG con el mismo dibujo pero escrito distinto (V frente a v, etc.) sean comparables.
function normalizar(d) {
  const tk = d.match(RE_TOKEN) || [];
  let i = 0, cmd = '', x = 0, y = 0, ix = 0, iy = 0, cx2 = 0, cy2 = 0, previo = '';
  const out = [];
  const num = () => parseFloat(tk[i++]);
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
    else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') { out.push(['Z']); x = ix; y = iy; previo = 'Z'; continue; }
    if (C === 'M') { x = ox + num(); y = oy + num(); ix = x; iy = y; out.push(['M', x, y]); }
    else if (C === 'L') { x = ox + num(); y = oy + num(); out.push(['L', x, y]); }
    else if (C === 'H') { x = ox + num(); out.push(['L', x, y]); }
    else if (C === 'V') { y = oy + num(); out.push(['L', x, y]); }
    else if (C === 'C') {
      const a = ox + num(), b = oy + num(), c = ox + num(), e = oy + num(), px = ox + num(), py = oy + num();
      out.push(['C', a, b, c, e, px, py]); cx2 = c; cy2 = e; x = px; y = py;
    } else if (C === 'S') {
      const a = previo === 'C' ? 2 * x - cx2 : x, b = previo === 'C' ? 2 * y - cy2 : y;
      const c = ox + num(), e = oy + num(), px = ox + num(), py = oy + num();
      out.push(['C', a, b, c, e, px, py]); cx2 = c; cy2 = e; x = px; y = py;
    } else throw new Error('Comando de trazado no soportado: ' + cmd);
    previo = (C === 'C' || C === 'S') ? 'C' : C;
  }
  return canonizar(out);
}
// Los subtrazados que solo tienen rectas (la A, el triángulo de dentro) pueden venir escritos empezando por
// otro vértice o con algún punto de más sobre una arista. Se limpian y se empieza siempre por el vértice
// superior izquierdo, para que los tres SVG queden con la misma estructura.
function canonizar(cmds) {
  const subs = [];
  for (const c of cmds) { if (c[0] === 'M') subs.push([c]); else subs[subs.length - 1].push(c); }
  return subs.flatMap(sub => {
    if (!sub.every(c => 'MLZ'.includes(c[0]))) return sub;
    let pts = sub.filter(c => c[0] !== 'Z').map(c => [c[1], c[2]]);
    const igual = (a, b) => Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02;
    if (pts.length > 1 && igual(pts[0], pts[pts.length - 1])) pts.pop();
    let cambio = true;
    while (cambio && pts.length > 3) {
      cambio = false;
      for (let k = 0; k < pts.length; k++) {
        const a = pts[(k + pts.length - 1) % pts.length], b = pts[k], c = pts[(k + 1) % pts.length];
        const cruz = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(cruz) < 0.6) { pts.splice(k, 1); cambio = true; break; }
      }
    }
    let ini = 0;
    pts.forEach((q, k) => { const m = pts[ini]; if (q[1] < m[1] - 0.02 || (Math.abs(q[1] - m[1]) <= 0.02 && q[0] < m[0])) ini = k; });
    pts = pts.slice(ini).concat(pts.slice(0, ini));
    return [['M', ...pts[0]], ...pts.slice(1).map(q => ['L', ...q]), ['Z']];
  });
}
function poligono(pts) {
  const n = (pts.match(RE_TOKEN) || []).map(Number), out = [];
  for (let k = 0; k < n.length; k += 2) out.push([k ? 'L' : 'M', n[k], n[k + 1]]);
  out.push(['Z']);
  return canonizar(out);
}

function leer(estado) {
  const svg = readFileSync(join(marca, `logo-${estado}.svg`), 'utf8');
  const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const piezas = [];
  // Las piezas se leen en el orden en que aparecen; la letra se identifica después por su estructura.
  for (const m of svg.matchAll(/<(path|polygon)\b[^>]*?(?:\sd="([^"]+)"|\spoints="([^"]+)")/g)) {
    const cmds = m[1] === 'path' ? normalizar(m[2]) : poligono(m[3]);
    piezas.push({ firma: cmds.map(c => c[0]).join(''), cmds });
  }
  return { vb, piezas };
}

const datos = Object.fromEntries(ESTADOS.map(e => [e, leer(e)]));

// Emparejar piezas por estructura idéntica
const base = datos['5'].piezas;
const usadas = { 5: new Set(), 6: new Set(), 4: new Set() };
const letras = [];
base.forEach((p, i) => {
  const grupo = { letras: p.cmds.map(c => c[0]).join(''), estados: [] };
  for (const e of ESTADOS) {
    const j = datos[e].piezas.findIndex((q, k) => q.firma === p.firma && !usadas[e].has(k));
    if (j < 0) throw new Error(`La pieza ${i} del logo 5 no tiene equivalente con la misma estructura en el logo ${e}`);
    usadas[e].add(j);
    grupo.estados.push(datos[e].piezas[j].cmds.flatMap(c => c.slice(1)).map(v => +v.toFixed(3)));
  }
  letras.push(grupo);
});
for (const e of ESTADOS) if (usadas[e].size !== datos[e].piezas.length) throw new Error(`Sobran piezas en el logo ${e}`);

const salida = `// GENERADO por codigo/herramientas/logo-a-datos.mjs a partir de web/marca/logo-{5,6,4}.svg. No editar a mano.
// Coordenadas absolutas; cada pieza trae los mismos comandos (M/L/C/Z) en los tres estados, así que se interpola número a número.
export const LOGO = ${JSON.stringify({
  estados: ESTADOS,
  viewBox: ESTADOS.map(e => datos[e].vb),
  piezas: letras.map(l => ({ cmds: l.letras, nums: l.estados })),
})};
`;
writeFileSync(join(aqui, '../src/logo-datos.js'), salida);
console.log(`OK: ${letras.length} piezas emparejadas en ${ESTADOS.length} estados`);
letras.forEach((l, i) => console.log(' ', i, l.letras.length, 'comandos,', l.estados[0].length, 'números'));
