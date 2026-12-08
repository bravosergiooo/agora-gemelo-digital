// ÁGORA · Gemelo digital · aplicación principal (común a las dos webs)
// - Pasajero (web/index.html): galería de tarjetas, paseo, vista aérea y avisos de próxima parada (píldora).
// - Gestión (web/gestion/index.html): centro de control por capas sobre la vista aérea seccionada (ver gestion.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { construirVagon, construirModulo, construirPanel, construirBanco, maqueta, materiales, HL, CORTE, COLOR_SECCION, CLAY } from './vagon.js';
import { Viaje, Sensores } from './sim.js';
import { reproducirEntradilla } from './entradilla.js';
import { crearGaleria, crearPildora, ICONO } from './pasajero.js';
import { crearGestion, etiquetarPorNombre } from './gestion.js';
import { crearIluminacion, TACTIL } from './iluminacion.js';
import { crearAmbiente } from './ambiente.js';
import { crearExterior } from './exterior.js';
import { crearNavegacion, puntosRutaDe } from './navegacion.js';

const CFG = window.AGORA;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const fichaPorId = Object.fromEntries(CFG.fichas.map((f, n) => [f.id, { ...f, n: n + 1 }]));
const ES_ARCHIVO = location.protocol === 'file:';
// Qué web es: la del pasajero (index.html, pantalla táctil del asiento) o la de gestión (gestion/index.html)
const APP = document.body.dataset.app === 'gestion' ? 'gestion' : 'pasajero';
const ES_PASAJERO = APP === 'pasajero', ES_GESTION = !ES_PASAJERO;
document.body.classList.add('modo-' + APP);
// Enlaza un evento solo si el elemento existe en esta página
const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); return el; };
let galeria = null;  // galería de tarjetas 3D (solo pasajero, ver pasajero.js)
let pildora = null;  // aviso de próxima parada (solo pasajero)
let gestion = null;  // centro de control por capas (solo gestión, ver gestion.js)

// ------------------------------------------------------------------ escena
const contenedor = $('#escena');
// En pantallas táctiles de alta densidad (móvil) el antialiasing apenas se ve y es de lo que más cuesta
const renderer = new THREE.WebGLRenderer({ antialias: !(TACTIL && window.devicePixelRatio >= 2), powerPreference: 'high-performance' });
// Más de 1,5 píxeles por punto apenas se nota y cuesta mucho en pantallas pequeñas o integradas
const RESOLUCION = Math.min(window.devicePixelRatio, 1.25); // más nitidez apenas se nota y cuesta mucho en pantallas 2x
renderer.setPixelRatio(RESOLUCION);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Gestión (clay): tono neutro para que el blanco roto y la arena se vean con su color real
renderer.toneMapping = ES_GESTION ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;
contenedor.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e3d8);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 200);
// Pasajero: texturas realistas. Gestión: maqueta «clay» monocroma (las capas tiñen solo su sistema).
const M = materiales({ clay: ES_GESTION });   // módulos, paneles y bancos
const MV = materiales({ clay: ES_GESTION });  // vagón (aparte, para poder cortarlo sin cortar los módulos)

const corte = new THREE.Plane(new THREE.Vector3(0, -1, 0), CORTE); // vista aérea: sección horizontal fija

// ------------------------------------------------------------------ render bajo demanda
// No hay bucle continuo: solo se pide un fotograma cuando algo cambia (cámara, luces, selección, simulación).
// Mientras haya movimiento (inercia de la cámara, paseo, animaciones) el bucle se mantiene; después se detiene.
let sucio = true, rafId = 0, reanudar = true;
function despertar() { if (!rafId) rafId = requestAnimationFrame(bucle); }
const pedirRender = () => { sucio = true; despertar(); };

// Luces: hemisférica + dos direccionales (sin luces puntuales: cada una encarece todos los píxeles)
const hemi = new THREE.HemisphereLight(0xfff8ee, ES_GESTION ? 0xb8ab9c : 0x8a7560, 1.2);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(-6, 10, 4); scene.add(sol);
const techo = new THREE.DirectionalLight(0xfff1dc, 1.2); techo.position.set(3, 10, -2); scene.add(techo);
// Pasajero: iluminación realista por escenas (entorno PMREM, focos cálidos sobre los módulos, emisión de zócalo y techo,
// vidrio en las ventanas) y paisaje exterior con parallax. Gestión mantiene la maqueta clay con la luz neutra de siempre.
const ilum = ES_PASAJERO ? crearIluminacion({ renderer, scene, hemi, techo, sol }) : null;
const exterior = ES_PASAJERO ? crearExterior(scene) : null;
// Luz ambiental por zonas sobre el tamiz (24 zonas): la manda gestión y la sigue el pasajero (ambiente.js)
const ambiente = crearAmbiente({ pedirRender: () => pedirRender(), escena: ES_PASAJERO ? scene : null, maqueta: ES_GESTION });

const PERFILES = {
  dia:   { hemi: 1.25, techo: 1.25, color: 0xfff1dc, ventana: 0.55, fondo: 0xe9e3d8, expo: 1.0 },
  noche: { hemi: 0.5, techo: 0.85, color: 0xffcf96, ventana: 0.06, fondo: 0x2a2724, expo: 0.95 },
  calma: { hemi: 0.65, techo: 0.5, color: 0xffd9a8, ventana: 0.3, fondo: 0xd9d2c6, expo: 0.9 }
};
let perfilActual = 'dia';
let intensidad = 1;  // regulador de intensidad de la iluminación (capa Iluminación de gestión), 0,2 a 1
function aplicarLuz() {
  const p = PERFILES[perfilActual];
  M.ventana.emissiveIntensity = MV.ventana.emissiveIntensity = p.ventana;
  if (ilum) {
    ilum.aplicar(perfilActual, intensidad);
    // Paisaje solo en paseo y galería; en la vista aérea en sección, fondo liso de maqueta
    exterior.mostrar(vista !== 'aerea');
    exterior.tintar(ilum.escena.exterior);
    scene.background.setHex(vista === 'aerea' ? p.fondo : ilum.escena.fondo);
  } else {
    hemi.intensity = p.hemi * (0.55 + 0.45 * intensidad);
    techo.intensity = p.techo * intensidad; techo.color.setHex(p.color);
    scene.background.setHex(vista === 'aerea' ? p.fondo : 0x000000);
    renderer.toneMappingExposure = p.expo;
  }
  document.body.classList.toggle('escena-oscura', perfilActual === 'noche'); // paneles de vidrio oscuros
  sensores.perfil = perfilActual; sensores.intensidad = intensidad;
  pedirRender();
}

// ------------------------------------------------------------------ modelo
let grupoVagon = construirVagon(MV);
ambiente.prepararVagon(grupoVagon);
ilum?.prepararVagon(grupoVagon);   // vidrio de ventanas y emisivos (antes de prepararCorte: el vidrio también se corta)
scene.add(grupoVagon);
let grupoModulos = new THREE.Group(); scene.add(grupoModulos);
let modulos = {};          // id -> { grupo, ficha }
let modulosDeGLB = false;  // true si los módulos vienen del modelo cargado
let distribucionActual = CFG.distribuciones[0]?.id;

function registrarModulo(id, grupo) {
  const ficha = fichaPorId[id];
  if (!ficha) return;
  modulos[id] = { grupo, ficha };
  grupo.userData.modulo = id;
  grupo.traverse(o => {
    o.userData.modulo = id;
    if (o.isMesh && o.material && !o.material.transparent) {
      o.material = o.material.clone();
      o.userData.emisivoBase = o.material.emissive ? o.material.emissive.getHex() : 0;
      o.userData.emisivoInt = o.material.emissiveIntensity ?? 1;
    }
  });
}

// Tras cualquier cambio de modelo o distribución
function modeloCambiado() {
  obstaculos = null; navSucio = true;
  ilum?.colocarFocos([grupoVagon, grupoModulos], modulos);  // LUZ_FOCO_ del modelo o, si no hay, uno sobre cada módulo
  rehacerEtiquetas();
  encuadrarGestion();
  gestion?.modeloCambiado();
  if (interv) resaltarSuave(interv.ficha, true);
  pedirRender();
}

function construirDistribucion(id) {
  scene.remove(grupoModulos);
  grupoModulos = new THREE.Group(); grupoModulos.name = 'modulos';
  modulos = {};
  const d = CFG.distribuciones.find(x => x.id === id) || CFG.distribuciones[0];
  distribucionActual = d.id;
  d.modulos.forEach(def => {
    const g = construirModulo(def, fichaPorId[def.id], M);
    grupoModulos.add(g); registrarModulo(def.id, g);
  });
  d.paneles.forEach(p => grupoModulos.add(construirPanel(p, M)));
  d.bancos.forEach(b => grupoModulos.add(construirBanco(b, M)));
  scene.add(grupoModulos);
  modeloCambiado();
}

// ------------------------------------------------------------------ carga de GLB
const draco = new DRACOLoader(); draco.setDecoderPath('draco/');
const gltfLoader = new GLTFLoader(); gltfLoader.setDRACOLoader(draco);
gltfLoader.setMeshoptDecoder(MeshoptDecoder); // modelos comprimidos con meshopt: funcionan también con doble clic

// Corte de la vista aérea. Solo se corta el vagón (no los módulos). En los modelos .glb, las caras
// interiores de los sólidos cortados se pintan del color de sección, así el corte se ve macizo.
const uSeccion = { value: 0 };
// Las piezas de los módulos (MOD_..) no se cortan: en la vista aérea se ven enteras sobre la sección.
const bajoNombre = (o, re) => { for (let p = o; p; p = p.parent) if (re.test(p.name || '')) return true; return false; };
const dentroDeModulo = (o) => bajoNombre(o, /^MOD_?\d/i);
// Puertas y pasillos son láminas (sin grosor): se cortan, pero sin la tapa falsa (su cara trasera no es un macizo)
const esLamina = (o) => bajoNombre(o, /^(PUERTAS_LATERALES|CRISTAL_PUERTA|PASILLO_CONTINUA)/i);
function prepararCorte(raiz, { tapaFalsa = false } = {}) {
  const propios = new Map();   // material compartido con la carcasa -> copia propia (sin corte en módulos, sin tapa en láminas)
  const copia = (m, clave, fn) => { const k = clave + m.uuid; if (!propios.has(k)) { const c = m.clone(); fn(c); propios.set(k, c); } return propios.get(k); };
  const cambiar = (o, fn) => { o.material = Array.isArray(o.material) ? o.material.map(fn) : fn(o.material); };
  raiz.traverse(o => {
    if (!o.isMesh) return;
    if (dentroDeModulo(o)) cambiar(o, m => copia(m, 'mod', c => { c.clippingPlanes = null; }));
    else if (esLamina(o)) cambiar(o, m => copia(m, 'lam', c => { c.clippingPlanes = [corte]; c.side = THREE.DoubleSide; c.userData.conTapa = true; c.onBeforeCompile = () => {}; }));
  });
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.tapaSeccion || o.userData.sinCorte || dentroDeModulo(o) || esLamina(o)) return;
    if (ES_GESTION && o.userData.zonaLuz) return;  // gestión: las zonas de luz se ven sobre la sección (capa Iluminación)
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      m.clippingPlanes = [corte];
      if (tapaFalsa && !m.userData.conTapa) {
        m.userData.conTapa = true; m.side = THREE.DoubleSide;
        m.onBeforeCompile = sh => {
          sh.uniforms.uSeccion = uSeccion;
          sh.fragmentShader = 'uniform float uSeccion;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
            // Caras traseras: color de sección y un pelín más lejos en profundidad, para que nunca "peleen" con una cara
            // delantera en el mismo plano (era el ruido negro sobre los pedestales en la vista aérea y en gestión).
            `#include <dithering_fragment>\n gl_FragDepth = gl_FragCoord.z;\n if (uSeccion > 0.5 && !gl_FrontFacing) { gl_FragColor = vec4(vec3(${new THREE.Color(COLOR_SECCION).toArray().map(v => v.toFixed(3)).join(',')}), 1.0); gl_FragDepth = min(1.0, gl_FragCoord.z + 0.00004); }`);
        };
        m.needsUpdate = true;
      }
    });
  });
}
function activarCorte(on) {
  corte.constant = on ? CORTE : 1000;       // 1000 m: en la práctica, sin corte
  uSeccion.value = on ? 1 : 0;
  grupoVagon.traverse(o => {
    if (o.userData.tapaSeccion) o.visible = on;
    if (/^PASILLO_CONTINUA/i.test(o.name || '')) o.visible = !on;   // el pasillo de continuidad solo tiene sentido paseando
  });
  pedirRender();
}
prepararCorte(grupoVagon);

