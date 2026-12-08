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
// Pantallas táctiles (móvil, tableta, pantalla del asiento): solo 4 focos reales a la vez, los más cercanos al pasajero.
// Cada luz encarece todos los píxeles; los focos lejanos apenas se notan y su pieza sigue iluminada por el ambiente.
export const TACTIL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const N_FOCOS = TACTIL ? 4 : MAX_FOCOS;
const K3000 = 0xffb46b; // ~3000 K
// Focos orientados a las maquetas: apertura (rad), penumbra y radio en planta para buscar el módulo más cercano
const ANGULO_FOCO = 0.44, PENUMBRA_FOCO = 0.75, RADIO_FOCO = 2.2;

// Valores de cada escena. hemi: cielo/suelo e intensidad; dir: luz direccional de techo; focos: candelas;
// zocalo/techo: emissiveIntensity de las tiras (sin haces de luz visibles: se quitaron por confusos);
// umbral: opacidad del resplandor de las puertas de los testeros (luz del pasillo que sale por el marco).
export const ESCENAS = {
  dia:   { cielo: 0xe4eef8, suelo: 0xd8cfc6, hemi: 1.05, dir: 0.9, dirColor: 0xfff4e6, sol: 0.55, focos: 2.4, focoColor: K3000, zocalo: 0.25, techo: 0.35, entorno: 0.45, expo: 1.0,  fondo: 0xdde7ef, exterior: 0xffffff, umbral: 0.55 },
  noche: { cielo: 0x55607a, suelo: 0x3a2f28, hemi: 0.35, dir: 0.35, dirColor: 0xffcf96, sol: 0,    focos: 4.2, focoColor: K3000, zocalo: 1.6,  techo: 1.5,  entorno: 0.25, expo: 0.95, fondo: 0x141b29, exterior: 0x36405a, umbral: 0.9 },
  calma: { cielo: 0xf3e3cf, suelo: 0xe0cdb6, hemi: 0.95, dir: 0.4,  dirColor: 0xffdcb4, sol: 0.15, focos: 0.9, focoColor: 0xffc890, zocalo: 0.6,  techo: 0.6,  entorno: 0.35, expo: 0.92, fondo: 0xe7ddcf, exterior: 0xf0e2cf, umbral: 0.6 }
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
  const focos = [];
  for (let k = 0; k < N_FOCOS; k++) {
    const luz = new THREE.SpotLight(K3000, 0, 3.4, ANGULO_FOCO, PENUMBRA_FOCO, 2);
    luz.castShadow = false;
    grupo.add(luz, luz.target);
    focos.push({ luz, activo: false });
  }

  const texUmbral = texturaUmbral();
  let umbrales = [];   // planos de resplandor de las puertas de los testeros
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

  // Resplandor en las puertas de los testeros (las que dan al pasillo luminoso PASILLO_CONTINUA_xx): la luz del
  // pasillo «se sale» por el hueco como una puerta abierta a un sitio muy iluminado. Es un plano aditivo metido dentro
  // del pasillo, justo detrás de la pared del testero: la propia pared lo tapa, así que solo se ve dentro del marco, nunca fuera.
  // Hijo del pasillo: se oculta con él en la vista aérea. Sin luces reales ni post-proceso.
  function crearUmbrales(raiz) {
    umbrales.forEach(u => { u.removeFromParent(); u.material.dispose(); u.geometry.dispose(); });
    umbrales = [];
    raiz.updateMatrixWorld(true);
    const pasillos = [];
    raiz.traverse(o => { if (o.isMesh && /^PASILLO_CONTINUA_\d+$/i.test(o.name || '')) pasillos.push(o); });
    pasillos.forEach(o => {
      // El pasillo se atenúa un poco: si es blanco puro, el resplandor no se distingue (ya estaría saturado)
      if (!o.userData.atenuado && o.material?.emissive) {
        o.material = o.material.clone(); o.userData.atenuado = true;
        o.material.emissiveIntensity = 0.12; o.material.color.multiplyScalar(0.55);
      }
      const caja = new THREE.Box3().setFromObject(o), lado = Math.sign(caja.min.x + caja.max.x) || 1;
      const borde = lado > 0 ? caja.min.x : caja.max.x;                 // cara exterior de la pared del testero
      const ancho = caja.max.z - caja.min.z + 0.3, alto = Math.min(2.5, caja.max.y - caja.min.y);
      const geo = new THREE.PlaneGeometry(ancho, alto);
      geo.rotateY(-lado * Math.PI / 2);                                   // de cara al interior del vagón
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe4bc, map: texUmbral, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false });
      const m = new THREE.Mesh(geo, mat);
      m.name = 'UMBRAL_LUZ_' + o.name; m.raycast = () => {}; m.renderOrder = 3;
      m.userData.sinCorte = true; m.userData.matPropio = true;
      const centro = new THREE.Vector3(borde + lado * 0.04, caja.min.y + alto / 2, (caja.min.z + caja.max.z) / 2);  // 4 cm dentro del pasillo, tras la pared
      m.position.copy(o.worldToLocal(centro));
      m.scale.divide(o.getWorldScale(new THREE.Vector3()));
      o.add(m); umbrales.push(m);
    });
  }

  // Coloca los focos: nodos LUZ_FOCO_ del .glb o, si no hay, sobre la caja de cada módulo.
  // Cada foco del .glb apunta al centro del módulo MOD_.. más cercano en planta (x, z) si está a menos de 2,2 m;
  // si no hay ninguno cerca, alumbra en vertical.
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
    puntosFocos = puntos.map(p => ({ pos: p.pos, objetivo: p.objetivo || new THREE.Vector3(p.pos.x, Math.max(0, p.pos.y - 1.3), p.pos.z) }));
    repartoHecho = null;
    repartir(ultimaCam);
  }

  // Asigna los focos reales a los puntos más cercanos a la cámara (en escritorio caben todos y no cambia nada).
  // Solo se rehace si la cámara se ha movido más de 0,6 m en planta desde el último reparto. Devuelve true si cambió.
  let puntosFocos = [], repartoHecho = null;
  const ultimaCam = new THREE.Vector3();
  function repartir(cam) {
    if (repartoHecho && Math.hypot(cam.x - repartoHecho.x, cam.z - repartoHecho.z) < 0.6) return false;
    repartoHecho = cam.clone(); ultimaCam.copy(cam);
    const elegidos = puntosFocos.length <= focos.length ? puntosFocos
      : [...puntosFocos].sort((a, b) => Math.hypot(a.pos.x - cam.x, a.pos.z - cam.z) - Math.hypot(b.pos.x - cam.x, b.pos.z - cam.z)).slice(0, focos.length);
    focos.forEach((f, k) => {
      const p = elegidos[k];
      f.activo = !!p;
      if (!p) return;
      f.luz.position.copy(p.pos); f.luz.target.position.copy(p.objetivo); f.luz.target.updateMatrixWorld();
      f.luz.angle = ANGULO_FOCO; f.luz.penumbra = PENUMBRA_FOCO;
      f.luz.distance = Math.max(3.4, p.pos.distanceTo(p.objetivo) + 1.2);
    });
    aplicar(escena, intensidad);
    return true;
  }
  const seguirCamara = (pos) => puntosFocos.length > focos.length && repartir(pos);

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
    });
    emisivos.forEach(({ material, tipo }) => { material.emissiveIntensity = s[tipo] * (0.4 + 0.6 * i); });
    umbrales.forEach(u => { u.material.opacity = s.umbral * (0.5 + 0.5 * i); });
  }

  return { prepararVagon, colocarFocos, seguirCamara, aplicar, get escena() { return ESCENAS[escena]; }, focos };
}

