// Búsqueda de camino del paseo (solo web del PASAJERO).
// Grafo de puntos por el suelo libre del vagón y A* entre ellos; el camino se alisa (se saltan los puntos
// intermedios si se puede ir en línea recta), así que el pasajero rodea los módulos en vez de quedarse atascado.
//  - Por defecto el grafo se genera solo: una malla de puntos cada PASO_NAV m, descartando los que caen dentro
//    de un módulo, panel o banco (misma función libre() que las colisiones). Vale para cualquier distribución.
//  - Si el .glb trae nodos RUTA_01, RUTA_02... (vacíos a la altura del suelo), se usan como ruta preferente:
//    se añaden al grafo, unidos en orden de número y con los puntos vecinos, y el camino tiende a seguirlos.
import * as THREE from 'three';

const PASO_NAV = 0.25;          // separación de la malla automática (m)
const MUESTRA = 0.08;           // cada cuánto se comprueba una línea recta (m)
const PREMIO_RUTA = 0.6;        // los tramos entre nodos RUTA_ cuestan un 60 %: el camino prefiere la ruta marcada

export function crearNavegacion({ libre, limites }) {
  let nodos = [];               // { x, z, vecinos: [{ k, coste }], ruta: bool }

  // ¿Se puede ir en línea recta de a a b sin chocar?
  function recta(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / MUESTRA));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!libre(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }

  // Rehace el grafo (al cambiar de distribución o de modelo). puntosRuta: [{x, z}] en orden, o vacío.
  function reconstruir(puntosRuta = []) {
    const { x0, x1, z0, z1 } = limites;
    nodos = [];
    const indice = new Map(), clave = (i, j) => i * 1000 + j;
    const ni = Math.floor((x1 - x0) / PASO_NAV), nj = Math.floor((z1 - z0) / PASO_NAV);
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const x = x0 + i * PASO_NAV, z = z0 + j * PASO_NAV + ((z1 - z0) - nj * PASO_NAV) / 2;
      if (!libre(x, z)) continue;
      indice.set(clave(i, j), nodos.length);
      nodos.push({ x, z, vecinos: [], ruta: false });
    }
    // 8 vecinos de la malla (la arista vale si el tramo recto está libre)
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const a = indice.get(clave(i, j)); if (a === undefined) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const b = indice.get(clave(i + di, j + dj)); if (b === undefined) continue;
        if (!recta(nodos[a].x, nodos[a].z, nodos[b].x, nodos[b].z)) continue;
        const c = Math.hypot(nodos[a].x - nodos[b].x, nodos[a].z - nodos[b].z);
        nodos[a].vecinos.push({ k: b, coste: c }); nodos[b].vecinos.push({ k: a, coste: c });
      }
    }
    // Ruta marcada en el modelo (RUTA_xx): nodos propios, unidos en orden y a los puntos de malla cercanos
    const base = nodos.length;
    puntosRuta.filter(p => libre(p.x, p.z)).forEach(p => nodos.push({ x: p.x, z: p.z, vecinos: [], ruta: true }));
    for (let a = base; a < nodos.length; a++) {
      if (a + 1 < nodos.length && recta(nodos[a].x, nodos[a].z, nodos[a + 1].x, nodos[a + 1].z)) {
        const c = Math.hypot(nodos[a].x - nodos[a + 1].x, nodos[a].z - nodos[a + 1].z) * PREMIO_RUTA;
        nodos[a].vecinos.push({ k: a + 1, coste: c }); nodos[a + 1].vecinos.push({ k: a, coste: c });
      }
      for (let b = 0; b < base; b++) {
        const c = Math.hypot(nodos[a].x - nodos[b].x, nodos[a].z - nodos[b].z);
        if (c < PASO_NAV * 1.6 && recta(nodos[a].x, nodos[a].z, nodos[b].x, nodos[b].z)) { nodos[a].vecinos.push({ k: b, coste: c }); nodos[b].vecinos.push({ k: a, coste: c }); }
      }
    }
  }

  // Nodo más cercano a (x, z) al que se llega en línea recta (si no hay ninguno, el más cercano sin más)
  function cercano(x, z) {
    const orden = nodos.map((n, k) => [k, (n.x - x) ** 2 + (n.z - z) ** 2]).sort((a, b) => a[1] - b[1]);
    for (const [k] of orden.slice(0, 24)) if (recta(x, z, nodos[k].x, nodos[k].z)) return k;
    return orden[0]?.[0] ?? -1;
  }

  function aEstrella(ini, fin) {
    const g = new Float64Array(nodos.length).fill(Infinity), de = new Int32Array(nodos.length).fill(-1), cerrado = new Uint8Array(nodos.length);
    const f = nodos.some(n => n.ruta) ? PREMIO_RUTA : 1;   // heurística admisible también con la ruta premiada
    const h = k => Math.hypot(nodos[k].x - nodos[fin].x, nodos[k].z - nodos[fin].z) * f;
    const abiertos = [[h(ini), ini]]; g[ini] = 0;
    while (abiertos.length) {
      let m = 0; for (let i = 1; i < abiertos.length; i++) if (abiertos[i][0] < abiertos[m][0]) m = i;
      const [, k] = abiertos.splice(m, 1)[0];
      if (k === fin) break;
      if (cerrado[k]) continue; cerrado[k] = 1;
      for (const { k: v, coste } of nodos[k].vecinos) {
        const ng = g[k] + coste;
        if (ng < g[v]) { g[v] = ng; de[v] = k; abiertos.push([ng + h(v), v]); }
      }
    }
    if (g[fin] === Infinity) return null;
    const camino = []; for (let k = fin; k !== -1; k = de[k]) camino.push(k);
    return camino.reverse();
  }

  // Camino de (desde) a (hasta), como lista de puntos [{x, z}] sin el de partida. null si no se puede llegar.
  function camino(desde, hasta) {
    if (recta(desde.x, desde.z, hasta.x, hasta.z)) return [{ x: hasta.x, z: hasta.z }];
    if (!nodos.length) return null;
    const a = cercano(desde.x, desde.z), b = cercano(hasta.x, hasta.z);
    if (a < 0 || b < 0) return null;
    const ks = aEstrella(a, b); if (!ks) return null;
    const pts = [{ x: desde.x, z: desde.z }, ...ks.map(k => ({ x: nodos[k].x, z: nodos[k].z }))];
    if (libre(hasta.x, hasta.z)) pts.push({ x: hasta.x, z: hasta.z });
    // Alisado: desde cada punto, saltar al más lejano visible en línea recta
    const liso = [pts[0]];
    for (let i = 0; i < pts.length - 1;) {
      let j = pts.length - 1;
      while (j > i + 1 && !recta(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
      liso.push(pts[j]); i = j;
    }
    return liso.slice(1);
  }

  return { reconstruir, camino, recta, get nodos() { return nodos; } };
}

// Nodos RUTA_xx de un modelo, ordenados por número, en coordenadas del mundo
export function puntosRutaDe(raices) {
  const lista = [];
  for (const r of raices) {
    if (!r) continue;
    r.updateMatrixWorld(true);
    r.traverse(o => {
      const m = /^RUTA_?(\d+)/i.exec(o.name || '');
      if (m) { const p = o.getWorldPosition(new THREE.Vector3()); lista.push({ n: +m[1], x: p.x, z: p.z }); }
    });
  }
  return lista.sort((a, b) => a.n - b.n);
}