// Gestión: la estructura del .glb pasa a maqueta clay (sin texturas); lo que queda por debajo de 1,05 m, en arena.
function clayEnGLB(raiz) {
  const claro = new THREE.MeshStandardMaterial({ color: CLAY.claro, roughness: 0.92 });
  const arena = new THREE.MeshStandardMaterial({ color: CLAY.arena, roughness: 0.92 });
  const caja = new THREE.Box3();
  raiz.updateMatrixWorld(true);
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.zonaLuz || o.userData.matPropio) return;   // matPropio: volúmenes y bolas del gachapón
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.transparent) return;
    caja.setFromObject(o);
    o.material = caja.max.y <= 1.06 ? arena : claro;
  });
}

function prepararGLB(raiz, { comoModulos = false } = {}) {
  // Escala automática (mm o cm -> m) y orientación del tren a lo largo de X
  const caja = new THREE.Box3().setFromObject(raiz);
  const tam = caja.getSize(new THREE.Vector3());
  const mayor = Math.max(tam.x, tam.y, tam.z);
  let esc = 1;
  if (mayor > 1000) esc = 0.001; else if (mayor > 100) esc = 0.01;
  raiz.scale.multiplyScalar(esc);
  if (!comoModulos && tam.z > tam.x * 1.5) raiz.rotation.y = Math.PI / 2;
  raiz.updateMatrixWorld(true);
  if (!comoModulos) {
    const c2 = new THREE.Box3().setFromObject(raiz), centro = c2.getCenter(new THREE.Vector3());
    raiz.position.x -= centro.x; raiz.position.z -= centro.z;
    if (c2.min.y < -1 || c2.min.y > 1) raiz.position.y -= c2.min.y + 0.1;
  }
  etiquetarPorNombre(raiz); // sistemas y piezas de mantenimiento según el nombre de cada objeto (capas de gestión)
  acabadoPiezas(raiz);      // volúmenes expositivos (MAT_Provisional) y gachapón (MOD_08)
  const encontrados = {};
  raiz.traverse(o => {
    const m = /^MOD_?(\d+)/i.exec(o.name || '');
    if (m) {
      const id = 'MOD_' + m[1].padStart(2, '0');
      if (!encontrados[id]) encontrados[id] = o; // el primero (el más alto en la jerarquía)
    }
  });
  return encontrados;
}

// ------------------------------------------------------------------ acabado de las piezas del .glb
// Volúmenes expositivos: las cajas MAT_Provisional son ya la representación definitiva de las piezas (decisión de
// bravotori): vitrina azulada uniforme. Para que no parpadeen contra la tapa de los pedestales (1,05 m): no escriben
// profundidad, polygonOffset hacia la cámara y suben 2 mm. Vale para cualquier transparente dentro de un MOD_ que no
// sea vidrio (cristal, policarbonato).
const VOLUMEN_EXPO = { color: 0x7ba4db, transparent: true, opacity: 0.42, roughness: 0.25, metalness: 0,
  depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
const ACRILICO = { color: 0xf4f7fa, transparent: true, opacity: 0.25, roughness: 0.08, metalness: 0, depthWrite: false };
const BOLAS_GACHAPON = 12;   // cápsulas grandes: unas 12 caben en la mitad inferior de la cúpula
const PALETA_AGORA = [0x663f34, 0x7ba4db, 0xb4a91f, 0xd24c19, 0xf2ebe7];
function acabadoPiezas(raiz) {
  raiz.updateMatrixWorld(true);
  const volumen = new THREE.MeshStandardMaterial({ ...VOLUMEN_EXPO, name: 'MAT_VolumenExpo' });
  const esc = new THREE.Vector3();
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.matPropio || !dentroDeModulo(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const nombre = (m?.name || '') + ' ' + o.name;
    const provisional = /MAT_Provisional/i.test(m?.name || '');
    if (!provisional && (!m?.transparent || /vidrio|cristal|policarbonato/i.test(nombre))) return;
    o.material = volumen; o.userData.matPropio = true; o.renderOrder = 1;
    o.parent.getWorldScale(esc); o.position.y += 0.002 / (esc.y || 1);   // 2 mm por encima de la tapa del pedestal
  });
  const gacha = raiz.getObjectByName('MOD_08_Gachapon') || (() => { let g = null; raiz.traverse(o => { if (!g && /^MOD_?0?8(_|$)/i.test(o.name || '')) g = o; }); return g; })();
  if (gacha) prepararGachapon(gacha);
}

// Gachapón (MOD_08): cúpula de acrílico limpio y ~12 cápsulas grandes de la paleta de ÁGORA en la mitad inferior de la cúpula.
// Las bolas son una sola InstancedMesh hija del módulo (se mueven con él y con el «boing»).
function prepararGachapon(gacha) {
  let cupula = null;
  gacha.traverse(o => { if (!cupula && o.isMesh && /policarbonato/i.test(o.name + ' ' + (o.material?.name || ''))) cupula = o; });
  if (!cupula || gacha.getObjectByName('MOD_08_Gachapon_bolas')) return;
  const viejo = cupula.material;
  cupula.material = new THREE.MeshStandardMaterial({ ...ACRILICO, name: 'MAT_Acrilico', side: viejo?.side ?? THREE.FrontSide });
  cupula.userData.matPropio = true; cupula.renderOrder = 2;
  // Caja de la cúpula en coordenadas del módulo
  gacha.updateMatrixWorld(true);
  const inv = gacha.matrixWorld.clone().invert(), caja = new THREE.Box3();
  caja.setFromObject(cupula); caja.applyMatrix4(inv);
  const t = caja.getSize(new THREE.Vector3()), escMundo = gacha.getWorldScale(new THREE.Vector3()).x || 1;
  const r = Math.min(0.055 / escMundo, Math.min(t.x, t.z) / 8.5);     // cápsulas de ~11 cm como en los renders de Fusion
  // Paredes reales en la parte baja de la cúpula (el frontal va inclinado: arriba es más ancha que abajo) y el tubo de
  // salida de las cápsulas (prisma interior que no toca las paredes): se leen de los vértices del policarbonato
  const v = new THREE.Vector3(), m2l = new THREE.Matrix4().multiplyMatrices(inv, cupula.matrixWorld), pos = cupula.geometry.attributes.position;
  const bajos = [];
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m2l); if (v.y < caja.min.y + 2.4 * r) bajos.push(v.clone()); }
  const pared = new THREE.Box3().setFromPoints(bajos), holgura = 0.006 / escMundo;
  // Tubo: aristas verticales interiores (mismo x, z a varias alturas); el frontal inclinado no cuenta porque no es vertical
  const columnas = new Map();
  bajos.forEach(p => {
    if (!(p.x > pared.min.x + 0.02 && p.x < pared.max.x - 0.02 && p.z > pared.min.z + 0.02 && p.z < pared.max.z - 0.02)) return;
    const k = Math.round(p.x * 500) + ',' + Math.round(p.z * 500), c = columnas.get(k) || { p, y0: p.y, y1: p.y };
    c.y0 = Math.min(c.y0, p.y); c.y1 = Math.max(c.y1, p.y); columnas.set(k, c);
  });
  const tubo = new THREE.Box3();
  columnas.forEach(c => { if (c.y1 - c.y0 > 0.06 / escMundo) tubo.expandByPoint(c.p); });
  const x0 = pared.min.x + r + holgura, x1 = pared.max.x - r - holgura, z0 = pared.min.z + r + holgura, z1 = pared.max.z - r - holgura;
  const enTubo = (x, z) => !tubo.isEmpty() && x > tubo.min.x - r - holgura && x < tubo.max.x + r + holgura && z > tubo.min.z - r - holgura && z < tubo.max.z + r + holgura;
  const yBase = caja.min.y + r * 1.15, yTope = caja.min.y + t.y * 0.6 - r;
  const dd = (2 * r + 0.003 / escMundo) ** 2;   // 3 mm entre cápsulas: ninguna se mete en otra
  // Montón: se dejan caer una a una en el punto libre más bajo (posiciones con semilla fija, igual en todos los equipos)
  let s = 12345; const azar = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const bolas = [];
  for (let n = 0; n < BOLAS_GACHAPON; n++) {
    let mejor = null;
    for (let intento = 0; intento < 60; intento++) {
      const x = x0 + azar() * (x1 - x0), z = z0 + azar() * (z1 - z0);
      if (enTubo(x, z)) continue;
      let y = yBase;
      bolas.forEach(b => { const d2 = (b.x - x) ** 2 + (b.z - z) ** 2; if (d2 < dd) y = Math.max(y, b.y + Math.sqrt(dd - d2)); });
      if (!mejor || y < mejor.y) mejor = { x, y, z };
    }
    if (!mejor || mejor.y > yTope) break;
    bolas.push(mejor);
  }
  const malla = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0 }), bolas.length);
  malla.name = 'MOD_08_Gachapon_bolas'; malla.userData.matPropio = true;
  const mat = new THREE.Matrix4(), col = new THREE.Color();
  bolas.forEach((b, k) => {
    malla.setMatrixAt(k, mat.makeTranslation(b.x, b.y, b.z));
    malla.setColorAt(k, col.setHex(PALETA_AGORA[k % PALETA_AGORA.length]));
  });
  malla.instanceMatrix.needsUpdate = true; malla.instanceColor.needsUpdate = true;
  malla.computeBoundingSphere();
  gacha.add(malla);
}