// Materiales mates: los Standard (PBR) del .glb pasan a Lambert, sin reflejos del entorno ni brillos especulares.
// Se ve más limpio y cuesta bastante menos a la tarjeta gráfica. Metales incluidos: con PBR, raíles, pasamanos y perfiles
// reflejaban el entorno sintético (no hay HDRI) con sombras y destellos marcados; se probó el 08-12 y se volvió a mates.
// Sin texturas procedurales: se probaron (madera, pavimento, grano) y no convencieron; ver NOTAS.md.
// Las mallas con userData.matPropio (volúmenes expositivos, gachapón...) no se tocan. Un material compartido se convierte una vez.
function mates(raiz) {
  const hechos = new Map();
  const convertir = (m) => {
    if (!m?.isMeshStandardMaterial) return m;
    if (hechos.has(m)) return hechos.get(m);
    const metal = m.metalness || 0;
    const l = new THREE.MeshLambertMaterial({
      name: m.name, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite,
      polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
      vertexColors: m.vertexColors, toneMapped: m.toneMapped
    });
    l.color.copy(m.color).multiplyScalar(1 - 0.25 * metal);   // sin reflejo, un poco más oscuros (si no se verían lavados)
    hechos.set(m, l);
    return l;
  };
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.zonaLuz || o.userData.matPropio) return;
    o.material = Array.isArray(o.material) ? o.material.map(convertir) : convertir(o.material);
  });
}

// Resplandor del umbral: velo luminoso, más fuerte abajo y en el centro, que se apaga hacia los bordes
function texturaUmbral() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const d = g.createRadialGradient(64, 70, 2, 64, 70, 80);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  d.addColorStop(0.75, 'rgba(255,255,255,0.3)'); d.addColorStop(1, 'rgba(255,255,255,0.12)');
  g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
