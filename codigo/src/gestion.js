// ÁGORA · Web de GESTIÓN · Centro de control por capas (inspector técnico sin scroll).
// main.js la crea solo cuando <body data-app="gestion">. El vagón se ve en maqueta clay (monocroma);
// al elegir una capa se tiñen solo los elementos de ese sistema, se pueden seleccionar con un clic
// y los paneles laterales muestran solo las métricas y controles de esa capa.
import * as THREE from 'three';
import { N_ZONAS, POR_HILERA, EFECTOS, COLORES_AMBIENTE } from './ambiente.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lim = (x, a, b) => Math.min(b, Math.max(a, x));
const coma = (x, d = 1) => x.toFixed(d).replace('.', ',');

// Capas y su color de acento (en web/estilos.css están los mismos colores como variables --capa-*)
export const CAPAS = {
  general:       { nombre: 'General',     color: 0x7a6a63 },
  iluminacion:   { nombre: 'Iluminación', color: 0xD99B26 },
  modulos:       { nombre: 'Módulos',     color: 0x673C33 },
  mantenimiento: { nombre: 'Materiales',  color: 0x3D5A45 },
  clima:         { nombre: 'Clima',       color: 0x5B84B1 }
};
const VERDE = new THREE.Color(0x3D5A45), NARANJA = new THREE.Color(0xD24C19);

// Piezas de mantenimiento: clave -> palabras que la reconocen en los nombres de los objetos de un .glb
const PIEZAS_NOMBRE = {
  tapiceria: /tapicer|cojin|coj[ií]n|asiento|banco/i,
  pantallas: /pantalla|screen|display|tactil/i,
  focos: /foco|spot|luminaria/i,
  baldosas: /baldosa|suelo|floor|tile|pavimento/i,
  sensores: /sensor/i,
  garra: /garra|grua|gr[uú]a|claw/i
};
// Marca sistemas y piezas en un .glb según el nombre de cada objeto (los hijos lo heredan)
export function etiquetarPorNombre(raiz) {
  raiz.traverse(o => {
    const n = o.name || '';
    if (!n) return;
    if (/rail|ra[ií]l|foco|spot|luminaria|luz|light/i.test(n)) o.userData.sistema ??= 'iluminacion';
    if (/sensor|clima|hvac|conducto|duct|difusor|rejilla_aire|ventila/i.test(n)) o.userData.sistema ??= 'clima';
    for (const [clave, re] of Object.entries(PIEZAS_NOMBRE)) if (re.test(n)) { o.userData.pieza ??= clave; break; }
  });
}
// Etiquetas de una malla: las suyas o las del primer antepasado que las tenga
function etiquetasDe(o) {
  let sistema, pieza, modulo, descripcion;
  for (let p = o; p; p = p.parent) {
    sistema ??= p.userData.sistema; pieza ??= p.userData.pieza;
    modulo ??= p.userData.modulo; descripcion ??= p.userData.descripcion;
  }
  return { sistema, pieza, modulo, descripcion };
}
// Clave de una pieza de contenidos.js (si no trae «clave», se deduce de su nombre)
const claveDe = (p) => p.clave || Object.entries(PIEZAS_NOMBRE).find(([, re]) => re.test(p.nombre))?.[0] || p.nombre;