// Línea verde en las puertas de los testeros: entre el umbral de la pared y el suelo del pasillo de continuidad
// (PASILLO_CONTINUA_01/02) quedaba una rendija por la que se veía el suelo verde del paisaje, 3,6 m más abajo.
// Se tapa con un bloque bajo el umbral, del mismo blanco luminoso que el pasillo (hijo suyo: se oculta con él).
function taparJuntaPasillos(raiz) {
  raiz.updateMatrixWorld(true);
  const pasillos = []; raiz.traverse(o => { if (o.isMesh && /^PASILLO_CONTINUA_\d+$/i.test(o.name || '') && !o.userData.juntaTapada) pasillos.push(o); });
  pasillos.forEach(o => {
    o.userData.juntaTapada = true;
    const caja = new THREE.Box3().setFromObject(o), lado = Math.sign(caja.min.x + caja.max.x) || 1;
    const borde = lado > 0 ? caja.min.x : caja.max.x;          // extremo del pasillo pegado a la pared del testero
    const largo = 0.3, alto = 0.3, ancho = caja.max.z - caja.min.z;
    const tapa = new THREE.Mesh(new THREE.BoxGeometry(largo, alto, ancho), o.material);
    // De 8 cm dentro de la pared (que tiene 10) a 22 cm dentro del pasillo; la cara de arriba, 1 cm bajo su suelo
    const centro = new THREE.Vector3(borde + lado * (largo / 2 - 0.08), caja.min.y - 0.01 - alto / 2, (caja.min.z + caja.max.z) / 2);
    tapa.position.copy(o.worldToLocal(centro));
    tapa.scale.divide(o.getWorldScale(new THREE.Vector3()));
    tapa.name = o.name + '_junta'; tapa.raycast = () => {};
    o.add(tapa);
  });
}

function usarModeloCompleto(raiz, nombre) {
  const encontrados = prepararGLB(raiz);
  if (ES_GESTION) {   // gestión: fuera los pasillos de continuidad (solo ambientan al pasajero y descuadran la maqueta)
    const fuera = []; raiz.traverse(o => { if (/^PASILLO_CONTINUA/i.test(o.name || '')) fuera.push(o); });
    fuera.forEach(o => o.removeFromParent());
    clayEnGLB(raiz);
  }
  taparJuntaPasillos(raiz);
  ambiente.prepararVagon(raiz);
  ilum?.prepararVagon(raiz);
  scene.remove(grupoVagon);
  grupoVagon = raiz; grupoVagon.name = 'vagon_glb';
  prepararCorte(grupoVagon, { tapaFalsa: true }); activarCorte(vista === 'aerea');
  scene.add(grupoVagon);
  const ids = Object.keys(encontrados);
  if (ids.length) {
    scene.remove(grupoModulos); grupoModulos = new THREE.Group(); scene.add(grupoModulos);
    modulos = {};
    ids.forEach(id => registrarModulo(id, encontrados[id]));
    modulosDeGLB = true;
  }
  modeloCambiado();
  gestion?.distribucionCambiada();
  registrar(`Modelo cargado: ${nombre}${ids.length ? ` (${ids.length} módulos)` : ' (se mantienen los módulos de prueba)'}`, 'auto');
}

function usarModulosGLB(raiz, idDist) {
  const encontrados = prepararGLB(raiz, { comoModulos: true });
  scene.remove(grupoModulos); grupoModulos = raiz; scene.add(grupoModulos);
  modulos = {};
  Object.entries(encontrados).forEach(([id, o]) => registrarModulo(id, o));
  modulosDeGLB = true; distribucionActual = idDist;
  modeloCambiado();
}

// Versión publicada (el despliegue añade ?v=<commit> a app.js): se pasa también a los .glb para que, tras cada
// publicación, el navegador no siga usando un modelo viejo guardado en caché.
const VERSION_WEB = (() => { try { return new URL(document.querySelector('script[src*="app.js"]')?.src || '').searchParams.get('v'); } catch { return null; } })();
function cargarURL(url) {
  if (VERSION_WEB && !/^(blob:|data:)/.test(url)) url += (url.includes('?') ? '&' : '?') + 'v=' + VERSION_WEB;
  return new Promise((ok, mal) => gltfLoader.load(url, g => ok(g.scene), undefined, mal));
}

async function cargarAutomatico() {
  if (ES_ARCHIVO) return;
  const m = CFG.modelo || {};
  if (m.carcasa) {
    try { usarModeloCompleto(await cargarURL(m.carcasa), m.carcasa); } catch { /* no existe: vagón de prueba */ }
  }
  if (!modulosDeGLB) {
    const url = m.distribuciones?.[distribucionActual];
    if (url) { try { usarModulosGLB(await cargarURL(url), distribucionActual); } catch { /* sin archivo */ } }
  }
}

function cargarArchivo(file) {
  const r = new FileReader();
  r.onload = () => gltfLoader.parse(r.result, '', g => usarModeloCompleto(g.scene, file.name),
    e => alertaSuave('No se pudo leer el archivo: ' + (e?.message || e)));
  r.readAsArrayBuffer(file);
}
if (ES_GESTION) {
  on('#input-glb', 'change', e => { const f = e.target.files[0]; if (f) cargarArchivo(f); });
  addEventListener('dragover', e => { e.preventDefault(); $('#soltar').classList.remove('oculto'); });
  addEventListener('dragleave', e => { if (e.target === $('#soltar')) $('#soltar').classList.add('oculto'); });
  addEventListener('drop', e => {
    e.preventDefault(); $('#soltar').classList.add('oculto');
    const f = e.dataTransfer.files[0]; if (f) cargarArchivo(f);
  });
}

// ------------------------------------------------------------------ cámara
let vista = 'aerea';
const VISTA_INICIO = 'paseo';   // pasajero: vista al abrir y tras 90 s sin uso (antes, la galería)
// Vista aérea: en gestión, más alta y de frente al costado para que el vagón entero quepa entre los paneles
const CAM_AEREA = ES_GESTION ? { pos: new THREE.Vector3(-10.5, 17.5, 14.5), target: new THREE.Vector3(0.4, -0.3, 0) } : { pos: new THREE.Vector3(-9, 8.5, 9), target: new THREE.Vector3(0, 0.6, 0) };
const orbita = new OrbitControls(camera, renderer.domElement);
orbita.enableDamping = true; orbita.maxPolarAngle = Math.PI * 0.38; orbita.minDistance = 2; orbita.maxDistance = 30; // siempre desde arriba
orbita.target.copy(CAM_AEREA.target);
camera.position.copy(CAM_AEREA.pos);
let orbitando = false;
orbita.addEventListener('start', () => { orbitando = true; despertar(); });
orbita.addEventListener('end', () => { orbitando = false; despertar(); });
orbita.addEventListener('change', despertar);
if (ES_PASAJERO) {
  // Pantalla táctil: un dedo gira, dos dedos pellizcan para acercar (sin desplazamiento lateral)
  orbita.enablePan = false;
  orbita.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  orbita.minDistance = 3; orbita.maxDistance = 22;
}

// ruta: puntos que quedan del camino calculado (navegacion.js); iniciado: false = la próxima entrada al paseo empieza en el vestíbulo
const paseo = { yaw: 0, pitch: -0.08, pos: new THREE.Vector3(-HL + 1, 1.6, 0), destino: null, mirarA: null, ruta: [], iniciado: false };

// En la galería el vagón queda detrás de las tarjetas: se dibuja una sola vez y a baja resolución
// (el escalado del navegador lo suaviza como un fondo desenfocado, sin filtros CSS que recalcular).
// Encima, una copia fija y difuminada de ese fotograma: el desenfoque se calcula una vez por dibujo (no en cada
// fotograma ni con filter de CSS), en un lienzo a 1/4 de tamaño que el navegador estira.
const fondoGaleria = ES_PASAJERO ? document.createElement('canvas') : null;
if (fondoGaleria) { fondoGaleria.id = 'fondo-galeria'; fondoGaleria.className = 'oculto'; contenedor.appendChild(fondoGaleria); }
function pintarFondoGaleria() {
  const fuente = renderer.domElement, ctx = fondoGaleria.getContext('2d');
  const w = Math.max(32, Math.round(innerWidth / 4)), h = Math.max(32, Math.round(innerHeight / 4));
  if (fondoGaleria.width !== w || fondoGaleria.height !== h) { fondoGaleria.width = w; fondoGaleria.height = h; }
  if ('filter' in ctx) {
    const m = 8; // margen: el borde difuminado no oscurece las esquinas
    ctx.filter = 'blur(5px)';
    ctx.drawImage(fuente, -m, -m, w + 2 * m, h + 2 * m);
    ctx.filter = 'none';
  } else {
    // Navegadores sin ctx.filter: reducir mucho y volver a estirar ya suaviza
    const a = Math.round(w / 6), b = Math.round(h / 6);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fuente, 0, 0, a, b); ctx.drawImage(fondoGaleria, 0, 0, a, b, 0, 0, w, h);
  }
  fondoGaleria.classList.remove('oculto');
}

// Transición entre vistas (solo pasajero): justo antes de cambiar se copia el último fotograma en un lienzo encima
// del 3D, se cambia de vista por debajo y la copia se desvanece con un leve zoom y desenfoque (0,6 s, solo CSS).
// Sin coste mientras no se cambia de vista. Con «reducir movimiento» o en modo calma, el cambio es directo.
const velo = ES_PASAJERO ? document.createElement('canvas') : null;
if (velo) { velo.id = 'velo-vista'; velo.className = 'oculto'; contenedor.appendChild(velo); }
let veloTimer = 0, vistaIniciada = false;
function capturarVelo(desdeGaleria) {
  if (!velo || reducirMovimiento()) return false;
  const w = Math.max(32, Math.round(innerWidth / 2)), h = Math.max(32, Math.round(innerHeight / 2));
  if (velo.width !== w || velo.height !== h) { velo.width = w; velo.height = h; }
  const ctx = velo.getContext('2d');
  if (desdeGaleria && fondoGaleria && !fondoGaleria.classList.contains('oculto')) ctx.drawImage(fondoGaleria, 0, 0, w, h);
  else { renderer.render(scene, camera); ctx.drawImage(renderer.domElement, 0, 0, w, h); } // mismo turno: la imagen sigue ahí
  clearTimeout(veloTimer);
  velo.classList.remove('oculto', 'saliendo');
  return true;
}
function soltarVelo() {
  pedirRender();
  requestAnimationFrame(() => requestAnimationFrame(() => {   // cuando la vista nueva ya está dibujada
    void velo.offsetWidth; velo.classList.add('saliendo');
    veloTimer = setTimeout(() => velo.classList.add('oculto'), 650);
  }));
}

// Resolución dinámica: si los fotogramas van lentos mientras algo se mueve (p. ej. mirando el vagón a lo largo desde un
// extremo, donde se apilan transparencias y brillos del techo), baja la resolución hasta RES_MIN; si sobra tiempo, la
// sube poco a poco hasta RESOLUCION. Solo cuenta fotogramas seguidos (con el bucle parado no mide nada).
const RES_MIN = TACTIL ? 0.5 : 0.6;
let resDinamica = RESOLUCION, msMedio = 16, ultimoCambioRes = 0;
function medirFotograma(ms, ahora) {
  if (vista === 'galeria' || ms <= 0 || ms > 250) return;
  msMedio += (ms - msMedio) * 0.1;
  if (ahora - ultimoCambioRes < 700) return;
  let nueva = resDinamica;
  if (msMedio > 28 && resDinamica > RES_MIN) nueva = Math.max(RES_MIN, resDinamica - 0.15);        // < ~35 fps
  else if (msMedio < 18 && resDinamica < RESOLUCION) nueva = Math.min(RESOLUCION, resDinamica + 0.05); // > ~55 fps
  if (nueva !== resDinamica) { resDinamica = nueva; ultimoCambioRes = ahora; ajustarResolucion(); sucio = true; }
}
function ajustarResolucion() {
  renderer.setPixelRatio(vista === 'galeria' ? 0.35 : resDinamica);
  renderer.setSize(innerWidth, innerHeight);
}

