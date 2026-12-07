// ÁGORA · Luz ambiental por zonas sobre el tamiz (lucernarios simulados), como un teclado de 24 zonas.
// Dos hileras de 12 planos emisivos: LUZ_TECHO_ZONA_01..12 (lado izquierdo, +Z en la web) y 13..24 (lado derecho),
// numerados de un extremo del vagón al otro. Valen los del vagón generado (vagon.js) y los de un .glb (Blender).
// Gestión elige el nivel de cada zona, todas a la vez o un efecto programado; el estado viaja a la pantalla del
// pasajero por el mismo BroadcastChannel que el resto (mensaje { tipo: 'ambiente', ...estado }).
// Coste: 24 mallas de 2 triángulos con su material propio y, en el pasajero, una luz hemisférica que sigue el brillo medio.
import * as THREE from 'three';

export const N_ZONAS = 24, POR_HILERA = 12;

export const EFECTOS = {
  fijo:        'Fija',
  ola:         'Ola',
  zigzag:      'Zigzag',
  pulso:       'Pulso',
  persecucion: 'Persecución',
  respiracion: 'Respiración',
  chispas:     'Chispas'
};
export const COLORES_AMBIENTE = {
  calido: { nombre: 'Cálido 2.700 K', hex: 0xffc98a },
  neutro: { nombre: 'Neutro 4.000 K', hex: 0xfff0dc },
  crema:  { nombre: 'Crema', hex: 0xf2ebe7 },
  azul:   { nombre: 'Azul', hex: 0x7ba4db },
  oliva:  { nombre: 'Oliva', hex: 0xb4a91f },
  castano:{ nombre: 'Castaño', hex: 0xc0704c }
};

// Hilera (0 izquierda, 1 derecha) y columna (0..11) de la zona k (0..23)
export const fila = (k) => Math.floor(k / POR_HILERA);
export const columna = (k) => k % POR_HILERA;

// Estado inicial: todas al 70 %, luz fija cálida
export function estadoInicial() {
  return { niveles: Array(N_ZONAS).fill(0.7), efecto: 'fijo', velocidad: 1, color: 'calido', brillo: 1, perimetro: true };
}

// Nivel de la zona k (0..1) en el instante t (segundos), según el efecto. El nivel manual hace de máximo.
export function nivelZona(e, k, t) {
  const base = e.niveles[k] ?? 0;
  const v = e.velocidad || 1, c = columna(k), f = fila(k);
  let m = 1;
  switch (e.efecto) {
    case 'ola':          // cresta que recorre el vagón de un extremo a otro
      m = 0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (t * 0.35 * v - c / POR_HILERA)), 2); break;
    case 'zigzag': {     // se enciende una zona cada vez, saltando de hilera: 1, 14, 3, 16...
      const paso = Math.floor(t * 4 * v) % POR_HILERA;
      const activa = (paso % 2 === 0) ? f === 0 : f === 1;
      const d = Math.abs(c - paso);
      m = activa && d === 0 ? 1 : d === 1 ? 0.35 : 0.08; break;
    }
    case 'pulso':        // todas a la vez, latido corto
      m = 0.15 + 0.85 * Math.pow(Math.max(0, Math.sin(2 * Math.PI * t * 0.8 * v)), 6); break;
    case 'persecucion': {// dos puntos que se persiguen en sentidos contrarios por cada hilera
      const p = (t * 3 * v) % POR_HILERA, q = f === 0 ? p : POR_HILERA - 1 - p;
      const d = Math.min(Math.abs(c - q), POR_HILERA - Math.abs(c - q));
      m = Math.max(0.08, 1 - d / 2.5); break;
    }
    case 'respiracion':  // subida y bajada lenta, alternando hileras
      m = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t * 0.12 * v + f * Math.PI)); break;
    case 'chispas': {    // destellos al azar (pseudoaleatorio estable por zona y tramo de tiempo)
      const tramo = Math.floor(t * 2.5 * v), h = Math.sin((k + 1) * 12.9898 + tramo * 78.233) * 43758.5453;
      m = (h - Math.floor(h)) > 0.72 ? 1 : 0.18; break;
    }
  }
  return base * m * (e.brillo ?? 1);
}

// Luz de perímetro a baja cota (como el zócalo) alrededor de los módulos: puntos que se encienden o apagan
// todos a la vez. Salen de los nodos LUZ_PERIMETRO_xxx del .glb o, si no hay, del contorno de cada módulo y banco.
export const PERIMETRO = { alto: 0.1, separacion: 0.14, margen: 0.06, color: 0xffc98a };

export function puntosPerimetro(raices, grupos) {
  const puntos = [];
  for (const r of raices) {
    r.updateMatrixWorld(true);
    r.traverse(o => { if (/^LUZ_PERIMETRO/i.test(o.name || '')) puntos.push(o.getWorldPosition(new THREE.Vector3())); });
  }
  if (puntos.length) return puntos;
  // Sin nodos: rombo (rejilla a 45°) alrededor de la caja de cada módulo o banco, un poco hacia fuera
  const caja = new THREE.Box3(), c = new THREE.Vector3();
  for (const g of grupos) {
    caja.setFromObject(g); if (caja.isEmpty()) continue;
    caja.getCenter(c);
    const hx = (caja.max.x - caja.min.x) / 2 + PERIMETRO.margen, hz = (caja.max.z - caja.min.z) / 2 + PERIMETRO.margen;
    const v = [[c.x + hx, c.z], [c.x, c.z + hz], [c.x - hx, c.z], [c.x, c.z - hz]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = v[i], [bx, bz] = v[(i + 1) % 4];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / PERIMETRO.separacion));
      for (let k = 0; k < n; k++) puntos.push(new THREE.Vector3(ax + (bx - ax) * k / n, PERIMETRO.alto, az + (bz - az) * k / n));
    }
  }
  return puntos;
}