export function crearGestion(ctx) {
  const { CFG, fichaPorId, viaje, sensores, hora } = ctx;
  const piezas = CFG.piezas.map(p => ({ ...p, clave: claveDe(p) }));
  let capa = 'general';
  let seleccion = null;   // { tipo: 'modulo', id } | { tipo: 'pieza', clave } | { tipo: 'objeto', malla }
  const cuerpo = document.body;

  // ---------------------------------------------------------------- materiales de capa
  const NEUTRO_MOD = new THREE.MeshStandardMaterial({ color: 0xE6DFD6, roughness: 0.9 });
  const cacheMat = new Map();
  function matColor(hex, sel = false) {
    const k = hex + (sel ? 's' : '');
    if (!cacheMat.has(k)) cacheMat.set(k, new THREE.MeshStandardMaterial({
      color: hex, emissive: hex, emissiveIntensity: sel ? 0.6 : 0.22, roughness: 0.6 }));
    return cacheMat.get(k);
  }
  // Mantenimiento: un material por pieza, con el color de su desgaste (verde → naranja)
  const matPieza = {};
  function colorDesgaste(r) { return VERDE.clone().lerp(NARANJA, lim((r - 0.6) / 0.35, 0, 1)); }
  function desgaste(p) {
    const uso = p.horasUso + viaje.t / 60;
    const r = uso / p.vidaHoras;
    return { uso, r, dias: Math.max(0, Math.round((p.vidaHoras - uso) / (CFG.usoHorasDia || 14))) };
  }
  function actualizarMatPiezas() {
    piezas.forEach(p => {
      const c = colorDesgaste(desgaste(p).r);
      matPieza[p.clave] ??= {
        normal: new THREE.MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 0.2 }),
        sel: new THREE.MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 0.65 })
      };
      for (const m of Object.values(matPieza[p.clave])) { m.color.copy(c); m.emissive.copy(c); }
    });
  }

  // Cada malla guarda su material base (clay) y sus etiquetas la primera vez que se ve
  function prepararMalla(o) {
    const t = etiquetasDe(o);
    o.userData.tags = t;
    let base = Array.isArray(o.material) ? o.material[0] : o.material;
    if (t.modulo && !base.transparent) base = NEUTRO_MOD; // maquetas y muebles de los módulos, en gris neutro
    o.userData.matBase = base;
  }
  function materialCapa(o) {
    const t = o.userData.tags, base = o.userData.matBase;
    if (base.transparent) return null;
    const c = CAPAS[capa].color;
    if (capa === 'iluminacion' && t.sistema === 'iluminacion') return matColor(c, seleccion?.malla === o);
    if (capa === 'clima' && t.sistema === 'clima') return matColor(c, seleccion?.malla === o);
    if (capa === 'modulos' && t.modulo && ctx.modulos()[t.modulo]) return matColor(c, seleccion?.id === t.modulo);
    if (capa === 'mantenimiento' && t.pieza && matPieza[t.pieza]) return matPieza[t.pieza][seleccion?.clave === t.pieza ? 'sel' : 'normal'];
    return null;
  }
  // Pinta el modelo según la capa: lo resaltado no se corta (los raíles y sensores del techo se ven sobre la sección)
  function pintar() {
    ctx.ambiente?.mostrarPerimetro(capa === 'iluminacion');   // la luz de perímetro solo se ve en su capa
    for (const raiz of ctx.raices()) raiz.traverse(o => {
      if (!o.isMesh || o.userData.tapaSeccion) return;
      if (o.userData.zonaLuz) {   // luz ambiental: solo en la capa Iluminación, con su propio color y sin cortar
        o.visible = capa === 'iluminacion'; o.userData.resaltado = o.visible; o.userData.tags ??= etiquetasDe(o); return;
      }
      if (!o.userData.matBase) prepararMalla(o);
      const m = materialCapa(o);
      o.material = m || o.userData.matBase;
      o.userData.resaltado = !!m;
    });
    ctx.pedirRender();
  }
  const mallasDe = (filtro) => {
    const r = [];
    for (const raiz of ctx.raices()) raiz.traverse(o => { if (o.isMesh && o.userData.tags && filtro(o.userData.tags)) r.push(o); });
    return r;
  };

  // ---------------------------------------------------------------- barra de capas
  function ponerCapa(c) {
    if (!CAPAS[c]) return;
    capa = c; cuerpo.dataset.capa = c;
    $$('#capas [data-capa]').forEach(b => { const si = b.dataset.capa === c; b.classList.toggle('activo', si); b.setAttribute('aria-pressed', si); });
    $$('.panel-g [data-capa]').forEach(s => { s.hidden = s.dataset.capa !== c; });
    if (seleccion && !((c === 'modulos' && seleccion.tipo === 'modulo') || (c === 'mantenimiento' && seleccion.tipo === 'pieza'))) quitarSeleccion();
    pintarInspector('iluminacion'); pintarInspector('clima'); pintarInspectorModulo(); pintarDetallePieza();
    pintar();
    actualizar(viaje.estado(), true);
  }
  $$('#capas [data-capa]').forEach(b => b.addEventListener('click', () => ponerCapa(b.dataset.capa)));
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = Number(e.key); const ids = Object.keys(CAPAS);
    if (k >= 1 && k <= ids.length) ponerCapa(ids[k - 1]);
    if (e.key === 'Escape') { quitarSeleccion(); pintar(); }
  });

  function quitarSeleccion() {
    seleccion = null;
    $$('.etiqueta.activo').forEach(el => el.classList.remove('activo'));
    $$('#tabla-piezas tr.activo, #g-lista-modulos .activo').forEach(el => el.classList.remove('activo'));
    pintarInspectorModulo(); pintarDetallePieza(); pintarInspector('iluminacion'); pintarInspector('clima');
  }

  // ---------------------------------------------------------------- clic en la escena
  function clic(h, e) {
    if (!h) return;
    const o = h.object, t = o.userData.tags || etiquetasDe(o);
    if (capa === 'general' && t.modulo) { ponerCapa('modulos'); seleccionarModulo(t.modulo, { acercar: true }); return; }
    if (!o.userData.resaltado) return;
    if (capa === 'iluminacion' && o.userData.zonaLuz) { alternarZona(o.userData.zonaLuz - 1, e?.shiftKey); if (e) ctx.marcarDestino(e.clientX, e.clientY); return; }
    if (capa === 'modulos' && t.modulo) seleccionarModulo(t.modulo, { acercar: true });
    else if (capa === 'mantenimiento' && t.pieza) seleccionarPieza(t.pieza);
    else if ((capa === 'iluminacion' || capa === 'clima') && t.sistema === capa) {
      seleccion = { tipo: 'objeto', malla: o, instancia: h.instanceId, capa };
      pintarInspector(capa); pintar();
    } else return;
    if (e) ctx.marcarDestino(e.clientX, e.clientY);
  }

  // ---------------------------------------------------------------- capa General
  const anillo = $('#g-ocu-arco'), LARGO_ANILLO = 2 * Math.PI * 26;
  function barra(el, frac, color) { if (!el) return; el.style.width = (lim(frac, 0, 1) * 100).toFixed(1) + '%'; if (color) el.style.background = color; }
  const estado = (v, aviso, mal) => v >= mal ? 'mal' : v >= aviso ? 'aviso' : 'ok';
  function pintarGeneral() {
    const s = sensores, occ = Math.round(s.ocupacion);
    $('#g-ocu').textContent = `${occ}/${s.aforo}`;
    const fo = occ / s.aforo;
    if (anillo) { anillo.style.strokeDasharray = `${(LARGO_ANILLO * lim(fo, 0, 1)).toFixed(1)} ${LARGO_ANILLO.toFixed(1)}`; anillo.dataset.estado = estado(fo, 0.7, 0.9); }
    $('#g-ocu-estado').textContent = fo >= 0.9 ? 'Aforo casi completo' : fo >= 0.7 ? 'Ocupación alta' : 'Ocupación cómoda';
    $('#g-co2').textContent = Math.round(s.co2);
    const ec = estado(s.co2, 650, 800);
    $('#g-co2-estado').textContent = ec === 'mal' ? 'Ventilar' : ec === 'aviso' ? 'Vigilar' : 'Aire limpio';
    $('#g-co2-estado').dataset.estado = ec;
    barra($('#g-co2-barra'), (s.co2 - 400) / 800);
    $('#g-temp').textContent = `${coma(s.temp)} °C · ${Math.round(s.hum)} %`;
    barra($('#g-temp-barra'), (s.temp - 16) / 12);
    barra($('#g-hum-barra'), s.hum / 100);
    $('#g-kw').textContent = `${coma(s.consumo())} kW`;
    barra($('#g-kw-barra'), s.consumo() / 8);
    $('#g-kw-desglose').textContent = `Luz ${coma(s.luz())} · Clima ${coma(2.4 + (s.ventReforzada ? 1.1 : 0))} kW`;
  }

  // Mapa de la ruta (panel derecho de General)
  const mapa = $('#mapa');
  const lats = viaje.paradas.map(p => p.lat), lons = viaje.paradas.map(p => p.lon);
  const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const escMapa = 100 / Math.max(la1 - la0, (lo1 - lo0) * 0.74);
  const proy = (la, lo) => [10 + (lo - lo0) * 0.74 * escMapa + (100 - (lo1 - lo0) * 0.74 * escMapa) / 2, 10 + (la1 - la) * escMapa];
  if (mapa) mapa.innerHTML = `<polyline points="${viaje.paradas.map(p => proy(p.lat, p.lon).join(',')).join(' ')}" fill="none" stroke="#b9a89c" stroke-width="2"/>` +
    viaje.paradas.map(p => { const [x, y] = proy(p.lat, p.lon); return `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="#7a6a63" stroke-width="1.5"><title>${p.nombre}</title></circle>`; }).join('') +
    `<circle id="mapa-tren" r="5" fill="#663F34" stroke="#fff" stroke-width="2"/>`;
  function pintarViaje(est) {
    $('#g-gps').textContent = `${est.lat.toFixed(3)}° N · ${Math.abs(est.lon).toFixed(3)}° W`;
    $('#g-tramo').textContent = est.enEstacion && est.actual ? `Detenido en ${est.actual.nombre}` : `${viaje.paradas[est.k].nombre} → ${est.prox.nombre}`;
    $('#g-llegada').textContent = est.prox ? `${est.prox.nombre} a las ${hora(est.prox.minuto)}` : 'Fin del trayecto';
    const [x, y] = proy(est.lat, est.lon); const mt = $('#mapa-tren'); mt?.setAttribute('cx', x); mt?.setAttribute('cy', y);
  }

  // ---------------------------------------------------------------- gráficas (una serie, un eje)
  // Línea de 2 px con área suave, umbral discontinuo opcional y cursor con el valor al pasar el ratón.
  function grafica(canvas, datos, { min, max, color, umbral, unidad = '', dec = 0 }) {
    if (!canvas) return;
    const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    canvas._datos = { datos, min, max, unidad, dec };
    const vacio = canvas.parentElement.querySelector('.grafica-vacia');
    if (vacio) vacio.hidden = datos.length >= 2;
    const Y = v => 4 + (1 - lim((v - min) / (max - min), 0, 1)) * (h - 10);
    // guía de base y umbral (rejilla recesiva)
    g.strokeStyle = 'rgba(34,34,35,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - 6 + 0.5); g.lineTo(w, h - 6 + 0.5); g.stroke();
    if (umbral !== undefined) {
      g.strokeStyle = 'rgba(210,76,25,.55)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(umbral)); g.lineTo(w, Y(umbral)); g.stroke(); g.setLineDash([]);
    }
    if (datos.length < 2) return;
    const X = i => (i / (datos.length - 1)) * (w - 2) + 1;
    g.beginPath(); datos.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
    g.lineTo(X(datos.length - 1), h - 6); g.lineTo(X(0), h - 6); g.closePath();
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, color + '33'); grad.addColorStop(1, color + '00');
    g.fillStyle = grad; g.fill();
    g.beginPath(); datos.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
    g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
    const u = datos.length - 1; // último valor: punto con anillo del color de la superficie
    g.beginPath(); g.arc(X(u), Y(datos[u]), 4, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  }
  // Cursor y valor al pasar el ratón por cualquier gráfica
  const tip = document.createElement('div'); tip.className = 'grafica-tip'; tip.hidden = true; document.body.appendChild(tip);
  $$('canvas.grafica').forEach(cv => {
    cv.addEventListener('pointermove', e => {
      const d = cv._datos; if (!d || d.datos.length < 2) return;
      const r = cv.getBoundingClientRect();
      const i = Math.round(lim((e.clientX - r.left) / r.width, 0, 1) * (d.datos.length - 1));
      const atras = d.datos.length - 1 - i;
      tip.textContent = `${coma(d.datos[i], d.dec)} ${d.unidad} · ${atras ? `hace ${atras} min` : 'ahora'}`;
      tip.hidden = false; tip.style.left = e.clientX + 'px'; tip.style.top = (r.top - 6) + 'px';
    });
    cv.addEventListener('pointerleave', () => { tip.hidden = true; });
  });

  // ---------------------------------------------------------------- capa Iluminación
  const nRailes = () => mallasDe(t => t.sistema === 'iluminacion').reduce((a, m) => a + (m.isInstancedMesh ? m.count : 1), 0);
  $$('#g-escenas [data-escena]').forEach(b => b.addEventListener('click', () => ctx.ponerPerfilVagon(b.dataset.escena)));
  const regulador = $('#g-intensidad');
  regulador?.addEventListener('input', () => { $('#g-intensidad-valor').textContent = regulador.value + ' %'; ctx.ponerIntensidad(regulador.value / 100, { emitir: false }); });
  regulador?.addEventListener('change', () => ctx.ponerIntensidad(regulador.value / 100));
  function perfilCambiado(p) {
    $$('#g-escenas [data-escena]').forEach(b => { const si = b.dataset.escena === p; b.classList.toggle('activo', si); b.setAttribute('aria-pressed', si); });
  }
  function pintarIluminacion(graficas) {
    const v = Math.round(ctx.intensidad() * 100);
    if (regulador && document.activeElement !== regulador) { regulador.value = v; $('#g-intensidad-valor').textContent = v + ' %'; }
    $('#g-luz-kw').textContent = `${coma(sensores.luz(), 2)} kW`;
    $('#g-luz-info').textContent = `${nRailes()} elementos en el techo · 48 V DC`;
    if (graficas) grafica($('#g-graf-luz'), sensores.hist.luz, { min: 0, max: 2.2, color: '#D99B26', unidad: 'kW', dec: 2 });
  }

  // ---------------------------------------------------------------- luz ambiental por zonas (24, sobre el tamiz)
  // Teclado de 2 × 12: clic = elegir esa zona, Mayús/Ctrl + clic = añadir; el regulador cambia las elegidas.
  const amb = ctx.ambiente;
  let elegidas = new Set();
  const teclado = $('#g-zonas');
  if (teclado) {
    teclado.innerHTML = [0, 1].map(f => `<div class="hilera-zonas">${Array.from({ length: POR_HILERA }, (_, c) => {
      const k = f * POR_HILERA + c;
      return `<button data-zona="${k}" title="Zona ${k + 1}" aria-label="Zona ${k + 1}"><span>${k + 1}</span></button>`;
    }).join('')}</div>`).join('');
    $$('[data-zona]', teclado).forEach(b => b.addEventListener('click', e => alternarZona(+b.dataset.zona, e.shiftKey || e.ctrlKey || e.metaKey)));
  }
  const contEfectos = $('#g-efectos');
  if (contEfectos) {
    contEfectos.innerHTML = Object.entries(EFECTOS).map(([id, n]) => `<button data-efecto="${id}">${n}</button>`).join('');
    $$('[data-efecto]', contEfectos).forEach(b => b.addEventListener('click', () => ctx.cambiarAmbiente({ efecto: b.dataset.efecto })));
  }
  const contColores = $('#g-colores-amb');
  if (contColores) {
    contColores.innerHTML = Object.entries(COLORES_AMBIENTE).map(([id, c]) =>
      `<button data-color-amb="${id}" title="${c.nombre}" aria-label="${c.nombre}" style="--c:#${c.hex.toString(16).padStart(6, '0')}"></button>`).join('');
    $$('[data-color-amb]', contColores).forEach(b => b.addEventListener('click', () => ctx.cambiarAmbiente({ color: b.dataset.colorAmb })));
  }
  const regZona = $('#g-zona-nivel'), regVel = $('#g-amb-vel');
  regZona?.addEventListener('input', () => {
    const v = regZona.value / 100, objetivo = elegidas.size ? [...elegidas] : [...Array(N_ZONAS).keys()];
    const niveles = [...amb.estado.niveles]; objetivo.forEach(k => { niveles[k] = v; });
    ctx.cambiarAmbiente({ niveles });
  });
  regVel?.addEventListener('input', () => ctx.cambiarAmbiente({ velocidad: regVel.value / 100 }));
  $('#g-zonas-todas')?.addEventListener('click', () => { elegidas = new Set(); pintarTeclado(); });
  $('#g-zonas-on')?.addEventListener('click', () => ctx.cambiarAmbiente({ niveles: Array(N_ZONAS).fill(1) }));
  $('#g-zonas-off')?.addEventListener('click', () => ctx.cambiarAmbiente({ niveles: Array(N_ZONAS).fill(0), efecto: 'fijo' }));
  function alternarZona(k, sumar) {
    if (sumar) { elegidas.has(k) ? elegidas.delete(k) : elegidas.add(k); }
    else elegidas = elegidas.size === 1 && elegidas.has(k) ? new Set() : new Set([k]);
    pintarTeclado();
  }
  function pintarTeclado() {
    if (!teclado || capa !== 'iluminacion') return;
    const e = amb.estado, col = '#' + amb.color.getHexString();
    $$('[data-zona]', teclado).forEach(b => {
      const k = +b.dataset.zona;
      b.style.setProperty('--n', amb.nivel(k).toFixed(3)); b.style.setProperty('--c', col);
      b.classList.toggle('elegida', elegidas.has(k)); b.setAttribute('aria-pressed', elegidas.has(k));
    });
    $$('[data-efecto]').forEach(b => b.classList.toggle('activo', b.dataset.efecto === e.efecto));
    $$('[data-color-amb]').forEach(b => b.classList.toggle('activo', b.dataset.colorAmb === e.color));
    const ref = elegidas.size ? e.niveles[[...elegidas][0]] : e.niveles.reduce((a, b) => a + b, 0) / N_ZONAS;
    if (regZona && document.activeElement !== regZona) regZona.value = Math.round(ref * 100);
    $('#g-zona-nivel-valor') && ($('#g-zona-nivel-valor').textContent = Math.round(ref * 100) + ' %');
    $('#g-zona-sel') && ($('#g-zona-sel').textContent = elegidas.size ? `${elegidas.size === 1 ? 'Zona ' + ([...elegidas][0] + 1) : elegidas.size + ' zonas'}` : 'Todas las zonas');
    if (regVel && document.activeElement !== regVel) regVel.value = Math.round(e.velocidad * 100);
  }
  amb?.alCambiar(pintarTeclado);
  // Luz de perímetro a baja cota: todos los puntos a la vez
  const botonPer = $('#g-perimetro');
  botonPer?.addEventListener('click', () => ctx.cambiarAmbiente({ perimetro: !amb.estado.perimetro }));
  function pintarPerimetro() {
    if (!botonPer) return;
    const on = amb.estado.perimetro;
    botonPer.setAttribute('aria-checked', on); botonPer.classList.toggle('activo', on);
    botonPer.lastElementChild.textContent = on ? 'Encendida' : 'Apagada';
    $('#g-per-info').textContent = `${amb.nPerimetro} puntos`;
  }
  amb?.alCambiar(pintarPerimetro);

  // Inspector de Iluminación y Clima: el elemento sobre el que se ha hecho clic
  function pintarInspector(c) {
    const caja = $(`#g-insp-${c}`); if (!caja) return;
    const s = seleccion?.tipo === 'objeto' && seleccion.capa === c ? seleccion : null;
    if (!s) { caja.innerHTML = `<p class="vacio">Haz clic en un elemento resaltado del vagón para ver su ficha.</p>`; return; }
    const t = s.malla.userData.tags;
    let titulo = t.descripcion || s.malla.name || 'Elemento';
    const filas = [];
    if (s.instancia !== undefined) filas.push(['Unidad', `nº ${s.instancia + 1}`]);
    if (c === 'iluminacion') {
      filas.push(['Alimentación', '48 V DC'], ['Escena', { dia: 'Día', noche: 'Noche', calma: 'Calma TEA' }[ctx.perfil()]], ['Intensidad', Math.round(ctx.intensidad() * 100) + ' %']);
    } else {
      if (s.malla.userData.sensor) filas.push(['CO₂', `${Math.round(sensores.co2)} ppm`], ['Temperatura', `${coma(sensores.temp)} °C`], ['Humedad', `${Math.round(sensores.hum)} %`]);
      else filas.push(['Caudal', sensores.ventReforzada ? 'Reforzado' : 'Normal']);
    }
    caja.innerHTML = `<h4>${titulo}</h4><dl>${filas.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  }

  // ---------------------------------------------------------------- capa Módulos
  const contDist = $('#g-dist');
  if (contDist) contDist.innerHTML = CFG.distribuciones.map(d => `<button data-dist="${d.id}">${d.nombre}</button>`).join('');
  $$('#g-dist [data-dist]').forEach(b => b.addEventListener('click', () => ctx.cambiarDistribucion(b.dataset.dist)));
  function distribucionCambiada() {
    $$('#g-dist [data-dist]').forEach(b => { const si = b.dataset.dist === ctx.distribucion(); b.classList.toggle('activo', si); b.setAttribute('aria-pressed', si); });
    const lista = $('#g-lista-modulos');
    if (lista) {
      lista.innerHTML = CFG.fichas.map(f => {
        const n = fichaPorId[f.id].n, esta = !!ctx.modulos()[f.id];
        return `<li><button data-id="${f.id}" ${esta ? '' : 'disabled'} class="${seleccion?.id === f.id ? 'activo' : ''}"><span class="num">${n}</span><span class="t">${f.titulo}</span></button></li>`;
      }).join('');
      $$('#g-lista-modulos [data-id]').forEach(b => b.addEventListener('click', () => seleccionarModulo(b.dataset.id, { acercar: true })));
    }
    const n = Object.keys(ctx.modulos()).length;
    $('#g-mod-cuenta').textContent = `${n} de ${CFG.fichas.length} en el vagón`;
    if (seleccion?.tipo === 'modulo' && !ctx.modulos()[seleccion.id]) quitarSeleccion();
  }
  function seleccionarModulo(id, { acercar = false } = {}) {
    if (!ctx.modulos()[id]) return;
    if (capa !== 'modulos') ponerCapa('modulos');
    seleccion = { tipo: 'modulo', id };
    $$('.etiqueta').forEach(el => el.classList.toggle('activo', el.dataset.id === id));
    $$('#g-lista-modulos [data-id]').forEach(b => b.classList.toggle('activo', b.dataset.id === id));
    pintarInspectorModulo(); pintar();
    if (acercar) {
      const c = ctx.centroModulo(id);
      ctx.animarOrbita(new THREE.Vector3(c.x, 0.8, c.z), new THREE.Vector3(c.x - 2.2, 3.4, c.z - Math.sign(c.z || 1) * 2.8));
    }
  }
  function pintarInspectorModulo() {
    const caja = $('#g-insp-modulo'); if (!caja) return;
    const id = seleccion?.tipo === 'modulo' ? seleccion.id : null;
    if (!id) { caja.innerHTML = `<p class="vacio">Selecciona un módulo en el vagón o en la lista.</p>`; return; }
    const f = fichaPorId[id];
    const p = CFG.paradas.find(x => x.ficha === id), poi = (CFG.puntosInteres || []).find(x => x.ficha === id);
    const vinculo = p ? `Parada de ${p.nombre} · ${hora(p.minuto)}` : poi ? `Al paso: ${poi.nombre}` : 'Sin parada asociada';
    caja.innerHTML = `<div class="insp-cab"><span class="num">${f.n}</span><div><h4>${f.titulo}</h4><small>${id} · ${f.lugar || ''}</small></div></div>
      <p class="insp-texto">${f.texto}</p>
      <dl><dt>Vínculo</dt><dd>${vinculo}</dd><dt>Estado</dt><dd>En exposición</dd></dl>`;
  }
  $('#btn-aviso')?.addEventListener('click', () => {
    const d = ctx.enviarIntervencion();
    if (d && ctx.modulos()[d.ficha]) seleccionarModulo(d.ficha);
  });
  function pintarAvisoProximo() {
    const P = viaje.paradas, k = P.findIndex(p => p.minuto > viaje.t && p.ficha);
    $('#g-aviso-destino').textContent = k >= 0 ? `${P[k].nombre} · ${fichaPorId[P[k].ficha]?.titulo || ''}` : 'Sin más paradas con pieza';
    $('#btn-aviso').disabled = k < 0;
  }

  // ---------------------------------------------------------------- capa Materiales y mantenimiento
  const tabla = $('#tabla-piezas');
  if (tabla) {
    tabla.innerHTML = piezas.map(p => `<tr data-clave="${p.clave}" tabindex="0"><td class="nombre">${p.nombre}</td><td><span class="barra"><i></i></span></td><td class="pct"></td><td class="dias"></td></tr>`).join('');
    $$('tr', tabla).forEach(tr => {
      tr.addEventListener('click', () => seleccionarPieza(tr.dataset.clave, { acercar: true }));
      tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionarPieza(tr.dataset.clave, { acercar: true }); } });
    });
  }
  function seleccionarPieza(clave, { acercar = false } = {}) {
    if (capa !== 'mantenimiento') ponerCapa('mantenimiento');
    seleccion = { tipo: 'pieza', clave };
    $$('#tabla-piezas tr').forEach(tr => tr.classList.toggle('activo', tr.dataset.clave === clave));
    pintarDetallePieza(); pintar();
    if (!acercar) return;
    const mallas = mallasDe(t => t.pieza === clave);
    if (!mallas.length) { ctx.vistaGeneral(); return; }
    const caja = new THREE.Box3(); mallas.forEach(m => caja.expandByObject(m));
    const c = caja.getCenter(new THREE.Vector3()), tam = caja.getSize(new THREE.Vector3());
    if (Math.max(tam.x, tam.z) > 6) ctx.vistaGeneral();   // pieza repartida por todo el vagón: vista completa
    else ctx.animarOrbita(new THREE.Vector3(c.x, Math.min(c.y, 1), c.z), new THREE.Vector3(c.x - 2.4, 3.8, c.z + (c.z > 0 ? -3 : 3)));
  }
  function pintarMantenimiento() {
    piezas.forEach(p => {
      const tr = $(`tr[data-clave="${p.clave}"]`, tabla); if (!tr) return;
      const d = desgaste(p), col = '#' + colorDesgaste(d.r).getHexString();
      barra($('.barra i', tr), d.r, col);
      $('.pct', tr).textContent = Math.round(d.r * 100) + ' %';
      $('.dias', tr).textContent = `${d.dias} d`;
      $('.dias', tr).dataset.estado = d.r >= 0.9 ? 'mal' : d.r >= 0.75 ? 'aviso' : 'ok';
    });
    pintarDetallePieza();
  }
  function pintarDetallePieza() {
    const caja = $('#g-detalle-pieza'); if (!caja) return;
    const p = seleccion?.tipo === 'pieza' ? piezas.find(x => x.clave === seleccion.clave) : null;
    if (!p) { caja.innerHTML = `<p class="vacio">Pulsa una fila o una pieza coloreada del vagón para enfocarla.</p>`; return; }
    const d = desgaste(p), col = '#' + colorDesgaste(d.r).getHexString();
    const fecha = new Date(Date.now() + d.dias * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    const n = mallasDe(t => t.pieza === p.clave).length;
    caja.innerHTML = `<h4>${p.nombre}</h4>
      <div class="detalle-barra"><span class="barra grande"><i style="width:${Math.min(100, d.r * 100).toFixed(1)}%;background:${col}"></i></span><b>${Math.round(d.r * 100)} %</b></div>
      <dl><dt>Uso</dt><dd>${Math.round(d.uso).toLocaleString('es-ES')} h de ${p.vidaHoras.toLocaleString('es-ES')} h</dd>
      <dt>Sustituir en</dt><dd>${d.dias} días (${fecha})</dd>
      <dt>En el modelo</dt><dd>${n ? `${n} elemento${n > 1 ? 's' : ''} resaltado${n > 1 ? 's' : ''}` : 'No está en esta distribución'}</dd></dl>
      <button class="boton" id="btn-programar">Programar sustitución</button>`;
    $('#btn-programar').onclick = () => ctx.registrar(`Sustitución programada: ${p.nombre} (en ${d.dias} días)`);
  }

  // ---------------------------------------------------------------- capa Clima y energía
  $('#btn-vent')?.addEventListener('click', () => { ctx.alternarVentilacion(); pintarClima(false); });
  function pintarClima(graficas) {
    const s = sensores;
    $('#g-clima-co2').textContent = `${Math.round(s.co2)} ppm`;
    $('#g-clima-temp').textContent = `${coma(s.temp)} °C`;
    $('#g-clima-hum').textContent = `${Math.round(s.hum)} %`;
    $('#g-clima-kw').textContent = `${coma(s.consumo())} kW`;
    const b = $('#btn-vent');
    b.setAttribute('aria-checked', s.ventReforzada); b.classList.toggle('activo', s.ventReforzada);
    $('#g-vent').textContent = s.ventReforzada ? (s.ventAuto ? 'Reforzada (automática)' : 'Reforzada') : 'Normal';
    if (graficas) {
      grafica($('#g-graf-co2'), s.hist.co2, { min: 400, max: 1100, color: '#5B84B1', umbral: 800, unidad: 'ppm' });
      grafica($('#g-graf-temp'), s.hist.temp, { min: 19, max: 25, color: '#5B84B1', unidad: '°C', dec: 1 });
      grafica($('#g-graf-kw'), s.hist.kw, { min: 0, max: 8, color: '#5B84B1', unidad: 'kW', dec: 1 });
    }
    if (seleccion?.tipo === 'objeto' && seleccion.capa === 'clima') pintarInspector('clima');
  }

  // ---------------------------------------------------------------- cabecera y actualización periódica
  let ultimoLento = 0, ultimaR = -1;
  function actualizar(est, forzar = false) {
    $('#g-vel').textContent = Math.round(est.v);
    const pu = $('#g-puertas'); pu.textContent = est.enEstacion ? 'Abiertas' : 'Cerradas'; pu.dataset.estado = est.enEstacion ? 'aviso' : 'ok';
    const sync = $('#sync'), con = ctx.pasajeroConectado();
    sync.classList.toggle('conectada', con);
    sync.lastElementChild.textContent = con ? 'Pantalla de sala conectada' : 'Pantalla de sala sin conectar';
    const ahora = performance.now(), lento = forzar || ahora - ultimoLento > 1000; // gráficas y tablas: 1 vez por segundo
    if (lento) ultimoLento = ahora;
    if (capa === 'general') { pintarGeneral(); pintarViaje(est); }
    else if (capa === 'iluminacion') { pintarIluminacion(lento); pintarTeclado(); pintarPerimetro(); }
    else if (capa === 'modulos') { if (lento) pintarAvisoProximo(); }
    else if (capa === 'mantenimiento') { if (lento) pintarMantenimiento(); }
    else if (capa === 'clima') pintarClima(lento);
    // el desgaste avanza con el viaje: se recolorean las piezas solo si ha cambiado algo visible
    if (lento) {
      const r = Math.round(viaje.t);
      if (r !== ultimaR || forzar) { ultimaR = r; actualizarMatPiezas(); if (capa === 'mantenimiento') ctx.pedirRender(); }
    }
  }

  function modeloCambiado() { pintar(); }

  actualizarMatPiezas();
  addEventListener('resize', () => actualizar(viaje.estado(), true));
  ponerCapa('general');
  perfilCambiado(ctx.perfil());
  distribucionCambiada();

  return {
    get capa() { return capa; },
    get seleccionModulo() { return seleccion?.tipo === 'modulo' ? seleccion.id : null; },
    ponerCapa, clic, seleccionarModulo, seleccionarPieza, actualizar, modeloCambiado, distribucionCambiada, perfilCambiado
  };
}