function ponerVista(v, { camara = null } = {}) {
  if (ES_GESTION) v = 'aerea'; // gestión: solo vista aérea seccionada
  const primera = !vistaIniciada;
  const conVelo = ES_PASAJERO && !primera && v !== vista && capturarVelo(vista === 'galeria');
  vistaIniciada = true;
  const anterior = vista;
  vista = v;
  if (fondoGaleria && v !== 'galeria') fondoGaleria.classList.add('oculto');
  animOrbita = null; orbita.minDistance = ES_PASAJERO ? 3 : 2;  // por si venía del zoom a una pieza
  $$('#selector-vista button').forEach(b => b.classList.toggle('activo', b.dataset.vista === v));
  activarCorte(v === 'aerea');
  orbita.enabled = v === 'aerea';
  if (ES_PASAJERO) {
    galeria?.mostrar(v === 'galeria', primera);   // la primera vez, sin desvanecer
    // Misma entrada escalonada de las tarjetas venga de donde venga (dock, paseo o zoom de la vista aérea)
    if (v === 'galeria' && anterior !== 'galeria') galeria?.entrar();
    document.body.dataset.vista = v;
  }
  ajustarResolucion();
  if (v === 'aerea') { camera.position.copy(CAM_AEREA.pos); orbita.target.copy(CAM_AEREA.target); orbita.update(); }
  else if (v === 'galeria' && camara) {
    // Viene del zoom de la vista aérea: la pieza queda de fondo, desenfocada
    camera.position.copy(camara.pos); camera.lookAt(camara.objetivo);
  }
  else if (v === 'galeria') {
    // Fondo de la galería: el interior del vagón visto desde el vestíbulo, quieto
    camera.position.set(-HL + 1.2, 1.55, 0); camera.lookAt(0, 1.35, 0);
  }
  else {
    // Al volver de la galería (o de la vista aérea) el paseo sigue donde estaba y mirando a donde miraba.
    // Solo se empieza en el vestíbulo la primera vez, tras volver al inicio o si la distribución ha ocupado ese sitio.
    paseo.destino = null; paseo.ruta = []; paseo.mirarA = null;
    if (!paseo.iniciado || !libre(paseo.pos.x, paseo.pos.z)) { paseo.pos.set(-HL + 1.2, 1.6, 0); paseo.yaw = 0; paseo.pitch = -0.08; }
    paseo.iniciado = true;
  }
  aplicarLuz();
  if (conVelo) soltarVelo();
  if (ES_PASAJERO && v === 'galeria') { $('#ayuda-tactil')?.classList.add('oculto'); return; }
  if (ES_PASAJERO) mostrarAyuda(v === 'paseo'
    ? 'Toca el suelo para ir · Arrastra para mirar'
    : 'Toca una pieza · Arrastra para girar');
}
$$('#selector-vista button').forEach(b => b.onclick = () => ponerVista(b.dataset.vista));

// Paredes interiores del vagón: el paseo no sale de la carcasa
function limitarParedes(p) {
  p.x = THREE.MathUtils.clamp(p.x, -HL + 0.4, HL - 0.4);
  p.z = THREE.MathUtils.clamp(p.z, -1.05, 1.05);
}

// Colisiones del paseo (solo pasajero; gestión no tiene paseo): cada módulo, panel o banco es una caja
// en sus propios ejes (así los paneles girados 45° no tapan más de lo que ocupan) agrandada con el radio del pasajero.
const RADIO_PASAJERO = 0.25;
let obstaculos = null;   // se recalculan al cambiar de distribución o de modelo
function calcularObstaculos() {
  const lista = [];
  const objetos = modulosDeGLB ? Object.values(modulos).map(m => m.grupo) : grupoModulos.children;
  const inv = new THREE.Matrix4(), mm = new THREE.Matrix4(), caja = new THREE.Box3(), b = new THREE.Box3();
  objetos.forEach(obj => {
    obj.updateMatrixWorld(true);
    const mundo = new THREE.Box3().setFromObject(obj);
    if (mundo.isEmpty() || mundo.max.y < 0.15) return;           // baldosas y cosas a ras de suelo no frenan
    inv.copy(obj.matrixWorld).invert(); caja.makeEmpty();
    obj.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      // InstancedMesh (bolas del gachapón...): su caja ya incluye todas las instancias; la de la geometría sola
      // queda en el origen del módulo y estiraba el obstáculo hasta el centro del vagón (no se podía pasear)
      let bb;
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); bb = o.boundingBox; }
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb = o.geometry.boundingBox; }
      mm.multiplyMatrices(inv, o.matrixWorld);
      caja.union(b.copy(bb).applyMatrix4(mm));
    });
    if (caja.isEmpty()) return;
    const esc = obj.matrixWorld.getMaxScaleOnAxis() || 1;
    lista.push({ inv: inv.clone(), caja: caja.clone().expandByVector(new THREE.Vector3(RADIO_PASAJERO / esc, 0, RADIO_PASAJERO / esc)) });
  });
  return lista;
}
const _p = new THREE.Vector3();
function libre(x, z) {
  if (!ES_PASAJERO) return true;
  if (!obstaculos) obstaculos = calcularObstaculos();
  return !obstaculos.some(({ inv, caja }) => {
    _p.set(x, 0.5, z).applyMatrix4(inv);
    return _p.x > caja.min.x && _p.x < caja.max.x && _p.z > caja.min.z && _p.z < caja.max.z;
  });
}
// Limita p a las paredes y, si se da la posición anterior, impide atravesar muebles: si choca,
// intenta deslizarse a lo largo del obstáculo y, si no puede, se queda donde estaba. Devuelve false si chocó.
function limitar(p, desde) {
  limitarParedes(p);
  if (!desde || libre(p.x, p.z)) return true;
  if (libre(p.x, desde.z)) p.z = desde.z;
  else if (libre(desde.x, p.z)) p.x = desde.x;
  else { p.x = desde.x; p.z = desde.z; }
  return false;
}

// Búsqueda de camino: el grafo se rehace (sin prisa, al primer toque) tras cambiar de distribución o de modelo
const nav = ES_PASAJERO ? crearNavegacion({ libre, limites: { x0: -HL + 0.4, x1: HL - 0.4, z0: -1.05, z1: 1.05 } }) : null;
let navSucio = true;
function caminarHasta(x, z) {
  if (navSucio) { nav.reconstruir(puntosRutaDe([grupoVagon, grupoModulos])); navSucio = false; }
  const pts = nav.camino(paseo.pos, { x, z });
  if (!pts?.length) { paseo.destino = new THREE.Vector3(x, 1.6, z); limitar(paseo.destino); paseo.ruta = []; return; } // sin camino: como antes
  paseo.ruta = pts.map(p => new THREE.Vector3(p.x, 1.6, p.z));
  paseo.destino = paseo.ruta.shift();
}

// Devuelve true mientras el paseo siga en movimiento (camina o gira hacia un punto)
function moverPaseo(dt) {
  const antes = paseo.pos.clone();
  if (paseo.destino) {
    const intermedio = paseo.ruta.length > 0;
    // Puntos intermedios del camino: velocidad constante (sin frenar en cada esquina). Último punto: llega frenando.
    const d = paseo.destino.clone().sub(paseo.pos);
    if (intermedio) d.clampLength(0, 1.8 * dt); else d.multiplyScalar(Math.min(1, dt * 2.5)).clampLength(0, 3 * dt); // pasos cortos: no se "salta" un panel fino
    paseo.pos.add(d);
    if (paseo.pos.distanceTo(paseo.destino) < (intermedio ? 0.06 : 0.02)) paseo.destino = paseo.ruta.shift() || null;
  } else paseo.ruta = [];
  if (paseo.mirarA) {
    const d = paseo.mirarA.clone().sub(paseo.pos);
    const yaw = Math.atan2(d.z, d.x), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    let dy = yaw - paseo.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    paseo.yaw += dy * Math.min(1, dt * 3); paseo.pitch += (pitch - paseo.pitch) * Math.min(1, dt * 3);
    if (Math.abs(dy) < 0.002 && Math.abs(pitch - paseo.pitch) < 0.002) paseo.mirarA = null;
  }
  if (!limitar(paseo.pos, antes) && paseo.destino && paseo.pos.distanceTo(antes) < 0.002) { paseo.destino = null; paseo.ruta = []; } // atascado contra un mueble
  camera.position.copy(paseo.pos);
  camera.lookAt(paseo.pos.clone().add(new THREE.Vector3(Math.cos(paseo.yaw) * Math.cos(paseo.pitch), Math.sin(paseo.pitch), Math.sin(paseo.yaw) * Math.cos(paseo.pitch))));
  return !!(paseo.destino || paseo.mirarA);
}

// Gestos sobre la escena (ratón y táctil):
//  - tocar/clic: abre la tarjeta de un módulo (pasajero), selecciona un elemento de la capa activa (gestión)
//    o, en el paseo, camina hasta el punto del suelo
//  - arrastrar con un dedo: mirar alrededor (paseo); en la vista aérea gira OrbitControls
//  - pellizcar con dos dedos: avanzar/retroceder (paseo); en la vista aérea acerca OrbitControls
const ray = new THREE.Raycaster();
const dedos = new Map();   // pointerId -> {x, y}
let pulsado = null, pellizco = null;
const distDedos = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
renderer.domElement.addEventListener('pointerdown', e => {
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (dedos.size === 1) {
    pulsado = { x: e.clientX, y: e.clientY, yaw: paseo.yaw, pitch: paseo.pitch, mov: 0, tactil: e.pointerType === 'touch' };
  } else {
    pulsado = null; // con dos dedos ya no es un toque
    if (dedos.size === 2) pellizco = { d: distDedos() };
  }
});
addEventListener('pointermove', e => {
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pellizco && dedos.size === 2 && vista === 'paseo') {
    const d = distDedos(), delta = d - pellizco.d;
    if (Math.abs(delta) > 2) {
      const dir = new THREE.Vector3(Math.cos(paseo.yaw), 0, Math.sin(paseo.yaw));
      const antes = paseo.pos.clone();
      paseo.pos.addScaledVector(dir, delta * 0.01); limitar(paseo.pos, antes);
      paseo.destino = null; paseo.ruta = []; paseo.mirarA = null; pellizco.d = d;
      despertar();
    }
    return;
  }
  if (!pulsado) return;
  const dx = e.clientX - pulsado.x, dy = e.clientY - pulsado.y;
  pulsado.mov = Math.max(pulsado.mov, Math.hypot(dx, dy));
  if (vista === 'paseo' && pulsado.mov > 6) {
    const k = pulsado.tactil ? 0.006 : 0.004; // en táctil, el dedo "arrastra" el paisaje
    paseo.mirarA = null; paseo.destino = null; paseo.ruta = [];
    paseo.yaw = pulsado.yaw + dx * k * (pulsado.tactil ? -1 : 1);
    paseo.pitch = THREE.MathUtils.clamp(pulsado.pitch + dy * k * (pulsado.tactil ? 1 : -1), -1.1, 1.1);
    despertar();
  }
});
const soltarDedo = e => {
  dedos.delete(e.pointerId);
  if (dedos.size < 2) pellizco = null;
  if (e.type === 'pointerup' && pulsado && pulsado.mov < (pulsado.tactil ? 12 : 5) && e.target === renderer.domElement) clicEscena(e);
  if (dedos.size === 0) pulsado = null;
};
addEventListener('pointerup', soltarDedo);
addEventListener('pointercancel', soltarDedo);
renderer.domElement.addEventListener('wheel', e => {
  if (vista !== 'paseo') return;
  const dir = new THREE.Vector3(Math.cos(paseo.yaw), 0, Math.sin(paseo.yaw));
  paseo.destino = paseo.pos.clone().addScaledVector(dir, -Math.sign(e.deltaY) * 0.6); limitar(paseo.destino); paseo.ruta = [];
  paseo.mirarA = null; despertar();
}, { passive: true });
addEventListener('contextmenu', e => { if (ES_PASAJERO) e.preventDefault(); });

