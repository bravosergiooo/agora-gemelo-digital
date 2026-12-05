// ÁGORA · Gemelo digital · aplicación principal
import { elegirVoz, trocear } from './voz.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { construirVagon, construirModulo, construirPanel, construirBanco, maqueta, materiales, HL, PASO, TECHO_RAILES, CORTE, COLOR_SECCION } from './vagon.js';
import { Viaje, Sensores } from './sim.js';
import { reproducirEntradilla } from './entradilla.js';
import { crearGaleria, ICONO } from './pasajero.js';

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

// ------------------------------------------------------------------ escena
const contenedor = $('#escena');
const renderer = new THREE.WebGLRenderer({ antialias: true });
// Más de 1,5 píxeles por punto apenas se nota y cuesta mucho en pantallas pequeñas o integradas
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;
contenedor.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e3d8);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 200);
const M = materiales();      // módulos, paneles y bancos
const MV = materiales();     // vagón (aparte, para poder cortarlo sin cortar los módulos)

const corte = new THREE.Plane(new THREE.Vector3(0, -1, 0), CORTE); // vista aérea: sección horizontal fija

// Render bajo demanda: solo se vuelve a dibujar cuando algo cambia (cámara, luces, selección...)
let sucio = true;
const pedirRender = () => { sucio = true; };

// Luces
const hemi = new THREE.HemisphereLight(0xfff8ee, 0x8a7560, 1.2);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(-6, 10, 4); scene.add(sol);
const lucesTecho = [];
for (let x = -7.5; x <= 7.5; x += 5) {  // 4 luces puntuales (antes 7): cada luz encarece todos los píxeles
  const l = new THREE.PointLight(0xfff1dc, 3.4, 8, 1.6); l.position.set(x, TECHO_RAILES - 0.15, 0);
  scene.add(l); lucesTecho.push(l);
}
const focoNarracion = new THREE.SpotLight(0xffe2b8, 0, 5, 0.32, 0.5, 1);
focoNarracion.position.set(0, TECHO_RAILES - 0.05, 0); scene.add(focoNarracion); scene.add(focoNarracion.target);

const PERFILES = {
  dia:   { hemi: 1.2, techo: 3.0, color: 0xfff1dc, ventana: 0.55, fondo: 0xe9e3d8, expo: 1.0 },
  noche: { hemi: 0.45, techo: 2.2, color: 0xffcf96, ventana: 0.06, fondo: 0x2a2724, expo: 0.95 },
  calma: { hemi: 0.55, techo: 1.1, color: 0xffd9a8, ventana: 0.3, fondo: 0xd9d2c6, expo: 0.9 }
};
let perfilActual = 'dia', enFoco = false;
function aplicarLuz() {
  const p = PERFILES[perfilActual];
  const f = enFoco ? 0.35 : 1;
  hemi.intensity = p.hemi * f;
  lucesTecho.forEach(l => { l.intensity = p.techo * f; l.color.setHex(p.color); });
  M.ventana.emissiveIntensity = MV.ventana.emissiveIntensity = p.ventana;
  scene.background.setHex(vista === 'aerea' ? p.fondo : 0x000000);
  renderer.toneMappingExposure = p.expo;
  document.body.classList.toggle('escena-oscura', perfilActual === 'noche'); // paneles de vidrio oscuros
  sensores.perfil = enFoco ? 'foco' : perfilActual;
  pedirRender();
}

// ------------------------------------------------------------------ modelo
let grupoVagon = construirVagon(MV);
scene.add(grupoVagon);
let grupoModulos = new THREE.Group(); scene.add(grupoModulos);
let modulos = {};          // id -> { grupo, ficha }
let modulosDeGLB = false;  // true si los módulos vienen del modelo cargado
let distribucionActual = CFG.distribuciones[0]?.id;

function registrarModulo(id, grupo) {
  const ficha = fichaPorId[id];
  if (!ficha) return;
  modulos[id] = { grupo, ficha };
  grupo.traverse(o => {
    o.userData.modulo = id;
    if (o.isMesh && o.material && !o.material.transparent) {
      o.material = o.material.clone();
      o.userData.emisivoBase = o.material.emissive ? o.material.emissive.getHex() : 0;
      o.userData.emisivoInt = o.material.emissiveIntensity ?? 1;
    }
  });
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
  obstaculos = null;
  rehacerEtiquetas();
  rehacerListaPiezas();
}

// ------------------------------------------------------------------ carga de GLB
const draco = new DRACOLoader(); draco.setDecoderPath('draco/');
const gltfLoader = new GLTFLoader(); gltfLoader.setDRACOLoader(draco);
gltfLoader.setMeshoptDecoder(MeshoptDecoder); // modelos comprimidos con meshopt: funcionan también con doble clic