// maqueta: gestión (vista desde arriba). Zonas translúcidas para ver lo de debajo y puntos de perímetro más gruesos.
export function crearAmbiente({ pedirRender, escena = null, raizPerimetro = null, maqueta = false }) {
  let estado = estadoInicial();
  let zonas = [];             // [{ k, malla, material }]
  const color = new THREE.Color(COLORES_AMBIENTE.calido.hex);
  const oyentes = new Set();  // gestión: repintar el teclado cuando cambian los niveles
  // Pasajero: un poco de luz real del color de las zonas (hemisférica, barata)
  const luz = escena ? new THREE.HemisphereLight(color, 0x000000, 0) : null;
  if (luz) { luz.position.set(0, 3, 0); escena.add(luz); }

  // Puntos de perímetro: un único InstancedMesh (un draw call) que se rehace al cambiar de modelo o distribución
  const matPer = new THREE.MeshBasicMaterial({ color: PERIMETRO.color, toneMapped: false });
  const geoPer = new THREE.SphereGeometry(maqueta ? 0.05 : 0.016, 8, 6);
  let perimetro = null, verPer = true;
  function colocarPerimetro(puntos) {
    if (perimetro) { perimetro.parent?.remove(perimetro); perimetro.dispose(); perimetro = null; }
    if (!puntos.length || !raizPerimetro) return 0;
    perimetro = new THREE.InstancedMesh(geoPer, matPer, puntos.length);
    const m = new THREE.Matrix4();
    puntos.forEach((p, k) => perimetro.setMatrixAt(k, m.makeTranslation(p.x, p.y, p.z)));
    perimetro.name = 'LUZ_PERIMETRO'; perimetro.userData.sistema = 'iluminacion'; perimetro.userData.perimetro = true;
    perimetro.userData.descripcion = `Luz de perímetro a baja cota · ${puntos.length} puntos`;
    perimetro.raycast = () => {};
    raizPerimetro.add(perimetro);
    perimetro.visible = verPer;
    aplicarPerimetro();
    return puntos.length;
  }
  function aplicarPerimetro() {
    if (!perimetro) return;
    matPer.color.setHex(estado.perimetro ? PERIMETRO.color : 0x4a403a);
    pedirRender();
  }

  // Busca las zonas en el vagón (generado o .glb) y les da un material emisivo propio a cada una
  function prepararVagon(raiz) {
    zonas = [];
    raiz.traverse(o => {
      const m = /^LUZ_TECHO_ZONA_?(\d+)/i.exec(o.name || '');
      if (!m) return;
      const k = parseInt(m[1], 10) - 1;
      if (k < 0 || k >= N_ZONAS) return;
      o.traverse(malla => {
        if (!malla.isMesh) return;
        const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0,
          roughness: 1, side: THREE.DoubleSide, toneMapped: false,
          ...(maqueta ? { transparent: true, opacity: 0.6, depthWrite: false } : {}) });
        malla.material = mat; malla.userData.zonaLuz = k + 1; malla.userData.sistema = 'iluminacion';
        malla.userData.descripcion = `Luz ambiental · zona ${k + 1} (hilera ${fila(k) ? 'derecha' : 'izquierda'}, ${columna(k) + 1}ª)`;
        zonas.push({ k, malla, material: mat });
      });
    });
    aplicar(0, true);
  }

  let ultimo = -1, ultimaT = 0;
  // Aplica el estado en el instante t (ms). Devuelve true si hay un efecto en marcha (hay que seguir dibujando).
  function aplicar(ahora = performance.now(), forzar = false) {
    const anima = estado.efecto !== 'fijo';
    if (!forzar && anima && ahora - ultimo < 1000 / 30) return anima; // efectos a 30 fps como máximo
    ultimo = ahora; ultimaT = ahora / 1000;
    color.setHex(COLORES_AMBIENTE[estado.color]?.hex ?? COLORES_AMBIENTE.calido.hex);
    let suma = 0;
    for (const z of zonas) {
      const n = nivelZona(estado, z.k, ultimaT);
      z.material.emissive.copy(color);
      z.material.emissiveIntensity = 0.05 + 2.2 * n;
      suma += n;
    }
    if (luz) { luz.color.copy(color); luz.intensity = 0.45 * (zonas.length ? suma / zonas.length : 0); }
    oyentes.forEach(f => f());
    pedirRender();
    return anima;
  }

  function cambiar(parcial) {
    estado = { ...estado, ...parcial, niveles: parcial.niveles ? [...parcial.niveles] : estado.niveles };
    aplicarPerimetro();
    aplicar(performance.now(), true);
  }

  return {
    prepararVagon, aplicar, cambiar, colocarPerimetro,
    mostrarPerimetro(v) { verPer = v; if (perimetro && perimetro.visible !== v) { perimetro.visible = v; pedirRender(); } },
    get nPerimetro() { return perimetro ? perimetro.count : 0; },
    get estado() { return estado; },
    get zonas() { return zonas; },
    get animando() { return estado.efecto !== 'fijo' && zonas.length > 0; },
    nivel: (k) => nivelZona(estado, k, ultimaT),
    get color() { return color; },
    alCambiar: (f) => { oyentes.add(f); return () => oyentes.delete(f); }
  };
}