function clicEscena(e) {
  const p = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(p, camera);
  let hits = ray.intersectObjects([grupoModulos, grupoVagon], true);
  // En la vista aérea el vagón está cortado: lo que hay por encima del corte no se puede tocar,
  // salvo los módulos (no se cortan) y los elementos que la capa activa de gestión resalta (raíles, sensores...).
  if (vista === 'aerea') hits = hits.filter(h => h.point.y <= CORTE || h.object.userData.resaltado || h.object.userData.modulo !== undefined);
  hits = hits.filter(h => h.object.visible);
  const h = hits[0];
  if (!h) { gestion?.clic(null); return; }
  if (ES_GESTION) { gestion.clic(h, e); return; }
  let o = h.object; while (o && !o.userData.modulo) o = o.parent;
  if (o && o.userData.modulo === 'MOD_08' && modulos.MOD_08) { boingGachapon(); return; }   // gachapón: rebote y sonido
  if (o && modulos[o.userData.modulo] && fichaPorId[o.userData.modulo]?.tarjeta !== false) { abrirEnGaleria(o.userData.modulo); return; }
  if (vista === 'paseo' && (h.object.name === 'suelo' || h.point.y < 0.05)) {
    caminarHasta(h.point.x, h.point.z); paseo.mirarA = null;
    marcarDestino(e.clientX, e.clientY); despertar();
  }
}

// ------------------------------------------------------------------ gachapón: «boing» y sonido de feria
// Al tocar MOD_08 (paseo o vista aérea) el módulo rebota con un squash & stretch amortiguado (~1,3 s) desde su base:
// s_y = 1 + 0,28·e^(-4t)·sen(22t), s_x = s_z = 1/√s_y (conserva el volumen). Sin animación con «reducir movimiento»
// o en modo calma. El sonido (Web Audio, sin archivos) solo suena fuera del modo calma.
const BOING_DURACION = 1.3;
let boing = null, audioFeria = null;
function boingGachapon() {
  const g = modulos.MOD_08?.grupo; if (!g) return;
  if (!calma) sonidoFeria();
  if (reducirMovimiento()) return;
  if (!boing || boing.grupo !== g) {
    const padre = g.parent; padre.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(g), base = new THREE.Vector3((caja.min.x + caja.max.x) / 2, caja.min.y, (caja.min.z + caja.max.z) / 2);
    boing = { grupo: g, pos0: g.position.clone(), esc0: g.scale.clone(), pivote: padre.worldToLocal(base) };
  }
  boing.t0 = performance.now();
  despertar();
}
// Avanza el rebote; devuelve true mientras siga
function moverBoing() {
  if (!boing?.t0) return false;
  const t = Math.max(0, (performance.now() - boing.t0) / 1000), { grupo: g, pos0, esc0, pivote } = boing;
  const fin = t >= BOING_DURACION;
  const sy = fin ? 1 : 1 + 0.28 * Math.exp(-4 * t) * Math.sin(22 * t), sx = 1 / Math.sqrt(sy);
  const S = new THREE.Vector3(sx, sy, sx);
  g.scale.copy(esc0).multiply(S);
  g.position.copy(pivote).add(pos0.clone().sub(pivote).multiply(S));   // escala desde la base: no se hunde ni flota
  sucio = true;
  if (fin) boing.t0 = 0;
  return !fin;
}
// Sonido corto de máquina de cápsulas: carraca de la manivela, «clonc» de la cápsula y un arpegio de feria
function sonidoFeria() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    audioFeria = audioFeria || new AC();
    const ac = audioFeria; if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + 0.02, salida = ac.createGain();
    salida.gain.value = 0.22; salida.connect(ac.destination);
    const tono = (f, t, dur, tipo = 'square', vol = 0.5, fFin = f) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = tipo; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(fFin, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(salida); o.start(t); o.stop(t + dur + 0.02);
    };
    for (let k = 0; k < 6; k++) tono(1800 - k * 60, t0 + k * 0.045, 0.025, 'square', 0.35);   // carraca
    tono(220, t0 + 0.3, 0.18, 'triangle', 0.9, 90);                                          // cápsula que cae
    [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => tono(f, t0 + 0.45 + k * 0.08, 0.16, 'triangle', 0.55)); // arpegio
    tono(1046.5, t0 + 0.77, 0.35, 'sine', 0.4, 1568);                                        // brillo final
  } catch { /* sin audio: no pasa nada */ }
}

// ------------------------------------------------------------------ módulos: centro y resaltado
function centroModulo(id) {
  const caja = new THREE.Box3().setFromObject(modulos[id].grupo);
  return caja.getCenter(new THREE.Vector3());
}
// Resaltado suave de un módulo (pasajero: intervención de próxima parada). Sin animación: no obliga a redibujar.
function resaltarSuave(id, on) {
  const m = modulos[id]; if (!m) return;
  m.grupo.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive && o.userData.emisivoBase !== undefined) {
      o.material.emissive.setHex(on ? 0xc98a4b : o.userData.emisivoBase);
      o.material.emissiveIntensity = on ? 0.28 : o.userData.emisivoInt;
    }
  });
  pedirRender();
}
// Pasajero: del paseo o la vista aérea a la galería, con la tarjeta del módulo ya abierta
function abrirEnGaleria(id) {
  if (!galeria) return;
  if (vista === 'aerea' && modulos[id]) { zoomYGaleria(id); return; }
  galeria.ir(id, { instantaneo: true });   // antes de mostrarla: la entrada empieza por esta tarjeta
  ponerVista('galeria');
}
// Vista aérea: al tocar una pieza la cámara se acerca hasta ella y después aparecen las tarjetas de la galería poco a poco.
// La cámara acaba dentro del vagón (bajo el techo), así al quitar el corte la pieza sigue de fondo, desenfocada.
const reducirMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches || calma;
let zoomEnCurso = false;
function zoomYGaleria(id) {
  if (zoomEnCurso) return;
  const caja = new THREE.Box3().setFromObject(modulos[id].grupo), c = caja.getCenter(new THREE.Vector3());
  const objetivo = new THREE.Vector3(c.x, caja.max.y - 0.12, c.z);
  const dir = camera.position.clone().sub(objetivo); dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(-1, 0, 0);
  const pos = objetivo.clone().addScaledVector(dir.normalize(), 1.5);
  pos.y = Math.min(2.05, objetivo.y + 0.85);
  pos.x = THREE.MathUtils.clamp(pos.x, -HL + 0.4, HL - 0.4); pos.z = THREE.MathUtils.clamp(pos.z, -1.15, 1.15);
  const llegar = () => {
    zoomEnCurso = false;
    galeria.ir(id, { instantaneo: true });
    ponerVista('galeria', { camara: { pos, objetivo } });
  };
  if (reducirMovimiento()) { llegar(); return; }
  zoomEnCurso = true;
  $('#etiquetas')?.classList.add('oculto');
  orbita.minDistance = 0.3;
  animarOrbita(objetivo, pos, { duracion: 1.3, alLlegar: () => { $('#etiquetas')?.classList.remove('oculto'); llegar(); } });
}

// Círculo que confirma dónde se ha tocado (paseo del pasajero, selección en gestión)
let marcaTimer = null;
function marcarDestino(x, y) {
  const m = $('#marca-destino'); if (!m) return;
  m.style.left = x + 'px'; m.style.top = y + 'px';
  m.classList.remove('oculto'); void m.offsetWidth; m.classList.add('activa');
  clearTimeout(marcaTimer); marcaTimer = setTimeout(() => { m.classList.remove('activa'); m.classList.add('oculto'); }, 700);
}
let ayudaTimer = null;
function mostrarAyuda(txt) {
  const a = $('#ayuda-tactil'); if (!a) return;
  a.textContent = txt; a.classList.remove('oculto');
  clearTimeout(ayudaTimer); ayudaTimer = setTimeout(() => a.classList.add('oculto'), 7000);
}

let animOrbita = null;
// Sin duración: se acerca de forma exponencial (como siempre). Con duración (s): recorrido fijo con aceleración suave, igual en cualquier equipo.
function animarOrbita(target, pos, { duracion = 0, alLlegar = null } = {}) {
  animOrbita = { target, pos, duracion, alLlegar, t0: performance.now(), desdeT: orbita.target.clone(), desdeP: camera.position.clone() };
  despertar();
}

// Etiquetas numeradas sobre los módulos
let etiquetas = [];
function rehacerEtiquetas() {
  const cont = $('#etiquetas'); cont.innerHTML = ''; etiquetas = [];
  Object.entries(modulos).forEach(([id, m]) => {
    if (ES_PASAJERO && m.ficha.tarjeta === false) return;   // el gachapón no lleva número ni tarjeta en el pasajero
    const el = document.createElement('div'); el.className = 'etiqueta'; el.dataset.id = id;
    el.innerHTML = `<div class="num">${m.ficha.n}</div><span class="t">${m.ficha.titulo}</span>`;
    el.onclick = () => ES_PASAJERO ? abrirEnGaleria(id) : gestion.seleccionarModulo(id, { acercar: true });
    if (interv?.ficha === id) el.classList.add('intervencion');
    if (gestion?.seleccionModulo === id) el.classList.add('activo');
    cont.appendChild(el);
    const c = centroModulo(id); const caja = new THREE.Box3().setFromObject(m.grupo);
    etiquetas.push({ el, pos: new THREE.Vector3(c.x, Math.min(caja.max.y + 0.25, 1.95), c.z) });
  });
  pedirRender();
}
function moverEtiquetas() {
  const v = new THREE.Vector3();
  const visibles = ES_GESTION ? gestion?.capa === 'modulos' : vista !== 'galeria';
  etiquetas.forEach(({ el, pos }) => {
    if (!visibles) { el.style.display = 'none'; return; }
    v.copy(pos).project(camera);
    const dentro = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    const dist = camera.position.distanceTo(pos);
    el.style.display = dentro && (vista === 'aerea' || dist < 9) ? 'flex' : 'none';
    el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
  });
}