// Corte de la vista aérea. Solo se corta el vagón (no los módulos). En los modelos .glb, las caras
// interiores de los sólidos cortados se pintan del color de sección, así el corte se ve macizo.
const uSeccion = { value: 0 };
function prepararCorte(raiz, { tapaFalsa = false } = {}) {
  raiz.traverse(o => {
    if (!o.isMesh || o.userData.tapaSeccion) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      m.clippingPlanes = [corte];
      if (tapaFalsa && !m.userData.conTapa) {
        m.userData.conTapa = true; m.side = THREE.DoubleSide;
        m.onBeforeCompile = sh => {
          sh.uniforms.uSeccion = uSeccion;
          sh.fragmentShader = 'uniform float uSeccion;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
            `#include <dithering_fragment>\n if (uSeccion > 0.5 && !gl_FrontFacing) gl_FragColor = vec4(vec3(${new THREE.Color(COLOR_SECCION).toArray().map(v => v.toFixed(3)).join(',')}), 1.0);`);
        };
        m.needsUpdate = true;
      }
    });
  });
}
function activarCorte(on) {
  corte.constant = on ? CORTE : 1000;       // 1000 m: en la práctica, sin corte
  uSeccion.value = on ? 1 : 0;
  grupoVagon.traverse(o => { if (o.userData.tapaSeccion) o.visible = on; });
  pedirRender();
}
prepararCorte(grupoVagon);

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

function usarModeloCompleto(raiz, nombre) {
  const encontrados = prepararGLB(raiz);
  scene.remove(grupoVagon);
  grupoVagon = raiz; grupoVagon.name = 'vagon_glb';
  prepararCorte(grupoVagon, { tapaFalsa: true }); activarCorte(vista === 'aerea');
  scene.add(grupoVagon);
  const ids = Object.keys(encontrados);
  if (ids.length) {
    scene.remove(grupoModulos); grupoModulos = new THREE.Group(); scene.add(grupoModulos);
    modulos = {};
    ids.forEach(id => registrarModulo(id, encontrados[id]));
    modulosDeGLB = true; obstaculos = null;
    rehacerEtiquetas(); rehacerListaPiezas();
  }
  pedirRender();
  actualizarSelectorDistribucion();
  registrar(`Modelo cargado: ${nombre}${ids.length ? ` (${ids.length} módulos)` : ' (se mantienen los módulos de prueba)'}`, 'auto');
}

function usarModulosGLB(raiz, idDist) {
  const encontrados = prepararGLB(raiz, { comoModulos: true });
  scene.remove(grupoModulos); grupoModulos = raiz; scene.add(grupoModulos);
  modulos = {};
  Object.entries(encontrados).forEach(([id, o]) => registrarModulo(id, o));
  modulosDeGLB = true; distribucionActual = idDist; obstaculos = null;
  rehacerEtiquetas(); rehacerListaPiezas(); pedirRender();
}

function cargarURL(url) {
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
const orbita = new OrbitControls(camera, renderer.domElement);
orbita.enableDamping = true; orbita.maxPolarAngle = Math.PI * 0.38; orbita.minDistance = 2; orbita.maxDistance = 30; // siempre desde arriba
orbita.target.set(0, 0.6, 0);
camera.position.set(-9, 8.5, 9);
if (ES_PASAJERO) {
  // Pantalla táctil: un dedo gira, dos dedos pellizcan para acercar (sin desplazamiento lateral)
  orbita.enablePan = false;
  orbita.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  orbita.minDistance = 3; orbita.maxDistance = 22;
}

const paseo = { yaw: 0, pitch: -0.08, pos: new THREE.Vector3(-HL + 1, 1.6, 0), destino: null, mirarA: null, teclas: {} };

function ponerVista(v) {
  vista = v;
  $$('#selector-vista button').forEach(b => b.classList.toggle('activo', b.dataset.vista === v));
  $('#mandos-paseo')?.classList.toggle('oculto', v !== 'paseo');
  activarCorte(v === 'aerea');
  orbita.enabled = v === 'aerea';
  if (ES_PASAJERO) {
    galeria?.mostrar(v === 'galeria');
    document.body.dataset.vista = v;
  }
  if (v === 'aerea') { camera.position.set(-9, 8.5, 9); orbita.target.set(0, 0.6, 0); }
  else if (v === 'galeria') {
    // Fondo de la galería: el interior del vagón visto desde el vestíbulo, quieto (se dibuja solo si cambia algo)
    camera.position.set(-HL + 1.2, 1.55, 0); camera.lookAt(0, 1.35, 0);
  }
  else { paseo.pos.set(-HL + 1.2, 1.6, 0); paseo.yaw = 0; paseo.pitch = -0.08; paseo.destino = null; }
  aplicarLuz();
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

// Colisiones del paseo (solo pasajero): cada módulo, panel o banco es una caja en sus propios ejes
// (así los paneles girados 45° no tapan más de lo que ocupan) agrandada con el radio del pasajero.
const COLISIONES = ES_PASAJERO;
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
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      mm.multiplyMatrices(inv, o.matrixWorld);
      caja.union(b.copy(o.geometry.boundingBox).applyMatrix4(mm));
    });
    if (caja.isEmpty()) return;
    const esc = obj.matrixWorld.getMaxScaleOnAxis() || 1;
    lista.push({ inv: inv.clone(), caja: caja.clone().expandByVector(new THREE.Vector3(RADIO_PASAJERO / esc, 0, RADIO_PASAJERO / esc)) });
  });
  return lista;
}
const _p = new THREE.Vector3();
function libre(x, z) {
  if (!COLISIONES) return true;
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
  if (!COLISIONES || !desde || libre(p.x, p.z)) return true;
  if (libre(p.x, desde.z)) p.z = desde.z;
  else if (libre(desde.x, p.z)) p.x = desde.x;
  else { p.x = desde.x; p.z = desde.z; }
  return false;
}

