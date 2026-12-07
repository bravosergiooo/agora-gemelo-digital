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

// Valores de cada escena. hemi: cielo/suelo e intensidad; dir: luz direccional de techo; focos: candelas;
// zocalo/techo: emissiveIntensity de las tiras; haces: opacidad del haz visible bajo cada foco.
export const ESCENAS = {
  dia:   { cielo: 0xe4eef8, suelo: 0xd8cfc6, hemi: 1.05, dir: 0.9, dirColor: 0xfff4e6, sol: 0.55, focos: 2.4, focoColor: K3000, zocalo: 0.25, techo: 0.35, haces: 0,    entorno: 0.45, expo: 1.0,  fondo: 0xdde7ef, exterior: 0xffffff },
  noche: { cielo: 0x55607a, suelo: 0x3a2f28, hemi: 0.35, dir: 0.35, dirColor: 0xffcf96, sol: 0,    focos: 4.2, focoColor: K3000, zocalo: 1.6,  techo: 1.5,  haces: 0.07, entorno: 0.25, expo: 0.95, fondo: 0x141b29, exterior: 0x36405a },
  calma: { cielo: 0xf3e3cf, suelo: 0xe0cdb6, hemi: 0.95, dir: 0.4,  dirColor: 0xffdcb4, sol: 0.15, focos: 0.9, focoColor: 0xffc890, zocalo: 0.6,  techo: 0.6,  haces: 0,    entorno: 0.35, expo: 0.92, fondo: 0xe7ddcf, exterior: 0xf0e2cf }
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
    const luz = new THREE.SpotLight(K3000, 0, 3.4, 0.5, 0.65, 2);
    luz.castShadow = false;
    const haz = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd7a0, map: texHaz, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    haz.raycast = () => {}; haz.visible = false;
    grupo.add(luz, luz.target, haz);
    focos.push({ luz, haz, activo: false });
  }

  let emisivos = [];   // { material, base: emissiveIntensity original, tipo: 'zocalo'|'techo' }
  let escena = 'dia', intensidad = 1;

  // Vagón cargado (generado o .glb): prepara vidrios y emisivos. Llamar ANTES de prepararCorte para que el vidrio herede el corte.
  function prepararVagon(raiz) {
    emisivos = [];
    mates(raiz);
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

  // Coloca los focos: nodos LUZ_FOCO_ del .glb o, si no hay, sobre la caja de cada módulo
  function colocarFocos(raices, modulos) {
    const puntos = [];
    const caja = new THREE.Box3(), v = new THREE.Vector3();
    for (const r of raices) {
      r.updateMatrixWorld(true);
      r.traverse(o => { if (/^LUZ_FOCO_/i.test(o.name || '')) puntos.push({ pos: o.getWorldPosition(new THREE.Vector3()), objetivo: null }); });
    }
    if (!puntos.length) {
      Object.values(modulos).forEach(({ grupo: g }) => {
        caja.setFromObject(g); if (caja.isEmpty()) return;
        caja.getCenter(v);
        puntos.push({ pos: new THREE.Vector3(v.x, Math.max(caja.max.y + 0.75, 2.12), v.z), objetivo: new THREE.Vector3(v.x, caja.max.y - 0.1, v.z) });
      });
    }
    focos.forEach((f, k) => {
      const p = puntos[k];
      f.activo = !!p;
      if (!p) return;
      const obj = p.objetivo || new THREE.Vector3(p.pos.x, Math.max(0, p.pos.y - 1.3), p.pos.z);
      f.luz.position.copy(p.pos); f.luz.target.position.copy(obj); f.luz.target.updateMatrixWorld();
      const largo = Math.max(0.3, p.pos.y - obj.y);
      f.haz.scale.set(largo * 0.55, largo, largo * 0.55);
      f.haz.position.set(p.pos.x, p.pos.y - largo / 2, p.pos.z);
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
  }

  return { prepararVagon, colocarFocos, aplicar, get escena() { return ESCENAS[escena]; }, focos };
}

// Materiales mates: los Standard (PBR) del .glb pasan a Lambert, sin reflejos del entorno ni brillos especulares.
// Se ve más limpio (barandillas y perfiles sin destellos raros) y cuesta bastante menos a la tarjeta gráfica.
// Se mantienen color, textura, emisión y transparencia; un mismo material compartido se convierte una sola vez.
function mates(raiz) {
  const hechos = new Map();
  const convertir = (m) => {
    if (!m?.isMeshStandardMaterial) return m;
    if (hechos.has(m)) return hechos.get(m);
    const metal = m.metalness || 0;
    const l = new THREE.MeshLambertMaterial({
      name: m.name, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, depthWrite: m.depthWrite,
      vertexColors: m.vertexColors, toneMapped: m.toneMapped
    });
    l.color.copy(m.color).multiplyScalar(1 - 0.25 * metal);   // los metales, un poco más oscuros (sin reflejo se verían lavados)
    hechos.set(m, l);
    return l;
  };
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.zonaLuz) return;
    o.material = Array.isArray(o.material) ? o.material.map(convertir) : convertir(o.material);
  });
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
