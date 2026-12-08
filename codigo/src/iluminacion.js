// Iluminación realista por escenas (solo web del PASAJERO; gestión mantiene la maqueta clay con su luz neutra).
// Funciona igual con el vagón generado (vagon.js) que con cualquier .glb futuro, buscando nodos por nombre:
//   LUZ_FOCO_*      -> punto de un foco: se coloca ahí un foco cálido cenital (si no hay ninguno, uno sobre cada módulo MOD_..)
//   LUZ_ZOCALO*     -> tira LED del zócalo: solo se modula su emisión (sin luces reales extra)
//   LUZ_TECHO*      -> luminarias / tamiz del techo: ídem (salvo LUZ_TECHO_ZONA_xx, que controla ambiente.js)
//   CRISTAL_VENTANA* -> vidrio de ventana: material transparente ligero que deja ver el paisaje exterior
// Entorno: RoomEnvironment pasado por PMREMGenerator una sola vez al iniciar (reflejos en metales y vidrio sin HDR ni sombras).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Número fijo de focos reales: se crean una vez (cambiar el número obliga a recompilar los shaders).
// Los que sobran se quedan a intensidad 0. Sin sombras.
export const MAX_FOCOS = 8;
const K3000 = 0xffb46b; // ~3000 K
// Focos orientados a las maquetas: apertura (rad), penumbra y radio en planta para buscar el módulo más cercano
const ANGULO_FOCO = 0.44, PENUMBRA_FOCO = 0.75, RADIO_FOCO = 2.2;

// Valores de cada escena. hemi: cielo/suelo e intensidad; dir: luz direccional de techo; focos: candelas;
// zocalo/techo: emissiveIntensity de las tiras; haces: opacidad del haz visible bajo cada foco;
// umbral: opacidad del resplandor cálido a ras de suelo en las 4 puertas laterales.
export const ESCENAS = {
  dia:   { cielo: 0xe4eef8, suelo: 0xd8cfc6, hemi: 1.05, dir: 0.9, dirColor: 0xfff4e6, sol: 0.55, focos: 2.4, focoColor: K3000, zocalo: 0.25, techo: 0.35, haces: 0,    entorno: 0.45, expo: 1.0,  fondo: 0xdde7ef, exterior: 0xffffff, umbral: 0.35 },
  noche: { cielo: 0x55607a, suelo: 0x3a2f28, hemi: 0.35, dir: 0.35, dirColor: 0xffcf96, sol: 0,    focos: 4.2, focoColor: K3000, zocalo: 1.6,  techo: 1.5,  haces: 0.07, entorno: 0.25, expo: 0.95, fondo: 0x141b29, exterior: 0x36405a, umbral: 0.8 },
  calma: { cielo: 0xf3e3cf, suelo: 0xe0cdb6, hemi: 0.95, dir: 0.4,  dirColor: 0xffdcb4, sol: 0.15, focos: 0.9, focoColor: 0xffc890, zocalo: 0.6,  techo: 0.6,  haces: 0,    entorno: 0.35, expo: 0.92, fondo: 0xe7ddcf, exterior: 0xf0e2cf, umbral: 0.5 }
};

const VIDRIO = { color: 0xe3edf2, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.1, depthWrite: false };