function moverPaseo(dt) {
  const f = (paseo.teclas.del ? 1 : 0) - (paseo.teclas.atr ? 1 : 0);
  const s = (paseo.teclas.der ? 1 : 0) - (paseo.teclas.izq ? 1 : 0);
  const vel = 1.6 * dt;
  if (f || s) {
    paseo.destino = null; paseo.mirarA = null;
    const dir = new THREE.Vector3(Math.cos(paseo.yaw), 0, Math.sin(paseo.yaw));
    const lado = new THREE.Vector3(-dir.z, 0, dir.x);
    paseo.pos.addScaledVector(dir, f * vel).addScaledVector(lado, s * vel);
  }
  const antes = paseo.pos.clone();
  if (paseo.destino) {
    const d = paseo.destino.clone().sub(paseo.pos).multiplyScalar(Math.min(1, dt * 2.5));
    d.clampLength(0, 3 * dt); // pasos cortos: así no se "salta" un panel fino
    paseo.pos.add(d);
    if (paseo.pos.distanceTo(paseo.destino) < 0.02) paseo.destino = null;
  }
  if (paseo.mirarA) {
    const d = paseo.mirarA.clone().sub(paseo.pos);
    const yaw = Math.atan2(d.z, d.x), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    let dy = yaw - paseo.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    paseo.yaw += dy * Math.min(1, dt * 3); paseo.pitch += (pitch - paseo.pitch) * Math.min(1, dt * 3);
  }
  if (!limitar(paseo.pos, antes) && paseo.destino && paseo.pos.distanceTo(antes) < 0.002) paseo.destino = null; // atascado contra un mueble
  camera.position.copy(paseo.pos);
  camera.lookAt(paseo.pos.clone().add(new THREE.Vector3(Math.cos(paseo.yaw) * Math.cos(paseo.pitch), Math.sin(paseo.pitch), Math.sin(paseo.yaw) * Math.cos(paseo.pitch))));
}

// Teclado y cruceta en pantalla: solo en gestión (el pasajero usa la pantalla táctil)
if (ES_GESTION) {
  const MAPA_TECLAS = { ArrowUp: 'del', KeyW: 'del', ArrowDown: 'atr', KeyS: 'atr', ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der' };
  addEventListener('keydown', e => { if (MAPA_TECLAS[e.code] && vista === 'paseo' && !/INPUT|SELECT/.test(e.target.tagName)) { paseo.teclas[MAPA_TECLAS[e.code]] = true; e.preventDefault(); } });
  addEventListener('keyup', e => { if (MAPA_TECLAS[e.code]) paseo.teclas[MAPA_TECLAS[e.code]] = false; });
  $$('#mandos-paseo button').forEach(b => {
    const k = b.dataset.mov;
    b.addEventListener('pointerdown', () => paseo.teclas[k] = true);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => paseo.teclas[k] = false));
  });
}

// Gestos sobre la escena (ratón y táctil):
//  - tocar/clic: abre la ficha de un módulo o, en el paseo, camina hasta el punto del suelo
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
      paseo.destino = null; paseo.mirarA = null; pellizco.d = d;
    }
    return;
  }
  if (!pulsado) return;
  const dx = e.clientX - pulsado.x, dy = e.clientY - pulsado.y;
  pulsado.mov = Math.max(pulsado.mov, Math.hypot(dx, dy));
  if (vista === 'paseo' && pulsado.mov > 6) {
    const k = pulsado.tactil ? 0.006 : 0.004; // en táctil, el dedo "arrastra" el paisaje
    paseo.mirarA = null; paseo.destino = null;
    paseo.yaw = pulsado.yaw + dx * k * (pulsado.tactil ? -1 : 1);
    paseo.pitch = THREE.MathUtils.clamp(pulsado.pitch + dy * k * (pulsado.tactil ? 1 : -1), -1.1, 1.1);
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
  paseo.destino = paseo.pos.clone().addScaledVector(dir, -Math.sign(e.deltaY) * 0.6); limitar(paseo.destino);
  paseo.mirarA = null;
}, { passive: true });
addEventListener('contextmenu', e => { if (ES_PASAJERO) e.preventDefault(); });

function clicEscena(e) {
  const p = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(p, camera);
  const objetivos = [grupoModulos, grupoVagon];
  let hits = ray.intersectObjects(objetivos, true);
  if (vista === 'aerea') hits = hits.filter(h => h.point.y <= CORTE);
  const h = hits[0];
  if (!h) return;
  let o = h.object; while (o && !o.userData.modulo) o = o.parent;
  if (o && modulos[o.userData.modulo]) {
    // Pasajero: tocar un módulo en el paseo o en la vista aérea abre su tarjeta en la galería
    if (ES_PASAJERO) abrirEnGaleria(o.userData.modulo); else seleccionar(o.userData.modulo, { acercar: true });
    return;
  }
  if (vista === 'paseo' && (h.object.name === 'suelo' || h.point.y < 0.05)) {
    paseo.destino = new THREE.Vector3(h.point.x, 1.6, h.point.z); limitar(paseo.destino); paseo.mirarA = null;
    marcarDestino(e.clientX, e.clientY);
  }
}

// ------------------------------------------------------------------ selección y fichas
let seleccionado = null;
function resaltar(id, on) {
  const m = modulos[id]; if (!m) return;
  m.grupo.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive && o.userData.emisivoBase !== undefined) {
      o.material.emissive.setHex(on ? 0xd9822b : o.userData.emisivoBase);
      o.material.emissiveIntensity = on ? 0.35 : o.userData.emisivoInt;
    }
  });
  pedirRender();
}
function centroModulo(id) {
  const caja = new THREE.Box3().setFromObject(modulos[id].grupo);
  return caja.getCenter(new THREE.Vector3());
}

