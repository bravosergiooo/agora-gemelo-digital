// ÁGORA · Gemelo digital · aplicación principal
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { construirVagon, construirModulo, construirPanel, construirBanco, materiales, HL, ZONA, PASO, TECHO_RAILES } from './vagon.js';
import { Viaje, Sensores } from './sim.js';

const CFG = window.AGORA;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const fichaPorId = Object.fromEntries(CFG.fichas.map((f, n) => [f.id, { ...f, n: n + 1 }]));
const ES_ARCHIVO = location.protocol === 'file:';

// ------------------------------------------------------------------ escena
const contenedor = $('#escena');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true;
contenedor.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e3d8);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 200);
const M = materiales();

const corte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.05); // vista aérea: corta por encima de 2,05 m

// Luces
const hemi = new THREE.HemisphereLight(0xfff8ee, 0x8a7560, 1.2);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(-6, 10, 4); scene.add(sol);
const lucesTecho = [];
for (let x = -9; x <= 9; x += 3) {
  const l = new THREE.PointLight(0xfff1dc, 3, 6, 1.6); l.position.set(x, TECHO_RAILES - 0.15, 0);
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
  M.ventana.emissiveIntensity = p.ventana;
  scene.background.setHex(vista === 'aerea' ? p.fondo : 0x000000);
  renderer.toneMappingExposure = p.expo;
  sensores.perfil = enFoco ? 'foco' : perfilActual;
}

// ------------------------------------------------------------------ modelo
let grupoVagon = construirVagon(M);
scene.add(grupoVagon);
let grupoModulos = new THREE.Group(); scene.add(grupoModulos);
let grupoPersonas = new THREE.Group(); scene.add(grupoPersonas);
let modulos = {};          // id -> { grupo, ficha }
let modulosDeGLB = false;  // true si los módulos vienen del modelo cargado
let distribucionActual = CFG.distribuciones[0]?.id;
let ocupados = [];         // posiciones ocupadas (para colocar personas)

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
  modulos = {}; ocupados = [];
  const d = CFG.distribuciones.find(x => x.id === id) || CFG.distribuciones[0];
  distribucionActual = d.id;
  d.modulos.forEach(def => {
    const g = construirModulo(def, fichaPorId[def.id], M);
    grupoModulos.add(g); registrarModulo(def.id, g);
    ocupados.push(new THREE.Vector2(def.i * PASO, def.j * PASO));
  });
  d.paneles.forEach(p => {
    grupoModulos.add(construirPanel(p, M));
    const s = p.lado >= 0 ? 1 : -1;
    for (let t = 0; t <= 1; t += 0.25) ocupados.push(new THREE.Vector2(p.i * PASO + 0.8 * t, s * (1.4 - 0.8 * t)));
  });
  d.bancos.forEach(b => { grupoModulos.add(construirBanco(b, M)); ocupados.push(new THREE.Vector2(b.i * PASO, b.j * PASO)); });
  scene.add(grupoModulos);
  colocarPersonas(true);
  rehacerEtiquetas();
  rehacerListaPiezas();
}

// Personas (marcadores de ocupación)
const PERSONA_COLORES = [0x6b7b8c, 0x8c6b5a, 0x5d7a63, 0x9a8a6a, 0x7a6b8c, 0x4f5f6f];
const huecos = [];
function colocarPersonas(recalcular) {
  if (recalcular) {
    huecos.length = 0;
    let semilla = 7; const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    let intentos = 0;
    while (huecos.length < 80 && intentos++ < 4000) {
      const x = (rnd() * 2 - 1) * (ZONA - 0.4), z = (rnd() * 2 - 1) * 1.05;
      const p = new THREE.Vector2(x, z);
      if (ocupados.some(o => o.distanceTo(p) < 0.5)) continue;
      if (huecos.some(o => o.distanceTo(p) < 0.45)) continue;
      huecos.push(p);
    }
    scene.remove(grupoPersonas); grupoPersonas = new THREE.Group(); scene.add(grupoPersonas);
    const geo = new THREE.CapsuleGeometry(0.15, 1.15, 4, 10);
    const cab = new THREE.SphereGeometry(0.1, 12, 10);
    huecos.forEach((h, n) => {
      const mat = new THREE.MeshStandardMaterial({ color: PERSONA_COLORES[n % PERSONA_COLORES.length], roughness: 0.9 });
      const g = new THREE.Group();
      const c = new THREE.Mesh(geo, mat); c.position.y = 0.74; c.scale.set(1, 1, 0.65); g.add(c);
      const k = new THREE.Mesh(cab, new THREE.MeshStandardMaterial({ color: 0xd8b99a })); k.position.y = 1.58; g.add(k);
      g.position.set(h.x, 0, h.y); g.visible = false; g.userData.fase = n * 1.7;
      grupoPersonas.add(g);
    });
  }
  const n = Math.round(sensores.ocupacion);
  grupoPersonas.children.forEach((p, i) => { p.visible = i < n && vista === 'aerea'; });
}