export function crearIluminacion({ renderer, scene, hemi, techo, sol }) {
  // ------------------------------------------------ entorno sintético (una vez)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sala = new RoomEnvironment();
  const entorno = pmrem.fromScene(sala, 0.04).texture;
  sala.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
  pmrem.dispose();
  scene.environment = entorno;
  scene.environmentIntensity = 0.45;

  // ------------------------------------------------ focos (pool fijo)
  const grupo = new THREE.Group(); grupo.name = 'focos_luz';
  scene.add(grupo);
  const texHaz = texturaHaz();
  const focos = [];
  for (let k = 0; k < MAX_FOCOS; k++) {
    const luz = new THREE.SpotLight(K3000, 0, 3.4, ANGULO_FOCO, PENUMBRA_FOCO, 2);
    luz.castShadow = false;
    const haz = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd7a0, map: texHaz, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    haz.raycast = () => {}; haz.visible = false;
    grupo.add(luz, luz.target, haz);
    focos.push({ luz, haz, activo: false });
  }

  const texUmbral = texturaUmbral();
  let umbrales = [];   // planos de resplandor de las puertas laterales
  let emisivos = [];   // { material, base: emissiveIntensity original, tipo: 'zocalo'|'techo' }
  let escena = 'dia', intensidad = 1;

  // Vagón cargado (generado o .glb): prepara vidrios y emisivos. Llamar ANTES de prepararCorte para que el vidrio herede el corte.
  function prepararVagon(raiz) {
    emisivos = [];
    mates(raiz);
    crearUmbrales(raiz);
    raiz.traverse(o => {
      const n = o.name || '';
      if (/^CRISTAL_(VENTANA|PUERTA)/i.test(n)) {
        o.traverse(m => {
          if (!m.isMesh) return;
          const viejo = Array.isArray(m.material) ? m.material[0] : m.material;
          const v = new THREE.MeshStandardMaterial(VIDRIO);
          v.clippingPlanes = viejo?.clippingPlanes || null;
          m.material = v; m.renderOrder = 2; m.userData.vidrio = true;
        });
      }
      const tipo = /^LUZ_ZOCALO/i.test(n) ? 'zocalo' : /^LUZ_TECHO_ZONA/i.test(n) ? null : /^LUZ_TECHO/i.test(n) ? 'techo' : null; // las zonas: ambiente.js
      if (tipo) o.traverse(m => {
        if (!m.isMesh || !m.material?.emissive) return;
        if (!m.userData.matLuz) { m.material = m.material.clone(); m.userData.matLuz = true; }  // propio: no afecta a otras piezas
        if (m.material.emissive.getHex() === 0) m.material.emissive.setHex(0xffd9a8);
        emisivos.push({ material: m.material, tipo });
      });
    });
  }

  // Resplandor cálido a ras de suelo en las puertas laterales (PUERTAS_LATERALES): un plano por puerta con degradado
  // radial aditivo que nace en la pared y se apaga hacia el pasillo. Sin luces reales ni post-proceso.
  // Las puertas se encuentran agrupando los vértices de PUERTAS_LATERALES por cuadrante (lado del tren y extremo).
  function crearUmbrales(raiz) {
    umbrales.forEach(u => { u.removeFromParent(); u.material.dispose(); u.geometry.dispose(); });
    umbrales = [];
    const grupos = {}, v = new THREE.Vector3();
    raiz.updateMatrixWorld(true);
    raiz.traverse(o => {
      if (!o.isMesh || !/^PUERTAS_LATERALES/i.test(o.name || '') && !/^PUERTAS_LATERALES/i.test(o.parent?.name || '')) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const k = (v.x < 0 ? 'i' : 'd') + (v.z < 0 ? 'n' : 'p');
        const g = grupos[k] || (grupos[k] = { x0: Infinity, x1: -Infinity, zMin: Infinity, y0: Infinity });
        g.x0 = Math.min(g.x0, v.x); g.x1 = Math.max(g.x1, v.x); g.zMin = Math.min(g.zMin, Math.abs(v.z)); g.y0 = Math.min(g.y0, v.y);
      }
    });
    Object.entries(grupos).forEach(([k, g]) => {
      const ancho = Math.min(2.4, g.x1 - g.x0 + 0.5), fondo = 1.1, lado = k[1] === 'n' ? -1 : 1;
      const geo = new THREE.PlaneGeometry(ancho, fondo); geo.rotateX(-Math.PI / 2);   // arriba del lienzo = -Z
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe4bc, map: texUmbral, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const m = new THREE.Mesh(geo, mat);
      m.name = 'UMBRAL_LUZ_' + k; m.raycast = () => {}; m.renderOrder = 3;
      m.userData.sinCorte = true; m.userData.matPropio = true;
      if (lado > 0) m.rotation.y = Math.PI;                                              // el lado brillante, contra la pared
      const local = raiz.worldToLocal(new THREE.Vector3((g.x0 + g.x1) / 2, Math.max(0.006, Math.min(0.03, g.y0) - 0.02), lado * (g.zMin - fondo / 2)));
      m.position.copy(local);
      raiz.add(m); umbrales.push(m);
    });
  }

  // Coloca los focos: nodos LUZ_FOCO_ del .glb o, si no hay, sobre la caja de cada módulo.
  // Cada foco del .glb apunta al centro del módulo MOD_.. más cercano en planta (x, z) si está a menos de 2,2 m;
  // si no hay ninguno cerca, alumbra en vertical. El haz visible gira con él.
  function colocarFocos(raices, modulos) {
    const puntos = [];
    const caja = new THREE.Box3(), v = new THREE.Vector3();
    for (const r of raices) {
      r.updateMatrixWorld(true);
      r.traverse(o => { if (/^LUZ_FOCO_/i.test(o.name || '')) puntos.push({ pos: o.getWorldPosition(new THREE.Vector3()), objetivo: null }); });
    }
    const centros = Object.values(modulos).map(({ grupo: g }) => { caja.setFromObject(g); return caja.isEmpty() ? null : { c: caja.getCenter(new THREE.Vector3()), alto: caja.max.y }; }).filter(Boolean);
    if (!puntos.length) {
      centros.forEach(({ c, alto }) => puntos.push({ pos: new THREE.Vector3(c.x, Math.max(alto + 0.75, 2.12), c.z), objetivo: new THREE.Vector3(c.x, alto - 0.1, c.z) }));
    } else {
      puntos.forEach(p => {
        let mejor = null, dMin = RADIO_FOCO;
        centros.forEach(m => { const d = Math.hypot(m.c.x - p.pos.x, m.c.z - p.pos.z); if (d < dMin) { dMin = d; mejor = m; } });
        if (mejor) p.objetivo = mejor.c.clone();
      });
    }
    const abajo = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3();
    focos.forEach((f, k) => {
      const p = puntos[k];
      f.activo = !!p;
      if (!p) return;
      const obj = p.objetivo || new THREE.Vector3(p.pos.x, Math.max(0, p.pos.y - 1.3), p.pos.z);
      f.luz.position.copy(p.pos); f.luz.target.position.copy(obj); f.luz.target.updateMatrixWorld();
      f.luz.angle = ANGULO_FOCO; f.luz.penumbra = PENUMBRA_FOCO;
      f.luz.distance = Math.max(3.4, p.pos.distanceTo(obj) + 1.2);
      // Haz visible: el cono de ConeGeometry tiene el vértice arriba (+Y); se gira de -Y a la dirección del foco
      dir.subVectors(obj, p.pos);
      const largo = Math.max(0.3, dir.length()); dir.normalize();
      const ancho = largo * Math.tan(ANGULO_FOCO) * 0.8 / 0.42;
      f.haz.scale.set(ancho, largo, ancho);
      f.haz.quaternion.setFromUnitVectors(abajo, dir);
      f.haz.position.copy(p.pos).addScaledVector(dir, largo / 2);
    });
    aplicar(escena, intensidad);
  }

  // Aplica una escena (dia | noche | calma) con el regulador de intensidad (0,2 a 1)
  function aplicar(e, i = intensidad) {
    escena = ESCENAS[e] ? e : 'dia'; intensidad = i;
    const s = ESCENAS[escena];
    hemi.color.setHex(s.cielo); hemi.groundColor.setHex(s.suelo);
    hemi.intensity = s.hemi * (0.55 + 0.45 * i);
    techo.intensity = s.dir * i; techo.color.setHex(s.dirColor);
    sol.intensity = s.sol;
    scene.environmentIntensity = s.entorno;
    renderer.toneMappingExposure = s.expo;
    focos.forEach(f => {
      f.luz.intensity = f.activo ? s.focos * i : 0; f.luz.color.setHex(s.focoColor);
      f.haz.visible = f.activo && s.haces > 0; f.haz.material.opacity = s.haces * i;
    });
    emisivos.forEach(({ material, tipo }) => { material.emissiveIntensity = s[tipo] * (0.4 + 0.6 * i); });
    umbrales.forEach(u => { u.material.opacity = s.umbral * (0.5 + 0.5 * i); });
  }

  return { prepararVagon, colocarFocos, aplicar, get escena() { return ESCENAS[escena]; }, focos };
}