function seleccionar(id, { acercar = false, narrar = false } = {}) {
  if (seleccionado) resaltar(seleccionado, false);
  seleccionado = id;
  const m = modulos[id]; const f = fichaPorId[id];
  if (!f) return;
  if (m) resaltar(id, true);
  if ($('#ficha')) {  // en la web del pasajero no hay ficha lateral: la información está en las tarjetas de la galería
    $('#ficha-num').textContent = `Pieza ${f.n} de ${CFG.fichas.length}`;
    $('#ficha-titulo').textContent = f.titulo;
    $('#ficha-lugar').textContent = f.lugar || '';
    $('#ficha-texto').textContent = f.texto;
    const img = $('#ficha-imagen');
    if (f.imagen) { img.src = f.imagen; img.hidden = false; } else img.hidden = true;
    $('#ficha').classList.remove('oculto');
    $('#ayuda-tactil')?.classList.add('oculto');
  }
  if (galeria && vista === 'galeria') galeria.ir(id);
  $$('#lista-piezas li').forEach(li => li.classList.toggle('activo', li.dataset.id === id));
  $$('.etiqueta').forEach(el => el.classList.toggle('activo', el.dataset.id === id));
  if (m && acercar && vista !== 'galeria') {
    const c = centroModulo(id);
    if (vista === 'paseo') {
      paseo.destino = new THREE.Vector3(c.x - 1.5, 1.6, -Math.sign(c.z) * 0.35 || 0);
      limitar(paseo.destino); paseo.mirarA = new THREE.Vector3(c.x, 1.1, c.z);
    } else {
      animarOrbita(new THREE.Vector3(c.x, 0.8, c.z), new THREE.Vector3(c.x - 2.2, 3.2, c.z - Math.sign(c.z || 1) * 2.6));
    }
  }
  if (narrar) hablar(f);
}
function cerrarFicha() { $('#ficha')?.classList.add('oculto'); if (seleccionado) resaltar(seleccionado, false); seleccionado = null; callar(); $$('.etiqueta').forEach(el => el.classList.remove('activo')); }
on('#ficha-cerrar', 'click', cerrarFicha);
on('#ficha-escuchar', 'click', () => { const f = fichaPorId[seleccionado]; if (f) hablar(f, true); });
function vecina(d) {
  const ids = CFG.fichas.map(f => f.id).filter(id => modulos[id]);
  if (!ids.length) return;
  const k = (ids.indexOf(seleccionado) + d + ids.length) % ids.length;
  seleccionar(ids[k], { acercar: true });
}
on('#ficha-anterior', 'click', () => vecina(-1));
on('#ficha-siguiente', 'click', () => vecina(1));
// Pasajero: del paseo o la vista aérea a la galería, con la tarjeta del módulo ya abierta
function abrirEnGaleria(id) {
  if (!galeria) return;
  if (seleccionado) resaltar(seleccionado, false);
  seleccionado = null; $$('.etiqueta').forEach(el => el.classList.remove('activo'));
  ponerVista('galeria');
  galeria.ir(id, { instantaneo: true });
}

// Círculo que confirma dónde se ha tocado para caminar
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
function animarOrbita(target, pos) { animOrbita = { target, pos }; }

// Etiquetas numeradas sobre los módulos
let etiquetas = [];
function rehacerEtiquetas() {
  const cont = $('#etiquetas'); cont.innerHTML = ''; etiquetas = [];
  Object.entries(modulos).forEach(([id, m]) => {
    const el = document.createElement('div'); el.className = 'etiqueta'; el.dataset.id = id;
    el.innerHTML = `<div class="num">${m.ficha.n}</div><span class="t">${m.ficha.titulo}</span>`;
    el.onclick = () => ES_PASAJERO ? abrirEnGaleria(id) : seleccionar(id, { acercar: true });
    cont.appendChild(el);
    const c = centroModulo(id); const caja = new THREE.Box3().setFromObject(m.grupo);
    etiquetas.push({ el, pos: new THREE.Vector3(c.x, Math.min(caja.max.y + 0.25, 1.95), c.z) });
  });
  pedirRender();
}
function moverEtiquetas() {
  const v = new THREE.Vector3();
  etiquetas.forEach(({ el, pos }) => {
    v.copy(pos).project(camera);
    const dentro = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    const dist = camera.position.distanceTo(pos);
    el.style.display = dentro && vista !== 'galeria' && (vista === 'aerea' || dist < 9) ? 'flex' : 'none';
    el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px';
    el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
  });
}

function rehacerListaPiezas() {
  const ol = $('#lista-piezas'); if (!ol) return; ol.innerHTML = '';
  CFG.fichas.forEach(f => {
    const n = fichaPorId[f.id].n;
    const li = document.createElement('li'); li.dataset.id = f.id;
    const disponible = !!modulos[f.id];
    li.innerHTML = `<span class="num" style="${disponible ? '' : 'opacity:.35'}">${n}</span><span>${f.titulo}${disponible ? '' : ' <small style="color:#999">(no está en esta distribución)</small>'}</span>`;
    li.onclick = () => seleccionar(f.id, { acercar: true });
    ol.appendChild(li);
  });
}