// ------------------------------------------------------------------ carga de GLB
const draco = new DRACOLoader(); draco.setDecoderPath('draco/');
const gltfLoader = new GLTFLoader(); gltfLoader.setDRACOLoader(draco);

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
    if (o.isMesh) { o.material.side = THREE.DoubleSide; }
  });
  return encontrados;
}

function usarModeloCompleto(raiz, nombre) {
  const encontrados = prepararGLB(raiz);
  scene.remove(grupoVagon);
  grupoVagon = raiz; grupoVagon.name = 'vagon_glb';
  scene.add(grupoVagon);
  const ids = Object.keys(encontrados);
  if (ids.length) {
    scene.remove(grupoModulos); grupoModulos = new THREE.Group(); scene.add(grupoModulos);
    modulos = {}; ocupados = [];
    ids.forEach(id => {
      registrarModulo(id, encontrados[id]);
      const p = encontrados[id].getWorldPosition(new THREE.Vector3()); ocupados.push(new THREE.Vector2(p.x, p.z));
    });
    modulosDeGLB = true;
    colocarPersonas(true); rehacerEtiquetas(); rehacerListaPiezas();
  }
  actualizarSelectorDistribucion();
  registrar(`Modelo cargado: ${nombre}${ids.length ? ` (${ids.length} módulos)` : ' (se mantienen los módulos de prueba)'}`, 'auto');
}

function usarModulosGLB(raiz, idDist) {
  const encontrados = prepararGLB(raiz, { comoModulos: true });
  scene.remove(grupoModulos); grupoModulos = raiz; scene.add(grupoModulos);
  modulos = {}; ocupados = [];
  Object.entries(encontrados).forEach(([id, o]) => {
    registrarModulo(id, o);
    const p = o.getWorldPosition(new THREE.Vector3()); ocupados.push(new THREE.Vector2(p.x, p.z));
  });
  modulosDeGLB = true; distribucionActual = idDist;
  colocarPersonas(true); rehacerEtiquetas(); rehacerListaPiezas();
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
$('#input-glb').addEventListener('change', e => { const f = e.target.files[0]; if (f) cargarArchivo(f); });
addEventListener('dragover', e => { e.preventDefault(); $('#soltar').classList.remove('oculto'); });
addEventListener('dragleave', e => { if (e.target === $('#soltar')) $('#soltar').classList.add('oculto'); });
addEventListener('drop', e => {
  e.preventDefault(); $('#soltar').classList.add('oculto');
  const f = e.dataTransfer.files[0]; if (f) cargarArchivo(f);
});

// ------------------------------------------------------------------ cámara
let vista = 'aerea';
const orbita = new OrbitControls(camera, renderer.domElement);
orbita.enableDamping = true; orbita.maxPolarAngle = Math.PI * 0.47; orbita.minDistance = 2; orbita.maxDistance = 30;
orbita.target.set(0, 0.6, 0);
camera.position.set(-9, 8.5, 9);

const paseo = { yaw: 0, pitch: -0.08, pos: new THREE.Vector3(-HL + 1, 1.6, 0), destino: null, mirarA: null, teclas: {} };

function ponerVista(v) {
  vista = v;
  $$('#selector-vista button').forEach(b => b.classList.toggle('activo', b.dataset.vista === v));
  $('#mandos-paseo').classList.toggle('oculto', v !== 'paseo');
  renderer.clippingPlanes = v === 'aerea' ? [corte] : [];
  orbita.enabled = v === 'aerea';
  if (v === 'aerea') { camera.position.set(-9, 8.5, 9); orbita.target.set(0, 0.6, 0); }
  else { paseo.pos.set(-HL + 1.2, 1.6, 0); paseo.yaw = 0; paseo.pitch = -0.08; paseo.destino = null; }
  aplicarLuz(); colocarPersonas(false);
}
$$('#selector-vista button').forEach(b => b.onclick = () => ponerVista(b.dataset.vista));

function limitar(p) {
  p.x = THREE.MathUtils.clamp(p.x, -HL + 0.4, HL - 0.4);
  p.z = THREE.MathUtils.clamp(p.z, -1.05, 1.05);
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
  if (paseo.destino) {
    paseo.pos.lerp(paseo.destino, Math.min(1, dt * 2.5));
    if (paseo.pos.distanceTo(paseo.destino) < 0.02) paseo.destino = null;
  }
  if (paseo.mirarA) {
    const d = paseo.mirarA.clone().sub(paseo.pos);
    const yaw = Math.atan2(d.z, d.x), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    let dy = yaw - paseo.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    paseo.yaw += dy * Math.min(1, dt * 3); paseo.pitch += (pitch - paseo.pitch) * Math.min(1, dt * 3);
  }
  limitar(paseo.pos);
  camera.position.copy(paseo.pos);
  camera.lookAt(paseo.pos.clone().add(new THREE.Vector3(Math.cos(paseo.yaw) * Math.cos(paseo.pitch), Math.sin(paseo.pitch), Math.sin(paseo.yaw) * Math.cos(paseo.pitch))));
}

const MAPA_TECLAS = { ArrowUp: 'del', KeyW: 'del', ArrowDown: 'atr', KeyS: 'atr', ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der' };
addEventListener('keydown', e => { if (MAPA_TECLAS[e.code] && vista === 'paseo' && !/INPUT|SELECT/.test(e.target.tagName)) { paseo.teclas[MAPA_TECLAS[e.code]] = true; e.preventDefault(); } });
addEventListener('keyup', e => { if (MAPA_TECLAS[e.code]) paseo.teclas[MAPA_TECLAS[e.code]] = false; });
$$('#mandos-paseo button').forEach(b => {
  const k = b.dataset.mov;
  b.addEventListener('pointerdown', () => paseo.teclas[k] = true);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => paseo.teclas[k] = false));
});