// ------------------------------------------------------------------ voz (solo pasajero)
let vozActiva = true, calma = false, hablando = false;
let voces = [];
const cargarVoces = () => { voces = speechSynthesis?.getVoices?.() || []; };
if ('speechSynthesis' in window) { cargarVoces(); speechSynthesis.onvoiceschanged = cargarVoces; }
let audioActual = null;
function callar() {
  hablando = false;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (audioActual) { audioActual.pause(); audioActual = null; }
}
function hablar(f, alTerminar) {
  callar();
  const fin = () => { if (!hablando) return; hablando = false; alTerminar && alTerminar(); };
  hablando = true;
  if (f.audio) {
    audioActual = new Audio(f.audio); audioActual.volume = calma ? 0.4 : 1;
    audioActual.onended = fin;
    audioActual.play().catch(fin);
    return;
  }
  if (!('speechSynthesis' in window)) { hablando = false; return; }
  const u = new SpeechSynthesisUtterance(`${f.titulo}. ${f.texto}`);
  u.lang = 'es-ES';
  u.voice = voces.find(v => v.lang === 'es-ES') || voces.find(v => v.lang?.startsWith('es')) || null;
  u.volume = calma ? 0.4 : 1; u.rate = calma ? 0.9 : 1;
  u.onend = fin; u.onerror = fin;
  speechSynthesis.speak(u);
}
function ponerVoz(v) {
  vozActiva = v; const b = $('#btn-voz');
  if (b) { b.textContent = v ? 'Narraciones automáticas: sí' : 'Narraciones automáticas: no'; b.setAttribute('aria-pressed', v); }
  if (!v) callar();
}
on('#btn-voz', 'click', () => ponerVoz(!vozActiva));

function ponerPerfil(p) {
  perfilActual = p; calma = p === 'calma';
  document.body.classList.toggle('calma', calma);
  $('#btn-calma')?.classList.toggle('activo', calma);
  $('#btn-calma')?.setAttribute('aria-pressed', calma);
  if (calma && interv) pildora?.mostrar({ ...datosPildora(interv), pulso: false });
  aplicarLuz();
  gestion?.perfilCambiado(p);
}
// El modo calma del pasajero solo cambia su pantalla; el perfil de ambiente de gestión cambia el vagón
let calmaPasajero = false;
on('#btn-calma', 'click', () => { calmaPasajero = !calma; ponerPerfil(calmaPasajero ? 'calma' : perfilVagon); });
let perfilVagon = 'dia';
const NOMBRES_PERFIL = { dia: 'Día', noche: 'Noche', calma: 'Calma (TEA)' };
function ponerPerfilVagon(p) { perfilVagon = p; ponerPerfil(p); registrar(`Escena de iluminación: ${NOMBRES_PERFIL[p]}`); emitirEstado(); }
function ponerIntensidad(v, { emitir = true } = {}) { intensidad = THREE.MathUtils.clamp(v, 0.2, 1); aplicarLuz(); if (emitir) emitirEstado(); }