// Materiales mates: los Standard (PBR) del .glb pasan a Lambert, sin reflejos del entorno ni brillos especulares.
// Se ve más limpio y cuesta bastante menos a la tarjeta gráfica. Excepciones:
//  - Metales (MAT_Acero, MAT_Aluminio, MAT_Laton, MAT_Marco): siguen PBR para reflejar scene.environment, con rugosidad
//    0,30-0,40 (más pulidos se verían espejos con el entorno sintético; más rugosos, plástico gris).
//  - MAT_Castano, MAT_Suelo y MAT_Crema: llevan una textura procedural ligera (lienzo 2D de 256 px, repetible) en map y
//    bumpMap. El .glb no trae coordenadas UV, así que se proyectan en caja desde la geometría (una vez por geometría).
// Las mallas con userData.matPropio (vidrio del gachapón, bolas...) no se tocan. Un material compartido se convierte una vez.
const METALES = /^MAT_(Acero|Aluminio|Laton|Marco)/i;
const TEXTURAS = { // nombre del material -> textura (dibujo, metros que ocupa una repetición, relieve)
  MAT_Castano: { dibujo: dibujarMadera, metros: 0.9, relieve: 0.004 },
  MAT_Suelo:   { dibujo: dibujarPavimento, metros: 0.7, relieve: 0.012 },
  MAT_Crema:   { dibujo: dibujarGrano, metros: 0.45, relieve: 0.003 }
};
const texturasHechas = {};
function texturaDe(nombre) {
  const def = Object.entries(TEXTURAS).find(([k]) => nombre.startsWith(k));
  if (!def) return null;
  const [k, d] = def;
  if (!texturasHechas[k]) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    d.dibujo(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const b = t.clone(); b.colorSpace = THREE.NoColorSpace;   // relieve: misma imagen, leída como dato
    texturasHechas[k] = { map: t, bump: b, metros: d.metros, relieve: d.relieve };
  }
  return texturasHechas[k];
}
function mates(raiz) {
  const hechos = new Map();
  const convertir = (m) => {
    if (!m?.isMeshStandardMaterial) return m;
    if (hechos.has(m)) return hechos.get(m);
    const nombre = m.name || '';
    if (METALES.test(nombre)) {
      const s = m.clone();
      s.roughness = THREE.MathUtils.clamp(m.roughness, 0.3, 0.4);
      s.metalness = Math.max(m.metalness, 0.6);
      s.envMapIntensity = 0.7;   // reflejo contenido: brillo de metal sin destellos blancos
      hechos.set(m, s);
      return s;
    }
    const metal = m.metalness || 0;
    const tex = !m.map && texturaDe(nombre);
    const l = new THREE.MeshLambertMaterial({
      name: nombre, map: tex ? tex.map : m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite,
      polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
      vertexColors: m.vertexColors, toneMapped: m.toneMapped
    });
    if (tex) { l.bumpMap = tex.bump; l.bumpScale = tex.relieve * 40; l.userData.metrosTextura = tex.metros; }
    l.color.copy(m.color).multiplyScalar(1 - 0.25 * metal);   // sin reflejo, un poco más oscuros (si no se verían lavados)
    if (tex) l.color.multiplyScalar(1.12);                    // la textura (gris ~0,88) oscurece algo: se compensa
    hechos.set(m, l);
    return l;
  };
  const uvHechas = new WeakSet();
  raiz.updateMatrixWorld(true);
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.zonaLuz || o.userData.matPropio) return;
    o.material = Array.isArray(o.material) ? o.material.map(convertir) : convertir(o.material);
    const metros = (Array.isArray(o.material) ? o.material[0] : o.material)?.userData.metrosTextura;
    if (metros && !o.geometry.attributes.uv && !uvHechas.has(o.geometry)) {
      uvHechas.add(o.geometry);
      uvEnCaja(o.geometry, metros, o.matrixWorld.getMaxScaleOnAxis());
    }
  });
}