// ------------------------------------------------------------------ voz
let vozActiva = true, calma = false;
let voces = [];
const cargarVoces = () => { voces = speechSynthesis?.getVoices?.() || []; };
if ('speechSynthesis' in window) { cargarVoces(); speechSynthesis.onvoiceschanged = cargarVoces; }
let audioActual = null, sesionVoz = 0;
function callar() {
  sesionVoz++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (audioActual) { audioActual.pause(); audioActual = null; }
}
function hablar(f, forzar = false, alTerminar) {
  if (!vozActiva && !forzar) { alTerminar && setTimeout(alTerminar, 9000); return; }
  callar();
  if (f.audio) {
    audioActual = new Audio(f.audio); audioActual.volume = calma ? 0.4 : 1;
    audioActual.onended = () => alTerminar && alTerminar();
    audioActual.play().catch(() => alTerminar && alTerminar());
    return;
  }
  if (!('speechSynthesis' in window)) { alTerminar && setTimeout(alTerminar, 9000); return; }
  // Frase a frase, con la mejor voz disponible y un ritmo tranquilo de narrador.
  const sesion = ++sesionVoz;
  const trozos = trocear(`${f.titulo}. ${f.texto}`);
  const voz = elegirVoz(voces);
  const siguiente = (k) => {
    if (sesion !== sesionVoz) return;                       // se canceló o empezó otra narración
    if (k >= trozos.length) { alTerminar && alTerminar(); return; }
    const u = new SpeechSynthesisUtterance(trozos[k]);
    u.lang = voz?.lang || 'es-ES'; if (voz) u.voice = voz;
    u.volume = calma ? 0.4 : 1; u.rate = calma ? 0.86 : 0.94; u.pitch = 1;
    const seguir = () => setTimeout(() => siguiente(k + 1), k === 0 ? 450 : 180);   // pausa tras el título y entre frases
    u.onend = seguir; u.onerror = seguir;
    speechSynthesis.speak(u);
  };
  siguiente(0);
}
function ponerVoz(v) {
  vozActiva = v; const b = $('#btn-voz');
  if (b) { b.textContent = ES_PASAJERO ? (v ? 'Narraciones automáticas: sí' : 'Narraciones automáticas: no') : (v ? 'Voz: sí' : 'Voz: no'); b.setAttribute('aria-pressed', v); }
  if (!v) callar();
}
on('#btn-voz', 'click', () => ponerVoz(!vozActiva));

function ponerPerfil(p) {
  perfilActual = p; calma = p === 'calma';
  document.body.classList.toggle('calma', calma);
  $('#btn-calma')?.classList.toggle('activo', calma);
  $('#btn-calma')?.setAttribute('aria-pressed', calma);
  if ($('#sel-ambiente')) $('#sel-ambiente').value = p;
  aplicarLuz();
}
// El modo calma del pasajero solo cambia su pantalla; el perfil de ambiente de gestión cambia el vagón
let calmaPasajero = false;
on('#btn-calma', 'click', () => { calmaPasajero = !calma; ponerPerfil(calmaPasajero ? 'calma' : perfilVagon); });
let perfilVagon = 'dia';
on('#sel-ambiente', 'change', e => { perfilVagon = e.target.value; ponerPerfil(perfilVagon); registrar(`Perfil de ambiente: ${e.target.selectedOptions[0].text}`); emitirEstado(); });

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
    n.style.left = x + '%'; n.textContent = p.nombre; pista.appendChild(n);
  });
  (CFG.puntosInteres || []).forEach(p => {
    const d = document.createElement('div'); d.className = 'poi'; d.style.left = (p.minuto / viaje.fin) * 100 + '%'; d.title = p.nombre; pista.appendChild(d);
  });
  if (ES_GESTION) pista.addEventListener('click', e => {
    const r = pista.getBoundingClientRect();
    viaje.saltar(((e.clientX - r.left) / r.width) * viaje.fin);
    terminarFoco(); actualizarViajeUI(); emitirEstado();
  });
}

on('#btn-play', 'click', () => {
  if (viaje.t >= viaje.fin) { viaje.saltar(0); sensores.ocupacion = 4; sensores.objetivo = 6; }
  enMarcha = !enMarcha;
  $('#btn-play').textContent = enMarcha ? '❚❚ Pausa' : '▶ Continuar';
  if (enMarcha && viaje.t === 0) registrar(`Salida desde ${viaje.paradas[0].nombre}`);
  emitirEstado();
});
// Segundos de viaje simulados por segundo real (en el pasajero lo marca gestión o va a x60)
let factorViaje = 60;
on('#sel-velocidad', 'change', e => { factorViaje = Number(e.target.value); emitirEstado(); });

// Cola de narraciones para que no se pisen
const cola = []; let narrando = false;
function encolar(item) { cola.push(item); if (!narrando) siguienteNarracion(); }
function siguienteNarracion() {
  const it = cola.shift();
  if (!it) { narrando = false; terminarFoco(); return; }
  narrando = true;
  galeria?.marcarAhora(it.ficha);
  if (it.html) mostrarAviso(it.html, 14000);
  if (modulos[it.ficha]) {
    const c = centroModulo(it.ficha);
    enFoco = true; aplicarLuz();
    focoNarracion.position.set(c.x, TECHO_RAILES - 0.05, c.z * 0.6);
    focoNarracion.target.position.copy(c);
    focoNarracion.intensity = calma ? 6 : 14;
  }
  seleccionar(it.ficha, { acercar: true });
  hablar(fichaPorId[it.ficha], false, () => setTimeout(siguienteNarracion, 800));
}
function terminarFoco() { enFoco = false; focoNarracion.intensity = 0; galeria?.marcarAhora(null); aplicarLuz(); }