// ------------------------------------------------------------------ viaje y sensores
const viaje = new Viaje(CFG);
const sensores = new Sensores(CFG);
let enMarcha = false;
const horaBase = (() => { const [h, m] = (CFG.proyecto?.horaSalida || '10:00').split(':').map(Number); return h * 60 + m; })();
const hora = (t) => { const x = Math.round(horaBase + t); return `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

function construirPista() {
  const pista = $('#pista');
  viaje.paradas.forEach((p, k) => {
    const x = (p.minuto / viaje.fin) * 100;
    const d = document.createElement('div'); d.className = 'parada'; d.style.left = x + '%'; d.dataset.k = k; pista.appendChild(d);
    const n = document.createElement('div'); n.className = 'parada-nombre' + (k === 0 ? ' primera' : k === viaje.paradas.length - 1 ? ' ultima' : '');
    n.style.left = x + '%'; n.textContent = p.nombre; n.dataset.k = k; pista.appendChild(n);
  });
  (CFG.puntosInteres || []).forEach(p => {
    const d = document.createElement('div'); d.className = 'poi'; d.style.left = (p.minuto / viaje.fin) * 100 + '%'; d.title = p.nombre; pista.appendChild(d);
  });
  if (ES_GESTION) pista.addEventListener('click', e => {
    const k = e.target.dataset?.k;
    if (k !== undefined) { saltarA(viaje.paradas[k].minuto); return; } // clic en una estación: salto directo
    const r = pista.getBoundingClientRect();
    saltarA(((e.clientX - r.left) / r.width) * viaje.fin);
  });
}
function saltarA(t) { viaje.saltar(t); actualizarViajeUI(); emitirEstado(); gestion?.actualizar(viaje.estado(), true); }
// Salto directo entre estaciones (gestión)
function saltarEstacion(d) {
  const P = viaje.paradas, t = viaje.t;
  const k = d > 0 ? P.findIndex(p => p.minuto > t + 0.01) : P.map(p => p.minuto < t - 0.01).lastIndexOf(true);
  if (k >= 0) saltarA(P[k].minuto);
}
on('#btn-est-ant', 'click', () => saltarEstacion(-1));
on('#btn-est-sig', 'click', () => saltarEstacion(1));

function textoPlay() {
  const b = $('#btn-play'); if (!b) return;
  b.innerHTML = enMarcha ? '❚❚ Pausar' : viaje.t >= viaje.fin ? '↺ Repetir' : viaje.t > 0 ? '▶ Continuar' : '▶ Iniciar';
  b.setAttribute('aria-pressed', enMarcha);
}
on('#btn-play', 'click', () => {
  if (viaje.t >= viaje.fin) { viaje.saltar(0); sensores.ocupacion = 4; sensores.objetivo = 6; }
  enMarcha = !enMarcha;
  if (enMarcha && viaje.t === 0) registrar(`Salida desde ${viaje.paradas[0].nombre}`);
  textoPlay(); emitirEstado();
});
// Minutos de viaje simulados por minuto real: x1 = tiempo real. En el pasajero lo marca gestión (o x10 en la demostración).
let factorViaje = 10;
$$('#sel-velocidad [data-factor]').forEach(b => b.addEventListener('click', () => {
  factorViaje = Number(b.dataset.factor);
  $$('#sel-velocidad [data-factor]').forEach(x => x.classList.toggle('activo', x === b));
  registrar(`Velocidad de simulación: x${factorViaje}`); emitirEstado();
}));

// ------------------------------------------------------------------ intervenciones geolocalizadas (pasajero)
// Al acercarse a una parada sale una píldora arriba (Próxima parada · Pieza) y el módulo se resalta suavemente.
// No mueve la cámara ni tapa la escena; se oculta sola al dejar atrás la estación. Una sola píldora: si llega
// otra intervención, se actualiza su contenido. Voz automática solo a x1, fuera del modo calma y con narraciones activas.
let interv = null, vozPendiente = null;
const narracionAutomatica = () => vozActiva && !calma && factorViaje <= 1;
function datosPildora(d) {
  const f = fichaPorId[d.ficha];
  const llegando = d.k !== undefined && viaje.estado().enEstacion && viaje.estado().k === d.k;
  return { etiqueta: d.tipo === 'poi' ? 'Al paso' : llegando ? 'En estación' : 'Próxima parada', lugar: d.nombre, pieza: f?.titulo || '', pulso: !calma };
}
function activarIntervencion(d) {
  const f = fichaPorId[d.ficha]; if (!f || f.tarjeta === false || !pildora) return;   // MOD_08 nunca es parada ni aviso
  const nueva = !interv || interv.ficha !== d.ficha;
  if (interv && nueva) resaltarSuave(interv.ficha, false);
  interv = d;
  pildora.mostrar(datosPildora(d));
  resaltarSuave(d.ficha, true);
  galeria?.marcarAhora(d.ficha, d.tipo === 'poi' ? 'Al paso' : 'Próxima parada');
  $$('.etiqueta').forEach(el => el.classList.toggle('intervencion', el.dataset.id === d.ficha));
  if (nueva && narracionAutomatica()) narrarAuto(f);
}
// Si ya está sonando una narración, la nueva espera a que acabe (no se cortan ni se pisan)
function narrarAuto(f) {
  if (hablando) { vozPendiente = f.id; return; }
  hablar(f, () => {
    const p = vozPendiente; vozPendiente = null;
    if (p && interv?.ficha === p && narracionAutomatica()) setTimeout(() => narrarAuto(fichaPorId[p]), 700);
  });
}
function terminarIntervencion({ cortarVoz = false } = {}) {
  if (!interv) return;
  resaltarSuave(interv.ficha, false);
  interv = null; vozPendiente = null;
  pildora?.ocultar();
  galeria?.marcarAhora(null);
  $$('.etiqueta.intervencion').forEach(el => el.classList.remove('intervencion'));
  if (cortarVoz) callar();
}
function revisarIntervencion() {
  if (interv && viaje.t >= interv.hastaT) terminarIntervencion();
}
// Intervención de la próxima parada con pieza (también la que lanza gestión a mano)
function intervencionProxima() {
  const P = viaje.paradas, k = P.findIndex(p => p.minuto > viaje.t && p.ficha && fichaPorId[p.ficha]?.tarjeta !== false);
  if (k < 0) return null;
  return { ficha: P[k].ficha, tipo: 'parada', k, nombre: P[k].nombre, hastaT: viaje.salida(k) };
}

function procesarEvento(e) {
  if (e.tipo === 'aviso') {
    const f = fichaPorId[e.ficha];
    registrar(`Intervención geolocalizada: ${f?.titulo} (${e.parada.nombre} en ${e.faltan} min)`, 'auto');
    if (ES_PASAJERO) activarIntervencion({ ficha: e.ficha, tipo: 'parada', k: e.k, nombre: e.parada.nombre, hastaT: viaje.salida(e.k) });
  } else if (e.tipo === 'poi') {
    registrar(`Punto de interés: ${e.poi.nombre}`, 'auto');
    if (ES_PASAJERO) activarIntervencion({ ficha: e.ficha, tipo: 'poi', nombre: e.poi.nombre, hastaT: e.poi.minuto + 3 });
  } else if (e.tipo === 'llegada') {
    const final = e.k === viaje.paradas.length - 1;
    registrar(`Llegada a ${e.parada.nombre} · puertas abiertas`);
    sensores.trasParada(e.k, final);
    if (ES_PASAJERO) {
      if (interv && interv.k === e.k) pildora.mostrar({ ...datosPildora(interv), etiqueta: 'En estación' });
      else if (!interv) mostrarAviso(`${e.parada.nombre}`, 5000);
    }
    if (final) {
      enMarcha = false; textoPlay();
      if (ES_PASAJERO && !sincronizado()) setTimeout(reiniciarViajeDemo, 20000); // demostración en bucle
    }
  } else if (e.tipo === 'salida') {
    if (e.k > 0) registrar(`Salida de ${e.parada.nombre} · puertas cerradas`);
    sensores.trasParada(e.k, false);
  }
}

let avisoTimer = null;
function mostrarAviso(html, ms) {
  const a = $('#aviso'); a.innerHTML = html; a.classList.remove('oculto');
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => a.classList.add('oculto'), ms);
}
function alertaSuave(txt) { mostrarAviso(txt, 6000); }

function actualizarViajeUI() {
  const est = viaje.estado();
  const pct = (viaje.t / viaje.fin) * 100;
  $('#pista-relleno').style.width = pct + '%';
  $('#tren-marca').style.left = pct + '%';
  $$('.parada').forEach(d => d.classList.toggle('pasada', viaje.paradas[d.dataset.k].minuto <= viaje.t));
  $('#v-hora').textContent = hora(viaje.t);
  $('#v-prox').textContent = est.enEstacion && est.actual
    ? (est.prox ? `En ${est.actual.nombre}` : `Final: ${est.actual.nombre}`)
    : `Próxima: ${est.prox.nombre} en ${Math.ceil(est.faltan)} min`;
  const chip = $('#chip-viaje');
  if (chip) { chip.textContent = est.enEstacion && est.actual ? '' : `Próxima parada en: ${Math.ceil(est.faltan)} min`; chip.title = $('#v-prox').textContent; }
  return est;
}

// ------------------------------------------------------------------ registro y control (gestión)
const registroUl = $('#registro');
function registrar(txt, clase = '') {
  if (!registroUl) return;
  const li = document.createElement('li'); if (clase) li.className = clase;
  li.innerHTML = `<time>${hora(viaje?.t || 0)}</time>${txt}`;
  registroUl.prepend(li);
  while (registroUl.children.length > 30) registroUl.lastChild.remove();
}

async function cambiarDistribucion(id) {
  // La distribución que ya está puesta no se rehace: si los módulos vienen del vagon.glb, rehacerla los cambiaría
  // por las maquetas de prueba y no habría forma de volver.
  if (id === distribucionActual) { gestion?.distribucionCambiada(); return; }
  const url = CFG.modelo?.distribuciones?.[id];
  const nombre = CFG.distribuciones.find(d => d.id === id)?.nombre || id;
  if (modulosDeGLB && url && !ES_ARCHIVO) {
    try { usarModulosGLB(await cargarURL(url), id); galeria?.rehacerPiezas(); registrar(`Distribución cambiada a «${nombre}»`); gestion?.distribucionCambiada(); return; } catch { /* sigue */ }
  }
  if (modulosDeGLB && grupoVagon.name === 'vagon_glb' && !url) {
    // El modelo cargado traía sus propios módulos: se vuelve a los de prueba
    modulosDeGLB = false;
  }
  construirDistribucion(id);
  registrar(`Distribución cambiada a «${nombre}»`);
  gestion?.distribucionCambiada();
}

function alternarVentilacion() {
  sensores.ventReforzada = !sensores.ventReforzada; sensores.ventAuto = false;
  registrar(`Orden enviada al vagón: ventilación ${sensores.ventReforzada ? 'reforzada' : 'normal'}`);
}

let ultimaAlertaAforo = -99;
function reglasAutomaticas() {
  const s = sensores;
  if (s.co2 > 800 && !s.ventReforzada) { s.ventReforzada = true; s.ventAuto = true; registrar('Automático: CO₂ por encima de 800 ppm → ventilación reforzada', 'auto'); }
  if (s.ventAuto && s.co2 < 600) { s.ventReforzada = false; s.ventAuto = false; registrar('Automático: CO₂ normalizado → ventilación normal', 'auto'); }
  if (s.ocupacion > s.aforo * 0.9 && viaje.t - ultimaAlertaAforo > 15) { ultimaAlertaAforo = viaje.t; registrar('Aforo casi completo: aviso en las pantallas de los coches contiguos', 'auto'); }
}

// ------------------------------------------------------------------ enlace entre las dos webs
// Si gestión y pasajero están abiertas en el mismo navegador (p. ej. para la presentación),
// la web del pasajero sigue el viaje, la distribución, la iluminación y los avisos que marca gestión,
// y gestión ve un latido de la pantalla del pasajero. En el tren real esto llegaría del servidor del vagón por la red IoT.
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('agora-gemelo') : null;
let ultimoMensaje = -1e9, perfilRecibido = null, distRecibida = null, ultimaEmision = 0, ultimoLatido = -1e9;
const sincronizado = () => performance.now() - ultimoMensaje < 4000;
const pasajeroConectado = () => performance.now() - ultimoLatido < 5000;
function emitirAmbiente() { if (canal && ES_GESTION) canal.postMessage({ tipo: 'ambiente', ...ambiente.estado }); }
function cambiarAmbiente(parcial) { ambiente.cambiar(parcial); emitirAmbiente(); despertar(); }
function emitirEstado() {
  if (!canal || ES_PASAJERO) return;
  ultimaEmision = performance.now();
  canal.postMessage({ tipo: 'estado', t: viaje.t, enMarcha, factor: factorViaje, perfil: perfilVagon, dist: distribucionActual, intensidad });
}
// Gestión: lanza en la pantalla del pasajero el aviso de la próxima estación
function enviarIntervencion() {
  const d = intervencionProxima();
  if (!d) { alertaSuave('No quedan paradas con pieza asociada en este viaje'); return null; }
  canal?.postMessage({ tipo: 'intervencion', ficha: d.ficha, k: d.k, nombre: d.nombre });
  const f = fichaPorId[d.ficha];
  registrar(`Aviso enviado a la pantalla del pasajero: ${d.nombre} · ${f.titulo}`);
  mostrarAviso(`Aviso enviado al pasajero: <b>${d.nombre}</b> · ${f.titulo}`, 3500);
  return d;
}
if (canal && ES_PASAJERO) {
  canal.onmessage = async ({ data: m }) => {
    if (!m || m.tipo === 'latido') return;
    ultimoMensaje = performance.now();
    if (m.tipo === 'ambiente') { const { tipo, ...e } = m; ambiente.cambiar(e); despertar(); return; }
    if (m.tipo === 'intervencion') {
      activarIntervencion({ ficha: m.ficha, tipo: 'parada', k: m.k, nombre: m.nombre, hastaT: m.k !== undefined ? viaje.salida(m.k) : viaje.t + 5 });
      return;
    }
    // estado (los mensajes sin «tipo» son de una versión anterior de gestión)
    const d = m.t - viaje.t;
    if (d > 0 && d < 3) viaje.avanzar(d).forEach(procesarEvento);       // pequeño retraso: se ponen al día los avisos
    else if (Math.abs(d) > 0.5) { viaje.saltar(m.t); terminarIntervencion(); }
    enMarcha = m.enMarcha; factorViaje = m.factor;
    if (m.perfil !== perfilRecibido) { perfilRecibido = perfilVagon = m.perfil; if (!calmaPasajero) ponerPerfil(m.perfil); }
    if (m.intensidad !== undefined && m.intensidad !== intensidad) ponerIntensidad(m.intensidad, { emitir: false });
    if (m.dist !== distRecibida) { distRecibida = m.dist; if (m.dist !== distribucionActual) await cambiarDistribucion(m.dist); }
  };
  const latido = () => canal.postMessage({ tipo: 'latido', app: 'pasajero' });
  latido(); setInterval(latido, 2000);
}
if (canal && ES_GESTION) {
  canal.onmessage = ({ data: m }) => {
    if (m?.tipo !== 'latido') return;
    const antes = pasajeroConectado();
    ultimoLatido = performance.now();
    if (!antes) { emitirEstado(); emitirAmbiente(); gestion?.actualizar(viaje.estado(), true); } // recién conectada: se le manda el estado ya
  };
}

// ------------------------------------------------------------------ kiosco (solo pasajero)
// Sin gestión conectada, el viaje de demostración arranca solo (a x10) y se repite.
function reiniciarViajeDemo() {
  if (sincronizado()) return;
  terminarIntervencion();
  viaje.saltar(0); sensores.ocupacion = 4; sensores.objetivo = 6; enMarcha = true; factorViaje = 10;
}
const INACTIVIDAD_MS = 90 * 1000; // tras 90 s sin tocar la pantalla, vuelve al inicio
let ultimoToque = performance.now();
let enInicio = true; // ya está en la primera tarjeta sin que nadie la toque: no hace falta reiniciar otra vez
function volverAlInicio({ bienvenida = false } = {}) {
  const reiniciar = () => {
    callar();
    if (ES_PASAJERO) {
      $('#panel-audio')?.classList.add('oculto'); $('#btn-audio')?.setAttribute('aria-expanded', 'false');
      galeria?.cerrarAmpliada(); galeria?.ir(0, { instantaneo: true }); ponerVista(VISTA_INICIO); enInicio = true;
    } else ponerVista('aerea');
    calmaPasajero = false; ponerPerfil(perfilVagon);
    paseo.iniciado = false;  // la próxima vez que alguien pasee, empieza en el vestíbulo
    ponerVoz(true);
  };
  // Tras la inactividad se repite la entradilla del logo; la web se reinicia cuando ya está tapada.
  if (bienvenida && ES_PASAJERO) reproducirEntradilla({ alCubrir: reiniciar }); else reiniciar();
}
if (ES_PASAJERO) {
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { ultimoToque = performance.now(); enInicio = false; }, true));
  setInterval(() => {
    const libreT = performance.now() - ultimoToque > INACTIVIDAD_MS;
    if (libreT && !hablando && !enInicio) volverAlInicio({ bienvenida: true });
  }, 5000);
}

// ------------------------------------------------------------------ web del pasajero: galería, dock y audio
function subtituloFicha(f) {
  const p = CFG.paradas.find(x => x.ficha === f.id), poi = (CFG.puntosInteres || []).find(x => x.ficha === f.id);
  const partes = [p && f.lugar && f.lugar.includes(p.nombre) ? '' : f.lugar];
  if (p) partes.push(`Parada de ${p.nombre} · ${hora(p.minuto)}`);
  else if (poi) partes.push(`Al paso: ${poi.nombre}`);
  return partes.filter(Boolean).join(' · ');
}
// Pieza que se ve en la tarjeta: el módulo del .glb si lo hay; si no, la maqueta de prueba
function piezaDe(id) {
  if (modulosDeGLB && modulos[id]) {
    const c = modulos[id].grupo.clone(true); c.position.set(0, 0, 0); return c;
  }
  const f = fichaPorId[id];
  return maqueta(f?.maqueta || 'horreo', M);
}
function verPieza(id) { if (vista === 'galeria') galeria.ir(id); else abrirEnGaleria(id); }
function iniciarPasajero() {
  $$('[data-icono]').forEach(el => { el.innerHTML = ICONO[el.dataset.icono] || ''; });
  galeria = crearGaleria({
    fichas: CFG.fichas.filter(f => f.tarjeta !== false).map(f => fichaPorId[f.id]),   // tarjeta: false = sin tarjeta (gachapón)
    piezaDe, subtitulo: subtituloFicha,
    alEscuchar: f => hablar(f),
    alCambiar: () => { if (!interv) callar(); }
  });
  galeria.hacerFotos();
  pildora = crearPildora({
    alVer: () => interv && verPieza(interv.ficha),
    alEscuchar: () => { const f = interv && fichaPorId[interv.ficha]; if (f) hablar(f); },
    alCerrar: () => terminarIntervencion({ cortarVoz: true })
  });
  const panelAudio = $('#panel-audio'), btnAudio = $('#btn-audio');
  const abrirAudio = (si) => { panelAudio.classList.toggle('oculto', !si); btnAudio.setAttribute('aria-expanded', String(si)); btnAudio.classList.toggle('activo', si); };
  btnAudio.onclick = () => abrirAudio(panelAudio.classList.contains('oculto'));
  on('#audio-cerrar', 'click', () => abrirAudio(false));
  on('#btn-escuchar-ruta', 'click', () => {
    const d = interv || intervencionProxima();
    const f = d && fichaPorId[d.ficha]; if (!f) return;
    mostrarAviso(`Escuchando <b>${f.titulo}</b>`, 8000);
    if (vista === 'galeria') galeria.ir(f.id);
    hablar(f);
  });
}

function redimensionar() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  encuadrarGestion();
  ajustarNombresParada();
  pedirRender();
}

// Gestión: el vagón se centra y se ajusta al hueco libre entre los paneles (no por debajo de ellos).
// Se desplaza la proyección (setViewOffset) y se ajusta el zoom de la cámara; la órbita sigue funcionando igual.
function encuadrarGestion() {
  if (!ES_GESTION || !grupoVagon) return;
  const izq = document.querySelector('#panel-izq')?.getBoundingClientRect(), der = document.querySelector('#panel-der')?.getBoundingClientRect();
  const arriba = document.querySelector('#capas')?.getBoundingClientRect(), abajo = document.querySelector('#viaje')?.getBoundingClientRect();
  if (!izq || !der) return;
  const W = innerWidth, H = innerHeight;
  // Paneles a los lados (escritorio) o abajo (pantalla estrecha: el vagón va en la franja entre capas y paneles)
  const apilado = izq.top > (arriba?.bottom ?? 0) + 40;
  const x0 = apilado ? 8 : izq.right + 12, x1 = apilado ? W - 8 : der.left - 12;
  const y0 = (arriba?.bottom ?? 80) + 8, y1 = (apilado ? Math.min(izq.top, der.top) : (abajo?.top ?? H)) - 8;
  const libreW = Math.max(120, x1 - x0), libreH = Math.max(120, y1 - y0);
  // Medida del vagón en pantalla con la cámara de la vista general, sin desplazamiento ni zoom
  camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
  const cam = camera.clone(); cam.position.copy(CAM_AEREA.pos); cam.lookAt(CAM_AEREA.target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const caja = new THREE.Box3().setFromObject(grupoVagon); if (caja.isEmpty()) return;
  let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9; const v = new THREE.Vector3();
  for (let k = 0; k < 8; k++) {
    v.set(k & 1 ? caja.max.x : caja.min.x, k & 2 ? Math.min(caja.max.y, 1.2) : caja.min.y, k & 4 ? caja.max.z : caja.min.z).project(cam);
    const px = (v.x + 1) / 2 * W, py = (1 - v.y) / 2 * H;
    mnx = Math.min(mnx, px); mxx = Math.max(mxx, px); mny = Math.min(mny, py); mxy = Math.max(mxy, py);
  }
  const zoom = Math.min(1.6, 0.94 * Math.min(libreW / (mxx - mnx), libreH / (mxy - mny)));
  camera.zoom = zoom;
  // el centro del vagón (escalado por el zoom alrededor del centro de la pantalla) va al centro del hueco libre
  const cx = W / 2 + ((mnx + mxx) / 2 - W / 2) * zoom, cy = H / 2 + ((mny + mxy) / 2 - H / 2) * zoom;
  camera.setViewOffset(W, H, cx - (x0 + x1) / 2, cy - (y0 + y1) / 2, W, H);
  camera.updateProjectionMatrix();
  pedirRender();
}

// Línea de ruta: si los nombres de dos estaciones se pisan (pantalla estrecha), se oculta el de en medio
// (siguen las bolitas, el título al pasar el ratón y el clic). Primera y última siempre visibles.
function ajustarNombresParada() {
  const nombres = [...document.querySelectorAll('#pista .parada-nombre')]; if (!nombres.length) return;
  nombres.forEach(n => { n.style.visibility = ''; n.title = n.textContent; });
  const caja = n => n.getBoundingClientRect();
  const ultima = caja(nombres[nombres.length - 1]);
  let prev = caja(nombres[0]);
  for (let k = 1; k < nombres.length - 1; k++) {
    const r = caja(nombres[k]);
    if (r.left < prev.right + 6 || r.right > ultima.left - 6) nombres[k].style.visibility = 'hidden';
    else prev = r;
  }
}
addEventListener('resize', redimensionar);

// ------------------------------------------------------------------ simulación (fuera del bucle de dibujo)
// Un temporizador de 5 Hz avanza el viaje y los sensores y actualiza los paneles. No dibuja la escena:
// solo pide un fotograma si algo de la escena cambia (p. ej. el resaltado de una intervención).
let ultimoPaso = performance.now();
function pasoSimulacion() {
  const ahora = performance.now();
  const dt = Math.min(1.5, (ahora - ultimoPaso) / 1000); ultimoPaso = ahora;
  if (enMarcha) {
    const dMin = dt * factorViaje / 60;
    viaje.avanzar(dMin).forEach(procesarEvento);
    sensores.paso(dMin, viaje.estado());
    if (ES_GESTION) reglasAutomaticas();
  }
  const est = actualizarViajeUI();
  if (ES_PASAJERO) revisarIntervencion();
  if (exterior) {
    // Paisaje: se mueve con la velocidad simulada; parado en estación (puertas abiertas) o con el viaje en pausa
    exterior.velocidad = enMarcha && !est.enEstacion ? est.v : 0;
    if (vista === 'paseo' && exterior.enMovimiento()) despertar();
  }
  gestion?.actualizar(est);
  if (ES_GESTION && ahora - ultimaEmision > 1000) emitirEstado();
}
setInterval(pasoSimulacion, 200);

// ------------------------------------------------------------------ bucle de dibujo (bajo demanda)
const ultimaCamara = new THREE.Matrix4();
let ultimoFrame = 0, ultimoRender = 0, ultimoAvance = 0;
function bucle(ahora) {
  rafId = 0;
  if (!reanudar) medirFotograma(ahora - ultimoFrame, ahora);   // resolución dinámica
  const dt = reanudar ? 1 / 60 : Math.min(0.1, (ahora - ultimoFrame) / 1000);
  ultimoFrame = ahora; reanudar = false;
  let sigue = false;
  if (vista === 'paseo') sigue = moverPaseo(dt) || !!pulsado || !!pellizco;
  else if (vista === 'aerea') {
    let terminada = null;
    if (animOrbita) {
      const a = animOrbita;
      if (a.duracion) {
        const u = Math.min(1, (performance.now() - a.t0) / (a.duracion * 1000)), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        orbita.target.lerpVectors(a.desdeT, a.target, e); camera.position.lerpVectors(a.desdeP, a.pos, e);
        if (u >= 1) animOrbita = null;
      } else {
        const k = Math.min(1, dt * 2.5);
        orbita.target.lerp(a.target, k); camera.position.lerp(a.pos, k);
        if (camera.position.distanceTo(a.pos) < 0.05) animOrbita = null;
      }
      sigue = true;
      if (!animOrbita) terminada = a;
    }
    if (orbita.update()) sigue = true;   // inercia de la cámara: sigue mientras se mueva
    if (orbitando) sigue = true;
    terminada?.alLlegar?.();             // después de update(): puede cambiar de vista y de cámara
  }
  if (ambiente.animando && ambiente.aplicar(ahora)) sigue = true;   // efectos de la luz ambiental (30 fps como máximo)
  if (moverBoing()) sigue = true;                              // rebote del gachapón
  camera.updateMatrixWorld();
  if (ilum && vista === 'paseo' && ilum.seguirCamara(camera.position)) sucio = true;   // táctil: focos cercanos al pasajero
  const movida = !camera.matrixWorld.equals(ultimaCamara);
  // Paisaje exterior (solo en el paseo): si es lo único que se mueve, se dibuja a 30 fps como máximo
  let paisaje = false;
  if (exterior && vista === 'paseo' && exterior.enMovimiento()) {
    paisaje = true;
    if (sucio || movida || ahora - ultimoRender >= 1000 / 30) {
      exterior.avanzar(Math.min(0.1, (ahora - ultimoAvance) / 1000)); sucio = true; ultimoAvance = ahora;
    }
  } else ultimoAvance = ahora;
  if (sucio || movida) {
    ultimaCamara.copy(camera.matrixWorld); sucio = false; ultimoRender = ahora;
    moverEtiquetas();
    renderer.render(scene, camera);
    if (fondoGaleria && vista === 'galeria') pintarFondoGaleria(); // mismo turno que el dibujo: el lienzo WebGL aún tiene la imagen
  }
  if (sigue || movida || paisaje) despertar(); else reanudar = true; // nada se mueve: el bucle se detiene hasta el próximo cambio
}

// ------------------------------------------------------------------ inicio
$('#nombre-proyecto').textContent = CFG.proyecto?.nombre || 'ÁGORA';
if (ES_PASAJERO) $('#subtitulo').textContent = `${CFG.proyecto?.subtitulo || ''} · ${CFG.proyecto?.ruta || ''}`;
if (ES_GESTION) {
  gestion = crearGestion({
    CFG, fichaPorId, viaje, sensores, hora, registrar, pedirRender, marcarDestino,
    raices: () => [grupoVagon, grupoModulos],
    modulos: () => modulos,
    distribucion: () => distribucionActual,
    perfil: () => perfilVagon,
    intensidad: () => intensidad,
    pasajeroConectado,
    animarOrbita, vistaGeneral: () => animarOrbita(CAM_AEREA.target.clone(), CAM_AEREA.pos.clone()),
    centroModulo, ponerPerfilVagon, ponerIntensidad, cambiarDistribucion: async id => { await cambiarDistribucion(id); emitirEstado(); },
    alternarVentilacion, enviarIntervencion, ambiente, cambiarAmbiente
  });
}
construirDistribucion(distribucionActual);
gestion?.distribucionCambiada();
construirPista();
ajustarNombresParada();
if (ES_GESTION) new ResizeObserver(() => { encuadrarGestion(); ajustarNombresParada(); }).observe(document.querySelector('#panel-izq'));
if (ES_PASAJERO) iniciarPasajero();
ponerVista(ES_PASAJERO ? VISTA_INICIO : 'aerea');
ponerPerfil('dia');
textoPlay();
registrar('Gemelo digital iniciado · datos de sensores simulados');
gestion?.actualizar(viaje.estado(), true);
cargarAutomatico().then(() => { if (modulosDeGLB) { galeria?.rehacerPiezas(); gestion?.distribucionCambiada(); } });
if (ES_PASAJERO) { setTimeout(reiniciarViajeDemo, 1500); reproducirEntradilla(); }
despertar();
window.__agora = {
  APP, viaje, sensores, ponerVista, ponerPerfil, cargarArchivo, volverAlInicio, paseo, camera,
  activarIntervencion, terminarIntervencion, intervencionProxima,
  get factor() { return factorViaje; }, set factor(v) { factorViaje = v; },
  get galeria() { return galeria; }, get gestion() { return gestion; }, get intervencion() { return interv; },
  get renderizando() { return rafId !== 0; }, renderer, orbita, nav, caminarHasta, ilum, exterior, zoomYGaleria, ambiente
};
