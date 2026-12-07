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
  return { niveles: Array(N_ZONAS).fill(0.7), efecto: 'fijo', velocidad: 1, color: 'calido', brillo: 1 };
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

// maqueta: gestión (vista desde arriba). Zonas translúcidas para ver lo de debajo.
export function crearAmbiente({ pedirRender, escena = null, maqueta = false }) {
  let estado = estadoInicial();
  let zonas = [];             // [{ k, malla, material }]
  const color = new THREE.Color(COLORES_AMBIENTE.calido.hex);
  const oyentes = new Set();  // gestión: repintar el teclado cuando cambian los niveles
  // Pasajero: un poco de luz real del color de las zonas (hemisférica, barata)
  const luz = escena ? new THREE.HemisphereLight(color, 0x000000, 0) : null;
  if (luz) { luz.position.set(0, 3, 0); escena.add(luz); }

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
    if (escena) brillosBajoTamiz(raiz);
    aplicar(0, true);
  }

  // Pasajero: las zonas están por encima del tamiz (opaco) y desde dentro no se verían. Bajo el tamiz se pone, por
  // cada zona, un plano aditivo con un degradado suave que toma su color y nivel: es la luz que "atraviesa" la tela.
  function brillosBajoTamiz(raiz) {
    const tamiz = []; raiz.traverse(o => { if (/^LUZ_TECHO_TAMIZ/i.test(o.name || '')) tamiz.push(o); });
    raiz.updateMatrixWorld(true);
    const caja = new THREE.Box3(), cz = new THREE.Box3();
    let yBajo = null;
    tamiz.forEach(o => { caja.setFromObject(o); if (!caja.isEmpty()) yBajo = Math.min(yBajo ?? Infinity, caja.min.y); });
    if (yBajo === null) return;
    const tex = texturaBrillo();
    const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
    for (const z of zonas) {
      cz.setFromObject(z.malla);
      const tam = cz.getSize(new THREE.Vector3()), c = cz.getCenter(new THREE.Vector3());
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(tam.x * 1.7, Math.max(tam.z, 0.6) * 1.9), mat);   // más grandes que la zona: se funden con las vecinas
      b.rotation.x = Math.PI / 2;   // mira hacia abajo
      b.position.set(c.x, yBajo - 0.01, c.z).applyMatrix4(inv); b.scale.setScalar(1 / (raiz.scale.x || 1));
      b.name = `brillo_zona_${z.k + 1}`; b.raycast = () => {}; b.renderOrder = 3;
      raiz.add(b);
      z.brillo = mat;
    }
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
      z.brillo?.color.copy(color).multiplyScalar(0.42 * n);
      suma += n;
    }
    if (luz) { luz.color.copy(color); luz.intensity = 0.45 * (zonas.length ? suma / zonas.length : 0); }
    oyentes.forEach(f => f());
    pedirRender();
    return anima;
  }

  function cambiar(parcial) {
    estado = { ...estado, ...parcial, niveles: parcial.niveles ? [...parcial.niveles] : estado.niveles };
    aplicar(performance.now(), true);
  }

  return {
    prepararVagon, aplicar, cambiar,
    get estado() { return estado; },
    get zonas() { return zonas; },
    get animando() { return estado.efecto !== 'fijo' && zonas.length > 0; },
    nivel: (k) => nivelZona(estado, k, ultimaT),
    get color() { return color; },
    alCambiar: (f) => { oyentes.add(f); return () => oyentes.delete(f); }
  };
}

// Degradado suave (centro claro, bordes a negro) para los brillos aditivos bajo el tamiz
function texturaBrillo() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // caída suave (casi gaussiana): sin borde visible
  [[0, 1], [0.2, 0.86], [0.4, 0.58], [0.6, 0.3], [0.8, 0.1], [1, 0]].forEach(([p, a]) => d.addColorStop(p, `rgba(255,255,255,${a})`));
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