function procesarEvento(e) {
  if (e.tipo === 'aviso') {
    const f = fichaPorId[e.ficha];
    registrar(`Narración geolocalizada: ${f?.titulo} (${e.parada.nombre} en ${e.faltan} min)`, 'auto');
    encolar({ ficha: e.ficha, html: '' });
  } else if (e.tipo === 'poi') {
    const f = fichaPorId[e.ficha];
    registrar(`Punto de interés: ${e.poi.nombre}`, 'auto');
    encolar({ ficha: e.ficha, html: `${e.poi.nombre}` });
  } else if (e.tipo === 'llegada') {
    const final = e.k === viaje.paradas.length - 1;
    registrar(`Llegada a ${e.parada.nombre} · puertas abiertas`);
    sensores.trasParada(e.k, final);
    if (!narrando) mostrarAviso(`${e.parada.nombre}`, 5000);
    if (final) {
      enMarcha = false;
      if ($('#btn-play')) $('#btn-play').textContent = '↺ Repetir viaje';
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

// ------------------------------------------------------------------ panel de gestión
const registroUl = $('#registro');
function registrar(txt, clase = '') {
  if (!registroUl) return;
  const li = document.createElement('li'); if (clase) li.className = clase;
  li.innerHTML = `<time>${hora(viaje?.t || 0)}</time>${txt}`;
  registroUl.prepend(li);
  while (registroUl.children.length > 60) registroUl.lastChild.remove();
}

function actualizarSelectorDistribucion() {
  const sel = $('#sel-distribucion'); if (!sel) return; sel.innerHTML = '';
  CFG.distribuciones.forEach(d => { const o = document.createElement('option'); o.value = d.id; o.textContent = d.nombre; sel.appendChild(o); });
  sel.value = distribucionActual;
}
async function cambiarDistribucion(id) {
  const url = CFG.modelo?.distribuciones?.[id];
  const nombre = CFG.distribuciones.find(d => d.id === id)?.nombre || id;
  if (modulosDeGLB && url && !ES_ARCHIVO) {
    try { usarModulosGLB(await cargarURL(url), id); galeria?.rehacerPiezas(); registrar(`Distribución cambiada a «${nombre}»`); return; } catch { /* sigue */ }
  }
  if (modulosDeGLB && grupoVagon.name === 'vagon_glb' && !url) {
    // El modelo cargado traía sus propios módulos: se vuelve a los de prueba
    modulosDeGLB = false;
  }
  construirDistribucion(id);
  registrar(`Distribución cambiada a «${nombre}»`);
  if (seleccionado && !modulos[seleccionado]) cerrarFicha();
}
on('#sel-distribucion', 'change', async e => { await cambiarDistribucion(e.target.value); emitirEstado(); });

on('#btn-vent', 'click', () => {
  sensores.ventReforzada = !sensores.ventReforzada; sensores.ventAuto = false;
  registrar(`Orden enviada al vagón: ventilación ${sensores.ventReforzada ? 'reforzada' : 'normal'}`);
});
on('#btn-aviso', 'click', () => {
  const est = viaje.estado();
  const destino = est.prox?.nombre || est.actual?.nombre;
  registrar(`Aviso enviado al personal de ${destino}: revisar y reponer la zona expositiva`);
  mostrarAviso(`Aviso enviado al personal de <b>${destino}</b>`, 3500);
});

// Mapa de la ruta
const mapa = $('#mapa') || document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const lats = viaje.paradas.map(p => p.lat), lons = viaje.paradas.map(p => p.lon);
const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
const escMapa = 100 / Math.max(la1 - la0, (lo1 - lo0) * 0.74);
const proy = (la, lo) => [10 + (lo - lo0) * 0.74 * escMapa + (100 - (lo1 - lo0) * 0.74 * escMapa) / 2, 10 + (la1 - la) * escMapa];
mapa.innerHTML = `<polyline points="${viaje.paradas.map(p => proy(p.lat, p.lon).join(',')).join(' ')}" fill="none" stroke="#a8714a" stroke-width="2"/>` +
  viaje.paradas.map(p => { const [x, y] = proy(p.lat, p.lon); return `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="#776d64" stroke-width="1.5"><title>${p.nombre}</title></circle>`; }).join('') +
  `<circle id="mapa-tren" r="5" fill="#663F34" stroke="#fff" stroke-width="2"/>`;

function sparkline(canvas, datos, min, max, color, umbral) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  if (umbral !== undefined) { const y = h - (umbral - min) / (max - min) * h; g.strokeStyle = 'rgba(181,65,46,.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); }
  if (datos.length < 2) return;
  g.strokeStyle = color; g.lineWidth = 1.6; g.beginPath();
  datos.forEach((v, i) => { const x = (i / 89) * w, y = h - THREE.MathUtils.clamp((v - min) / (max - min), 0, 1) * h; i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.stroke();
}

function actualizarPiezas() {
  const tb = $('#tabla-piezas tbody'); if (!tb) return;
  const horasViaje = viaje.t / 60;
  tb.innerHTML = CFG.piezas.map(p => {
    const uso = p.horasUso + horasViaje;
    const r = uso / p.vidaHoras;
    const color = r < 0.7 ? 'var(--ok)' : r < 0.9 ? 'var(--aviso)' : 'var(--mal)';
    const dias = Math.max(0, Math.round((p.vidaHoras - uso) / (CFG.usoHorasDia || 14)));
    return `<tr><td>${p.nombre}</td><td><span class="barra"><i style="width:${Math.min(100, r * 100)}%;background:${color}"></i></span>${Math.round(r * 100)}%</td><td style="color:${color}">${dias} días</td></tr>`;
  }).join('');
}

let ultimaAlertaAforo = -99;
function actualizarGestion(est) {
  if (ES_PASAJERO) return;
  const s = sensores;
  $('#g-vel').textContent = Math.round(est.v);
  $('#g-gps').innerHTML = `${est.lat.toFixed(3)}°N<br>${Math.abs(est.lon).toFixed(3)}°W`;
  const pu = $('#g-puertas'); pu.textContent = est.enEstacion ? 'Abiertas' : 'Cerradas'; pu.className = est.enEstacion ? 'aviso' : 'ok';
  const occ = Math.round(s.ocupacion);
  const o = $('#g-ocu'); o.textContent = occ; o.className = occ > s.aforo * 0.9 ? 'mal' : occ > s.aforo * 0.7 ? 'aviso' : '';
  $('#g-aforo').textContent = `de ${s.aforo}`;
  const c = $('#g-co2'); c.textContent = Math.round(s.co2); c.className = s.co2 > 800 ? 'mal' : s.co2 > 650 ? 'aviso' : 'ok';
  $('#g-temp').textContent = s.temp.toFixed(1);
  $('#g-hum').textContent = Math.round(s.hum);
  $('#g-kw').textContent = s.consumo().toFixed(1);
  $('#g-vent').textContent = s.ventReforzada ? (s.ventAuto ? 'Reforzada (auto)' : 'Reforzada') : 'Normal';
  $('#btn-vent').classList.toggle('activo', s.ventReforzada);
  sparkline($('#sp-ocu'), s.hist.ocu, 0, s.aforo, '#663F34');
  sparkline($('#sp-co2'), s.hist.co2, 400, 1100, '#3d6f9a', 800);
  const [x, y] = proy(est.lat, est.lon); const mt = $('#mapa-tren'); mt.setAttribute('cx', x); mt.setAttribute('cy', y);
}

function reglasAutomaticas() {
  const s = sensores;
  if (s.co2 > 800 && !s.ventReforzada) { s.ventReforzada = true; s.ventAuto = true; registrar('Automático: CO2 por encima de 800 ppm → ventilación reforzada', 'auto'); }
  if (s.ventAuto && s.co2 < 600) { s.ventReforzada = false; s.ventAuto = false; registrar('Automático: CO2 normalizado → ventilación normal', 'auto'); }
  if (s.ocupacion > s.aforo * 0.9 && viaje.t - ultimaAlertaAforo > 15) { ultimaAlertaAforo = viaje.t; registrar('Aforo casi completo: aviso en las pantallas de los coches contiguos', 'auto'); }
}

// ------------------------------------------------------------------ enlace entre las dos webs
// Si gestión y pasajero están abiertas en el mismo navegador (p. ej. para la presentación),
// la web del pasajero sigue el viaje, la distribución y el perfil de ambiente que marca gestión.
// En el tren real esto llegaría del servidor del vagón por la red IoT.
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('agora-gemelo') : null;
let ultimoMensaje = -1e9, perfilRecibido = null, distRecibida = null;
const sincronizado = () => performance.now() - ultimoMensaje < 4000;
function emitirEstado() {
  if (!canal || ES_PASAJERO) return;
  canal.postMessage({ t: viaje.t, enMarcha, factor: factorViaje, perfil: perfilVagon, dist: distribucionActual });
}
if (canal && ES_PASAJERO) canal.onmessage = async ({ data: m }) => {
  ultimoMensaje = performance.now();
  if (Math.abs(m.t - viaje.t) > 0.5) { viaje.saltar(m.t); terminarFoco(); }
  enMarcha = m.enMarcha; factorViaje = m.factor;
  if (m.perfil !== perfilRecibido) { perfilRecibido = perfilVagon = m.perfil; if (!calmaPasajero) ponerPerfil(m.perfil); }
  if (m.dist !== distRecibida) { distRecibida = m.dist; if (m.dist !== distribucionActual) await cambiarDistribucion(m.dist); }
};

// ------------------------------------------------------------------ kiosco (solo pasajero)
// Sin gestión conectada, el viaje de demostración arranca solo y se repite.
function reiniciarViajeDemo() {
  if (sincronizado()) return;
  viaje.saltar(0); sensores.ocupacion = 4; sensores.objetivo = 6; enMarcha = true;
}
const INACTIVIDAD_MS = 90 * 1000; // tras 90 s sin tocar la pantalla, vuelve al inicio
let ultimoToque = performance.now();
let enInicio = true; // ya está en la primera tarjeta sin que nadie la toque: no hace falta reiniciar otra vez
function volverAlInicio({ bienvenida = false } = {}) {
  const reiniciar = () => {
    cerrarFicha();
    if (ES_PASAJERO) {
      $('#panel-audio')?.classList.add('oculto'); $('#btn-audio')?.setAttribute('aria-expanded', 'false');
      galeria?.cerrarAmpliada(); ponerVista('galeria'); galeria?.ir(0, { instantaneo: true }); enInicio = true;
    } else ponerVista('aerea');
    calmaPasajero = false; ponerPerfil(perfilVagon);
    ponerVoz(true);
  };
  // Tras la inactividad se repite la entradilla del logo; la web se reinicia cuando ya está tapada.
  if (bienvenida && ES_PASAJERO) reproducirEntradilla({ alCubrir: reiniciar }); else reiniciar();
}
if (ES_PASAJERO) {
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { ultimoToque = performance.now(); enInicio = false; }, true));
  setInterval(() => {
    const libre = performance.now() - ultimoToque > INACTIVIDAD_MS;
    if (libre && !narrando && !enInicio) volverAlInicio({ bienvenida: true });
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
function iniciarPasajero() {
  $$('[data-icono]').forEach(el => { el.innerHTML = ICONO[el.dataset.icono] || ''; });
  galeria = crearGaleria({
    fichas: CFG.fichas.map(f => fichaPorId[f.id]),
    piezaDe, subtitulo: subtituloFicha,
    alEscuchar: f => hablar(f, true),
    alCambiar: () => { if (!narrando) callar(); }
  });
  galeria.hacerFotos();
  const panelAudio = $('#panel-audio'), btnAudio = $('#btn-audio');
  const abrirAudio = (si) => { panelAudio.classList.toggle('oculto', !si); btnAudio.setAttribute('aria-expanded', String(si)); btnAudio.classList.toggle('activo', si); };
  btnAudio.onclick = () => abrirAudio(panelAudio.classList.contains('oculto'));
  on('#audio-cerrar', 'click', () => abrirAudio(false));
  on('#btn-escuchar-ruta', 'click', () => {
    const est = viaje.estado();
    const k = viaje.paradas.findIndex(p => p.minuto > viaje.t && p.ficha);
    const p = viaje.paradas[k] || viaje.paradas[viaje.paradas.length - 1];
    const f = fichaPorId[p?.ficha]; if (!f) return;
    mostrarAviso(`Escuchando <b>${f.titulo}</b>`, 8000);
    if (vista === 'galeria') galeria.ir(f.id);
    hablar(f, true);
  });
}

function redimensionar() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  pedirRender();
}
addEventListener('resize', redimensionar);

// ------------------------------------------------------------------ bucle
const reloj = new THREE.Clock();
const ultimaCamara = new THREE.Matrix4(); let ultimoRender = -1;
let acumUI = 0;
function bucle() {
  const dt = Math.min(0.1, reloj.getDelta());
  if (enMarcha) {
    const dMin = dt * factorViaje / 60;
    viaje.avanzar(dMin).forEach(procesarEvento);
    sensores.paso(dMin, viaje.estado());
    reglasAutomaticas();
  }
  acumUI += dt;
  if (acumUI > 0.2) {
    acumUI = 0;
    const est = actualizarViajeUI();
    actualizarGestion(est);
    if (ES_GESTION && Math.random() < 0.15) emitirEstado();
    if (Math.random() < 0.1) actualizarPiezas();
  }
  if (vista === 'paseo') moverPaseo(dt);
  else if (vista === 'galeria') { /* cámara fija de fondo */ }
  else {
    if (animOrbita) {
      orbita.target.lerp(animOrbita.target, Math.min(1, dt * 2.5));
      camera.position.lerp(animOrbita.pos, Math.min(1, dt * 2.5));
      if (camera.position.distanceTo(animOrbita.pos) < 0.05) animOrbita = null;
    }
    orbita.update();
  }
  // Solo dibuja si la cámara se ha movido o algo ha cambiado (y una vez por segundo por seguridad)
  camera.updateMatrixWorld();
  const movida = !camera.matrixWorld.equals(ultimaCamara);
  if (sucio || movida || reloj.elapsedTime - ultimoRender > 1) {
    ultimaCamara.copy(camera.matrixWorld); sucio = false; ultimoRender = reloj.elapsedTime;
    moverEtiquetas();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(bucle);
}

// ------------------------------------------------------------------ inicio
$('#nombre-proyecto').textContent = CFG.proyecto?.nombre || 'ÁGORA';
$('#subtitulo').textContent = ES_GESTION
  ? `Gestión del vagón · ${CFG.proyecto?.ruta || ''}`
  : `${CFG.proyecto?.subtitulo || ''} · ${CFG.proyecto?.ruta || ''}`;
construirDistribucion(distribucionActual);
actualizarSelectorDistribucion();
construirPista();
if (ES_PASAJERO) iniciarPasajero();
ponerVista(ES_PASAJERO ? 'galeria' : 'aerea');
ponerPerfil('dia');
actualizarPiezas();
registrar('Gemelo digital iniciado · datos de sensores simulados');
cargarAutomatico().then(() => { if (modulosDeGLB) galeria?.rehacerPiezas(); });
if (ES_PASAJERO) { setTimeout(reiniciarViajeDemo, 1500); reproducirEntradilla(); }
bucle();
window.__agora = { APP, viaje, sensores, seleccionar, ponerVista, ponerPerfil, cargarArchivo, volverAlInicio, paseo, camera, get galeria() { return galeria; } };