// Arrastrar para mirar (paseo) y clic para seleccionar (ambas vistas)
const ray = new THREE.Raycaster();
let pulsado = null;
renderer.domElement.addEventListener('pointerdown', e => { pulsado = { x: e.clientX, y: e.clientY, yaw: paseo.yaw, pitch: paseo.pitch, mov: 0 }; });
addEventListener('pointermove', e => {
  if (!pulsado) return;
  const dx = e.clientX - pulsado.x, dy = e.clientY - pulsado.y;
  pulsado.mov = Math.max(pulsado.mov, Math.hypot(dx, dy));
  if (vista === 'paseo' && pulsado.mov > 4) {
    paseo.mirarA = null;
    paseo.yaw = pulsado.yaw + dx * 0.004;
    paseo.pitch = THREE.MathUtils.clamp(pulsado.pitch - dy * 0.004, -1.1, 1.1);
  }
});
addEventListener('pointerup', e => {
  if (pulsado && pulsado.mov < 5 && e.target === renderer.domElement) clicEscena(e);
  pulsado = null;
});
renderer.domElement.addEventListener('wheel', e => {
  if (vista !== 'paseo') return;
  const dir = new THREE.Vector3(Math.cos(paseo.yaw), 0, Math.sin(paseo.yaw));
  paseo.destino = paseo.pos.clone().addScaledVector(dir, -Math.sign(e.deltaY) * 0.6); limitar(paseo.destino);
  paseo.mirarA = null;
}, { passive: true });