// Coordenadas UV por proyección en caja: cada cara toma las dos coordenadas perpendiculares a su normal dominante.
// En metros reales (escala del objeto) para que la veta y las baldosas tengan el mismo tamaño en todas las piezas.
function uvEnCaja(geo, metros, escala) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  const k = escala / metros;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, w;
    if (ay >= ax && ay >= az) { u = p.getX(i); w = p.getZ(i); }        // suelo y tapas: veta a lo largo de X
    else if (ax >= az) { u = p.getZ(i); w = p.getY(i); }
    else { u = p.getX(i); w = p.getY(i); }
    uv[i * 2] = u * k; uv[i * 2 + 1] = w * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---- texturas procedurales (gris medio alrededor de 1: multiplican el color del material sin cambiar su tono)
// Ruido con semilla fija: la misma imagen en todos los equipos
function azar(semilla) { let s = semilla >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function dibujarMadera(g) {
  const r = azar(7);
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256);
  // Vetas: líneas onduladas horizontales que se cierran sobre sí mismas (repetibles en X y en Y)
  for (let k = 0; k < 34; k++) {
    const y0 = r() * 256, amp = 1 + r() * 2.5, fase = r() * Math.PI * 2, ondas = 1 + Math.floor(r() * 2);
    const claro = r() < 0.35;
    g.strokeStyle = claro ? `rgba(255,255,255,${0.15 + r() * 0.2})` : `rgba(90,70,60,${0.05 + r() * 0.1})`;
    g.lineWidth = 1 + r() * 3;
    for (const dy of [-256, 0, 256]) {
      g.beginPath();
      for (let x = 0; x <= 256; x += 4) {
        const y = y0 + dy + amp * Math.sin(fase + (x / 256) * Math.PI * 2 * ondas);
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  }
  poros(g, r, 700, 'rgba(60,45,40,0.10)');
}
function dibujarPavimento(g) {
  const r = azar(11);
  g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, 256, 256);
  poros(g, r, 2600, 'rgba(255,255,255,0.22)');
  poros(g, r, 2600, 'rgba(40,40,40,0.16)');
  // Trama técnica: 2 x 2 placas con junta fina y un relieve de rombos muy suave
  g.strokeStyle = 'rgba(30,30,30,0.35)'; g.lineWidth = 2;
  for (const c of [0, 128, 256]) { g.beginPath(); g.moveTo(c, 0); g.lineTo(c, 256); g.moveTo(0, c); g.lineTo(256, c); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1;
  for (let x = -256; x <= 512; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 256, 256); g.moveTo(x, 256); g.lineTo(x + 256, 0); g.stroke(); }
}
function dibujarGrano(g) {
  const r = azar(23);
  g.fillStyle = '#efefef'; g.fillRect(0, 0, 256, 256);
  poros(g, r, 5000, 'rgba(255,255,255,0.35)');
  poros(g, r, 5000, 'rgba(120,110,100,0.10)');
}
function poros(g, r, n, color) {
  g.fillStyle = color;
  for (let k = 0; k < n; k++) { const s = 0.6 + r() * 1.2; g.fillRect(r() * 256, r() * 256, s, s); }
}

// Resplandor del umbral: degradado radial que nace en el centro del borde superior (la pared de la puerta)
function texturaUmbral() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), d = g.createRadialGradient(64, 0, 0, 64, 0, 128);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  d.addColorStop(0.65, 'rgba(255,255,255,0.15)'); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Degradado vertical del haz: intenso arriba, se desvanece hacia la pieza
function texturaHaz() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), d = g.createLinearGradient(0, 0, 0, 64);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