function clicEscena(e) {
  const p = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(p, camera);
  const objetivos = [grupoModulos, grupoVagon];
  let hits = ray.intersectObjects(objetivos, true);
  if (vista === 'aerea') hits = hits.filter(h => h.point.y <= 2.05);
  const h = hits[0];
  if (!h) return;
  let o = h.object; while (o && !o.userData.modulo) o = o.parent;
  if (o && modulos[o.userData.modulo]) { seleccionar(o.userData.modulo, { acercar: true }); return; }
  if (vista === 'paseo' && h.object.name === 'suelo' || (vista === 'paseo' && h.point.y < 0.05)) {
    paseo.destino = new THREE.Vector3(h.point.x, 1.6, h.point.z); limitar(paseo.destino); paseo.mirarA = null;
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
  $('#ficha-num').textContent = `Pieza ${f.n} de ${CFG.fichas.length}`;
  $('#ficha-titulo').textContent = f.titulo;
  $('#ficha-lugar').textContent = f.lugar || '';
  $('#ficha-texto').textContent = f.texto;
  const img = $('#ficha-imagen');
  if (f.imagen) { img.src = f.imagen; img.hidden = false; } else img.hidden = true;
  $('#ficha').classList.remove('oculto');
  $$('#lista-piezas li').forEach(li => li.classList.toggle('activo', li.dataset.id === id));
  $$('.etiqueta').forEach(el => el.classList.toggle('activo', el.dataset.id === id));
  if (m && acercar) {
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
$('#ficha-cerrar').onclick = () => { $('#ficha').classList.add('oculto'); if (seleccionado) resaltar(seleccionado, false); seleccionado = null; callar(); $$('.etiqueta').forEach(el => el.classList.remove('activo')); };
$('#ficha-escuchar').onclick = () => { const f = fichaPorId[seleccionado]; if (f) hablar(f, true); };
function vecina(d) {
  const ids = CFG.fichas.map(f => f.id).filter(id => modulos[id]);
  if (!ids.length) return;
  const k = (ids.indexOf(seleccionado) + d + ids.length) % ids.length;
  seleccionar(ids[k], { acercar: true });
}
$('#ficha-anterior').onclick = () => vecina(-1);
$('#ficha-siguiente').onclick = () => vecina(1);

let animOrbita = null;
function animarOrbita(target, pos) { animOrbita = { target, pos }; }

// Etiquetas numeradas sobre los módulos
let etiquetas = [];
function rehacerEtiquetas() {
  const cont = $('#etiquetas'); cont.innerHTML = ''; etiquetas = [];
  Object.entries(modulos).forEach(([id, m]) => {
    const el = document.createElement('div'); el.className = 'etiqueta'; el.dataset.id = id;
    el.innerHTML = `<div class="num">${m.ficha.n}</div><span class="t">${m.ficha.titulo}</span>`;
    el.onclick = () => seleccionar(id, { acercar: true });
    cont.appendChild(el);
    const c = centroModulo(id); const caja = new THREE.Box3().setFromObject(m.grupo);
    etiquetas.push({ el, pos: new THREE.Vector3(c.x, Math.min(caja.max.y + 0.25, 1.95), c.z) });
  });
}
function moverEtiquetas() {
  const v = new THREE.Vector3();
  etiquetas.forEach(({ el, pos }) => {
    v.copy(pos).project(camera);
    const dentro = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    const dist = camera.position.distanceTo(pos);
    el.style.display = dentro && (vista === 'aerea' || dist < 9) ? 'flex' : 'none';
    el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px';
    el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
  });
}

function rehacerListaPiezas() {
  const ol = $('#lista-piezas'); ol.innerHTML = '';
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
let audioActual = null;
function callar() {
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
  const u = new SpeechSynthesisUtterance(`${f.titulo}. ${f.texto}`);
  u.lang = 'es-ES';
  u.voice = voces.find(v => v.lang === 'es-ES') || voces.find(v => v.lang?.startsWith('es')) || null;
  u.volume = calma ? 0.4 : 1; u.rate = calma ? 0.9 : 1;
  u.onend = () => alTerminar && alTerminar();
  u.onerror = () => alTerminar && alTerminar();
  speechSynthesis.speak(u);
}
$('#btn-voz').onclick = () => { vozActiva = !vozActiva; $('#btn-voz').textContent = vozActiva ? 'Voz: sí' : 'Voz: no'; if (!vozActiva) callar(); };

function ponerPerfil(p) {
  perfilActual = p; calma = p === 'calma';
  document.body.classList.toggle('calma', calma);
  $('#btn-calma').classList.toggle('activo', calma);
  $('#sel-ambiente').value = p;
  aplicarLuz();
}
$('#btn-calma').onclick = () => { ponerPerfil(calma ? 'dia' : 'calma'); registrar(calma ? 'Pasajero activa el modo calma' : 'Modo calma desactivado'); };
$('#sel-ambiente').onchange = e => { ponerPerfil(e.target.value); registrar(`Perfil de ambiente: ${e.target.selectedOptions[0].text}`); };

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
  pista.addEventListener('click', e => {
    const r = pista.getBoundingClientRect();
    viaje.saltar(((e.clientX - r.left) / r.width) * viaje.fin);
    terminarFoco(); actualizarViajeUI();
  });
}

$('#btn-play').onclick = () => {
  if (viaje.t >= viaje.fin) { viaje.saltar(0); sensores.ocupacion = 4; sensores.objetivo = 6; }
  enMarcha = !enMarcha;
  $('#btn-play').textContent = enMarcha ? '❚❚ Pausa' : '▶ Continuar';
  if (enMarcha && viaje.t === 0) registrar(`Salida desde ${viaje.paradas[0].nombre}`);
};

// Cola de narraciones para que no se pisen
const cola = []; let narrando = false;
function encolar(item) { cola.push(item); if (!narrando) siguienteNarracion(); }
function siguienteNarracion() {
  const it = cola.shift();
  if (!it) { narrando = false; terminarFoco(); return; }
  narrando = true;
  mostrarAviso(it.html, 14000);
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
function terminarFoco() { enFoco = false; focoNarracion.intensity = 0; aplicarLuz(); }

function procesarEvento(e) {
  if (e.tipo === 'aviso') {
    const f = fichaPorId[e.ficha];
    registrar(`Narración geolocalizada: ${f?.titulo} (${e.parada.nombre} en ${e.faltan} min)`, 'auto');
    encolar({ ficha: e.ficha, html: `Próxima parada: <b>${e.parada.nombre}</b> en ${e.faltan} min · Os contamos la historia de <b>${f?.titulo}</b>` });
  } else if (e.tipo === 'poi') {
    const f = fichaPorId[e.ficha];
    registrar(`Punto de interés: ${e.poi.nombre}`, 'auto');
    encolar({ ficha: e.ficha, html: `Mirad por la ventana: <b>${e.poi.nombre}</b>` });
  } else if (e.tipo === 'llegada') {
    const final = e.k === viaje.paradas.length - 1;
    registrar(`Llegada a ${e.parada.nombre} · puertas abiertas`);
    sensores.trasParada(e.k, final);
    if (!narrando) mostrarAviso(`Llegamos a <b>${e.parada.nombre}</b>${final ? ' · Final de trayecto' : ''}`, 5000);
    if (final) { enMarcha = false; $('#btn-play').textContent = '↺ Repetir viaje'; }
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
  return est;
}

// ------------------------------------------------------------------ panel de gestión
const registroUl = $('#registro');
function registrar(txt, clase = '') {
  const li = document.createElement('li'); if (clase) li.className = clase;
  li.innerHTML = `<time>${hora(viaje?.t || 0)}</time>${txt}`;
  registroUl.prepend(li);
  while (registroUl.children.length > 60) registroUl.lastChild.remove();
}

function actualizarSelectorDistribucion() {
  const sel = $('#sel-distribucion'); sel.innerHTML = '';
  CFG.distribuciones.forEach(d => { const o = document.createElement('option'); o.value = d.id; o.textContent = d.nombre; sel.appendChild(o); });
  sel.value = distribucionActual;
}
$('#sel-distribucion').onchange = async e => {
  const id = e.target.value, url = CFG.modelo?.distribuciones?.[id];
  const nombre = e.target.selectedOptions[0].text;
  if (modulosDeGLB && url && !ES_ARCHIVO) {
    try { usarModulosGLB(await cargarURL(url), id); registrar(`Distribución cambiada a «${nombre}»`); return; } catch { /* sigue */ }
  }
  if (modulosDeGLB && grupoVagon.name === 'vagon_glb' && !url) {
    // El modelo cargado traía sus propios módulos: se vuelve a los de prueba
    modulosDeGLB = false;
  }
  construirDistribucion(id);
  registrar(`Distribución cambiada a «${nombre}»`);
  if (seleccionado && !modulos[seleccionado]) $('#ficha-cerrar').click();
};

$('#btn-vent').onclick = () => {
  sensores.ventReforzada = !sensores.ventReforzada; sensores.ventAuto = false;
  registrar(`Orden enviada al vagón: ventilación ${sensores.ventReforzada ? 'reforzada' : 'normal'}`);
};
$('#btn-aviso').onclick = () => {
  const est = viaje.estado();
  const destino = est.prox?.nombre || est.actual?.nombre;
  registrar(`Aviso enviado al personal de ${destino}: revisar y reponer la zona expositiva`);
  mostrarAviso(`Aviso enviado al personal de <b>${destino}</b>`, 3500);
};

// Mapa de la ruta
const mapa = $('#mapa');
const lats = viaje.paradas.map(p => p.lat), lons = viaje.paradas.map(p => p.lon);
const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
const escMapa = 100 / Math.max(la1 - la0, (lo1 - lo0) * 0.74);
const proy = (la, lo) => [10 + (lo - lo0) * 0.74 * escMapa + (100 - (lo1 - lo0) * 0.74 * escMapa) / 2, 10 + (la1 - la) * escMapa];
mapa.innerHTML = `<polyline points="${viaje.paradas.map(p => proy(p.lat, p.lon).join(',')).join(' ')}" fill="none" stroke="#a8714a" stroke-width="2"/>` +
  viaje.paradas.map(p => { const [x, y] = proy(p.lat, p.lon); return `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="#776d64" stroke-width="1.5"><title>${p.nombre}</title></circle>`; }).join('') +
  `<circle id="mapa-tren" r="5" fill="#7a4a2b" stroke="#fff" stroke-width="2"/>`;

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
  const tb = $('#tabla-piezas tbody');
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
  sparkline($('#sp-ocu'), s.hist.ocu, 0, s.aforo, '#7a4a2b');
  sparkline($('#sp-co2'), s.hist.co2, 400, 1100, '#3d6f9a', 800);
  const [x, y] = proy(est.lat, est.lon); const mt = $('#mapa-tren'); mt.setAttribute('cx', x); mt.setAttribute('cy', y);
}

function reglasAutomaticas() {
  const s = sensores;
  if (s.co2 > 800 && !s.ventReforzada) { s.ventReforzada = true; s.ventAuto = true; registrar('Automático: CO2 por encima de 800 ppm → ventilación reforzada', 'auto'); }
  if (s.ventAuto && s.co2 < 600) { s.ventReforzada = false; s.ventAuto = false; registrar('Automático: CO2 normalizado → ventilación normal', 'auto'); }
  if (s.ocupacion > s.aforo * 0.9 && viaje.t - ultimaAlertaAforo > 15) { ultimaAlertaAforo = viaje.t; registrar('Aforo casi completo: aviso en las pantallas de los coches contiguos', 'auto'); }
}

// ------------------------------------------------------------------ modo
function ponerModo(m) {
  document.body.classList.toggle('modo-pasajero', m === 'pasajero');
  document.body.classList.toggle('modo-gestion', m === 'gestion');
  $$('#selector-modo button').forEach(b => b.classList.toggle('activo', b.dataset.modo === m));
  setTimeout(redimensionar, 0);
}
$$('#selector-modo button').forEach(b => b.onclick = () => ponerModo(b.dataset.modo));

function redimensionar() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', redimensionar);

// ------------------------------------------------------------------ bucle
const reloj = new THREE.Clock();
let acumUI = 0;
function bucle() {
  const dt = Math.min(0.1, reloj.getDelta());
  if (enMarcha) {
    const factor = Number($('#sel-velocidad').value); // segundos de viaje por segundo real
    const dMin = dt * factor / 60;
    viaje.avanzar(dMin).forEach(procesarEvento);
    sensores.paso(dMin, viaje.estado());
    reglasAutomaticas();
  }
  acumUI += dt;
  if (acumUI > 0.2) {
    acumUI = 0;
    const est = actualizarViajeUI();
    actualizarGestion(est);
    colocarPersonas(false);
    if (Math.random() < 0.1) actualizarPiezas();
  }
  if (vista === 'paseo') moverPaseo(dt);
  else {
    if (animOrbita) {
      orbita.target.lerp(animOrbita.target, Math.min(1, dt * 2.5));
      camera.position.lerp(animOrbita.pos, Math.min(1, dt * 2.5));
      if (camera.position.distanceTo(animOrbita.pos) < 0.05) animOrbita = null;
    }
    orbita.update();
  }
  if (!calma) {
    const t = reloj.elapsedTime;
    grupoPersonas.children.forEach(p => { if (p.visible) p.rotation.y = Math.sin(t * 0.4 + p.userData.fase) * 0.6; });
  }
  moverEtiquetas();
  renderer.render(scene, camera);
  requestAnimationFrame(bucle);
}

// ------------------------------------------------------------------ inicio
$('#nombre-proyecto').textContent = CFG.proyecto?.nombre || 'ÁGORA';
$('#subtitulo').textContent = `${CFG.proyecto?.subtitulo || ''} · ${CFG.proyecto?.ruta || ''}`;
construirDistribucion(distribucionActual);
actualizarSelectorDistribucion();
construirPista();
ponerVista('aerea');
ponerPerfil('dia');
actualizarPiezas();
registrar('Gemelo digital iniciado · datos de sensores simulados');
cargarAutomatico();
bucle();
window.__agora = { viaje, sensores, seleccionar, ponerVista, ponerModo, ponerPerfil, cargarArchivo };
