// ÁGORA · Galería de tarjetas 3D de la web del PASAJERO (vista inicial).
// main.js las usa solo cuando <body data-app="pasajero">; la web de gestión no las carga.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const $ = (s, r = document) => r.querySelector(s);
const lim = (x, a, b) => Math.min(b, Math.max(a, x));
const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('calma');

// ================================================================== galería de tarjetas
// fichas: CFG.fichas (con n), piezaDe(id) -> Object3D con la pieza a mostrar (se clona aquí),
// subtitulo(ficha) -> texto de la parada asociada. alEscuchar(ficha), alCambiar(ficha).
export function crearGaleria({ fichas, piezaDe, subtitulo, alEscuchar, alCambiar }) {
  const raiz = $('#galeria'), pista = $('#galeria-pista'), puntos = $('#galeria-puntos');
  const tarjetas = [];
  let actual = 0, offset = 0;              // offset: posición continua (actual + arrastre)
  let expandida = false;
  let entradaTimer = 0, salidaTimer = 0;

  // ---- tarjetas
  fichas.forEach((f, k) => {
    const t = document.createElement('article');
    t.className = 'tarjeta vidrio';
    t.dataset.id = f.id;
    t.setAttribute('aria-roledescription', 'tarjeta');
    t.setAttribute('aria-label', `${f.titulo}, pieza ${k + 1} de ${fichas.length}`);
    t.innerHTML = `
      <div class="tarjeta-visor">
        <img class="tarjeta-foto" alt="">
        <div class="visor-botones">
          <button class="boton-flotante vidrio" data-accion="expandir" aria-label="Ampliar la pieza">${ICONO.expandir}<span>Ampliar</span></button>
          <button class="boton-flotante vidrio" data-accion="escuchar" aria-label="Escuchar la audioguía">${ICONO.audio}<span>Escuchar</span></button>
        </div>
        <p class="visor-ayuda">Gira con el dedo · pellizca para acercar</p>
      </div>
      <div class="tarjeta-texto">
        <div class="tarjeta-num"></div>
        <h2>${f.titulo}</h2>
        <div class="tarjeta-sub"></div>
        <p>${f.texto}</p>
        ${f.creditos ? `<small class="tarjeta-creditos">${f.creditos}</small>` : ''}
      </div>`;
    $('.tarjeta-sub', t).textContent = subtitulo(f);
    t.addEventListener('click', e => {
      const b = e.target.closest('[data-accion]');
      if (b && k === actual) {
        e.stopPropagation();
        if (b.dataset.accion === 'expandir') expandir(!expandida);
        else alEscuchar(f);
        return;
      }
      if (k !== actual && !arrastre?.movido) ir(k);
    });
    pista.appendChild(t);
    tarjetas.push(t);
    const p = document.createElement('button');
    p.className = 'punto'; p.setAttribute('aria-label', `Ir a ${f.titulo}`);
    p.onclick = () => ir(k);
    puntos.appendChild(p);
  });
  on('#galeria-ant', () => ir(actual - 1));
  on('#galeria-sig', () => ir(actual + 1));
  addEventListener('keydown', e => {
    if (raiz.classList.contains('oculto')) return;
    if (e.key === 'ArrowLeft') ir(actual - 1);
    else if (e.key === 'ArrowRight') ir(actual + 1);
    else if (e.key === 'Escape' && expandida) expandir(false);
  });
  function on(sel, fn) { const el = $(sel); if (el) el.onclick = fn; }

  // ---- colocación tipo coverflow (las laterales giradas y más atrás; sin desenfoque, que cuesta mucho en tabletas)
  function colocar() {
    const ancho = tarjetas[0]?.offsetWidth || 400;
    tarjetas.forEach((t, k) => {
      const d = k - offset, a = Math.abs(d);
      const x = Math.sign(d) * (a < 1 ? a * ancho * 0.78 : ancho * 0.78 + (a - 1) * ancho * 0.36);
      const z = -Math.min(a, 3) * 150, giro = -lim(d, -1, 1) * 32 - (a > 1 ? Math.sign(d) * 6 : 0);
      t.style.transform = `translateX(${x.toFixed(1)}px) translateZ(${z}px) rotateY(${giro.toFixed(2)}deg)`;
      t.style.opacity = a > 3.2 ? 0 : String(lim(1.15 - a * 0.22, 0, 1));
      t.style.zIndex = String(100 - Math.round(a * 10));
      t.classList.toggle('lateral', a > 0.5);
      t.setAttribute('aria-hidden', a > 0.5 ? 'true' : 'false');
      t.inert = a > 0.5;
    });
    [...puntos.children].forEach((p, k) => p.classList.toggle('activo', k === actual));
  }

  function ir(k, { instantaneo = false } = {}) {
    k = lim(k, 0, tarjetas.length - 1);
    const cambia = k !== actual;
    actual = k;
    if (expandida && cambia) expandir(false);
    animarHasta(k, instantaneo);
    colocarVisor();
    if (cambia) alCambiar?.(fichas[k]);
  }

  let animRaf = 0;
  function animarHasta(k, instantaneo) {
    cancelAnimationFrame(animRaf);
    if (instantaneo || reducido()) { offset = k; colocar(); return; }
    const desde = offset, t0 = performance.now(), dur = 420;
    const paso = (ahora) => {
      const q = lim((ahora - t0) / dur, 0, 1), e = 1 - Math.pow(1 - q, 3);
      offset = desde + (k - desde) * e; colocar();
      if (q < 1) animRaf = requestAnimationFrame(paso);
    };
    animRaf = requestAnimationFrame(paso);
  }

  // ---- deslizar con el dedo (fuera del visor 3D, que usa el dedo para girar la pieza)
  let arrastre = null;
  pista.addEventListener('pointerdown', e => {
    if (expandida || e.target.closest('.tarjeta-visor canvas') || e.target.closest('button')) return;
    arrastre = { x: e.clientX, y: e.clientY, o: offset, t: performance.now(), movido: false, id: e.pointerId };
    cancelAnimationFrame(animRaf);
  });
  addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const dx = e.clientX - arrastre.x;
    if (Math.abs(dx) > 8) arrastre.movido = true;
    if (!arrastre.movido) return;
    const ancho = (tarjetas[0]?.offsetWidth || 400) * 0.78;
    offset = lim(arrastre.o - dx / ancho, -0.4, tarjetas.length - 0.6);
    colocar();
  });
  const soltar = e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const a = arrastre;
    if (a.movido) {
      const dt = Math.max(1, performance.now() - a.t), v = (e.clientX - a.x) / dt; // px/ms
      let k = Math.round(offset - v * 0.35);
      ir(k);
      setTimeout(() => { arrastre = null; }, 0); // el click que sigue al arrastre no debe abrir otra tarjeta
    } else arrastre = null;
  };
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);

  // ---- visor 3D: un único renderizador que se mueve a la tarjeta central.
  // Las laterales muestran una foto fija de su pieza hecha con el mismo renderizador (ahorra memoria de vídeo).
  // Sin preserveDrawingBuffer: las fotos se sacan justo después de dibujar, en la misma tarea.
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const lienzo = renderer.domElement;
  lienzo.className = 'visor-lienzo';
  lienzo.setAttribute('aria-label', 'Pieza en 3D: gira con el dedo y pellizca para acercar');
  const escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight(0xfff6ea, 0x6b5546, 1.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.8); luz.position.set(1.5, 3, 2); escena.add(luz);
  const contra = new THREE.DirectionalLight(0xbcd2ff, 0.6); contra.position.set(-2, 1, -2); escena.add(contra);
  const camara = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  const controles = new OrbitControls(camara, lienzo);
  controles.enableDamping = true; controles.enablePan = false;
  controles.autoRotateSpeed = 1.6;
  controles.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  let usando = false, autoTimer = 0;
  controles.addEventListener('start', () => { usando = true; controles.autoRotate = false; clearTimeout(autoTimer); despertarVisor(); });
  controles.addEventListener('end', () => {
    usando = false; despertarVisor();
    // tras 4 s sin tocarla, la pieza vuelve a girar sola
    clearTimeout(autoTimer); autoTimer = setTimeout(() => { if (!usando && !reducido()) { controles.autoRotate = true; despertarVisor(); } }, 4000);
  });
  controles.addEventListener('change', () => despertarVisor());
  lienzo.addEventListener('pointerdown', e => e.stopPropagation());

  // peana: disco crema bajo la pieza
  const peana = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 64),
    new THREE.MeshStandardMaterial({ color: 0xf2ebe7, roughness: 0.85 }));
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48),
    new THREE.MeshBasicMaterial({ color: 0x3a2720, transparent: true, opacity: 0.18, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2;
  const soporte = new THREE.Group(); soporte.add(sombra, peana); escena.add(soporte);
  let pieza = null, radio = 1, encuadreDist = 3, radioPeana = 0.6;
  let pendulo = null;
  const ejeZ = new THREE.Vector3(0, 0, 1), qPendulo = new THREE.Quaternion();

  function montarPieza(f) {
    if (pieza) escena.remove(pieza);
    pieza = new THREE.Group();
    const obj = piezaDe(f.id);
    if (obj) pieza.add(obj);
    // centrar y escalar a 1 m de radio
    const caja = new THREE.Box3().setFromObject(pieza);
    if (caja.isEmpty()) caja.set(new THREE.Vector3(-0.1, 0, -0.1), new THREE.Vector3(0.1, 0.2, 0.1));
    const tam = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
    const esc = 1.3 / Math.max(tam.x, tam.y, tam.z, 1e-3);
    obj && obj.position.sub(new THREE.Vector3(c.x, caja.min.y, c.z));
    pieza.scale.setScalar(esc);
    escena.add(pieza);
    const r = Math.max(tam.x, tam.z) * esc / 2;
    peana.scale.set(Math.max(0.55, r * 1.15), 1, Math.max(0.55, r * 1.15)); peana.position.y = -0.02;
    sombra.scale.setScalar(Math.max(0.55, r * 1.15)); sombra.position.y = -0.041;
    radio = Math.max(tam.x * esc, tam.y * esc, tam.z * esc) * 0.75;
    controles.target.set(0, tam.y * esc * 0.45, 0);
    radioPeana = Math.max(0.55, r * 1.15);
    calcularEncuadre(false);
    camara.position.set(encuadreDist * 0.72, tam.y * esc * 0.45 + encuadreDist * 0.38, encuadreDist * 0.62);
    controles.update();
    pendulo = prepararPendulo(pieza);
    forzar = true; despertarVisor();
  }

  // Botafumeiro (MOD_10): si la pieza tiene un nodo «MOD_10_Botafumeiro», oscila como un péndulo. Se mueve la parte
  // llamada «...incensario» o «...pendulo» si la hay (así el arco queda quieto); si no, toda la pieza.
  // El pivote es lo alto de esa parte. Sin oscilación en modo calma o con «reducir movimiento».
  function prepararPendulo(raizPieza) {
    let bota = null, parte = null;
    raizPieza.traverse(o => { if (!bota && /^MOD_?10_?Botafumeiro/i.test(o.name || '')) bota = o; });
    if (!bota) return null;
    bota.traverse(o => { if (!parte && o !== bota && /incensario|pendulo/i.test(o.name || '')) parte = o; });
    parte = parte || bota;
    const padre = parte.parent; if (!padre) return null;
    raizPieza.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(parte);
    const arriba = padre.worldToLocal(new THREE.Vector3((caja.min.x + caja.max.x) / 2, caja.max.y, (caja.min.z + caja.max.z) / 2));
    const pivote = new THREE.Group(); pivote.name = 'pivote_botafumeiro';
    pivote.position.copy(arriba); pivote.quaternion.copy(parte.quaternion);
    padre.add(pivote); pivote.updateMatrixWorld(true); pivote.attach(parte);
    return { pivote, base: pivote.quaternion.clone(), t0: performance.now() };
  }
  function moverPendulo() {
    if (!pendulo) return false;
    const a = reducido() ? 0 : 0.32 * Math.sin((performance.now() - pendulo.t0) / 1000 * 2 * Math.PI / 2.4);
    pendulo.pivote.quaternion.copy(pendulo.base).multiply(qPendulo.setFromAxisAngle(ejeZ, a));
    return !reducido();
  }

  // Encuadre: la pieza y su peana caben enteras en el visor, sea ancho o estrecho. El zoom nunca recorta por los lados.
  function calcularEncuadre(recolocar) {
    const t = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
    const vertical = radio / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2)) * 1.05;
    const horizontal = radioPeana * 1.15 / (t * Math.max(camara.aspect, 0.2)) + radioPeana * 0.5;
    encuadreDist = Math.max(vertical, horizontal);
    controles.minDistance = encuadreDist * 0.92; controles.maxDistance = encuadreDist * 1.8;
    if (recolocar) {
      const dir = camara.position.clone().sub(controles.target).normalize();
      camara.position.copy(controles.target).addScaledVector(dir, encuadreDist);
    }
    controles.update();
  }
  function tamVisor(el) {
    const r = el.getBoundingClientRect();
    return [Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height))];
  }
  function ajustar(w, h) {
    renderer.setSize(w, h, false);
    lienzo.style.width = '100%'; lienzo.style.height = '100%';
    camara.aspect = w / h; camara.updateProjectionMatrix();
    if (pieza) calcularEncuadre(false);
    forzar = true; despertarVisor();
  }

  // Fotos fijas de cada pieza para las tarjetas laterales
  function hacerFotos() {
    const visor0 = $('.tarjeta-visor', tarjetas[actual] || tarjetas[0]);
    const [w, h] = visor0 ? tamVisor(visor0) : [400, 300];
    ajustar(w, h);
    fichas.forEach((f, k) => {
      montarPieza(f);
      renderer.render(escena, camara);
      $('.tarjeta-foto', tarjetas[k]).src = lienzo.toDataURL('image/png');
    });
    montarPieza(fichas[actual]);
  }

  let visorDe = -1;
  function colocarVisor() {
    const t = tarjetas[actual]; if (!t) return;
    const visor = $('.tarjeta-visor', t);
    if (visorDe !== actual) {
      visor.prepend(lienzo); visorDe = actual;
      const [w0, h0] = tamVisor(visor); ajustar(w0, h0);
      montarPieza(fichas[actual]);
    }
    const [w, h] = tamVisor(visor); ajustar(w, h);
    controles.autoRotate = !reducido();
    forzar = true; despertarVisor();
  }
  new ResizeObserver(() => { if (visorDe >= 0) { const [w, h] = tamVisor(lienzo.parentElement); ajustar(w, h); colocar(); } })
    .observe(raiz);

  // Bucle del visor bajo demanda: solo la tarjeta central se dibuja en tiempo real, y solo mientras
  // gira (sola o con el dedo) o le queda inercia. Con la galería oculta o la pestaña en segundo plano, se detiene.
  let visible = true, raf = 0, forzar = true;
  function despertarVisor() { if (!raf && visible && visorDe >= 0 && !document.hidden) raf = requestAnimationFrame(bucle); }
  function bucle() {
    raf = 0;
    if (!visible || visorDe < 0 || document.hidden) return;
    const cambio = controles.update();
    const oscila = moverPendulo();
    if (cambio || forzar || oscila) { renderer.render(escena, camara); forzar = false; }
    if (cambio || usando || controles.autoRotate || oscila) despertarVisor();
  }
  document.addEventListener('visibilitychange', despertarVisor);

  function expandir(si) {
    expandida = si;
    raiz.classList.toggle('expandida', si);
    const b = $('[data-accion="expandir"]', tarjetas[actual]);
    if (b) { b.innerHTML = si ? `${ICONO.cerrar}<span>Cerrar</span>` : `${ICONO.expandir}<span>Ampliar</span>`; b.setAttribute('aria-label', si ? 'Cerrar la vista ampliada' : 'Ampliar la pieza'); }
    tarjetas.forEach((t, k) => { if (k !== actual) { const x = $('[data-accion="expandir"]', t); if (x) x.innerHTML = `${ICONO.expandir}<span>Ampliar</span>`; } });
    requestAnimationFrame(() => { colocarVisor(); colocar(); calcularEncuadre(true); });
  }

  colocar();
  return {
    ir: (idOIndice, op) => ir(typeof idOIndice === 'number' ? idOIndice : fichas.findIndex(f => f.id === idOIndice), op),
    get actual() { return actual; },
    get expandida() { return expandida; },
    cerrarAmpliada: () => expandida && expandir(false),
    // Entrada animada (tras el zoom de la vista aérea): las tarjetas aparecen poco a poco, primero la central
    entrar() {
      if (reducido()) return;
      raiz.classList.remove('entrada'); void raiz.offsetWidth;
      tarjetas.forEach((t, k) => t.style.setProperty('--orden', Math.abs(k - actual)));
      raiz.classList.add('entrada');
      clearTimeout(entradaTimer); entradaTimer = setTimeout(() => raiz.classList.remove('entrada'), 1800);
    },
    // Al salir de la galería las tarjetas se desvanecen (0,35 s) en vez de desaparecer de golpe
    mostrar(si, directo = false) {
      const estaba = visible; visible = si; clearTimeout(salidaTimer);
      raiz.classList.remove('saliendo');
      if (si) { raiz.classList.remove('oculto'); requestAnimationFrame(() => { colocarVisor(); colocar(); despertarVisor(); }); return; }
      if (expandida) expandir(false);
      if (directo || !estaba || reducido() || raiz.classList.contains('oculto')) { raiz.classList.add('oculto'); return; }
      raiz.classList.add('saliendo');
      salidaTimer = setTimeout(() => { raiz.classList.remove('saliendo'); raiz.classList.add('oculto'); }, 350);
    },
    // distintivo en la tarjeta de la pieza de la próxima parada («Próxima parada», «Al paso»)
    marcarAhora(id, texto = 'Próxima parada') { tarjetas.forEach(t => { const si = t.dataset.id === id; t.classList.toggle('ahora', si); if (si) t.dataset.ahora = texto; }); },
    rehacerPiezas() { visorDe = -1; hacerFotos(); colocarVisor(); },
    hacerFotos
  };
}

// ================================================================== píldora de próxima parada
// Aviso periférico tipo «isla» arriba en el centro: «Próxima parada · Ciudad · Pieza», con Ver pieza, Escuchar y ×.
// No bloquea la pantalla ni mueve la cámara. Si llega otro aviso, se actualiza el contenido (no se apilan).
export function crearPildora({ alVer, alEscuchar, alCerrar }) {
  const el = $('#pildora');
  if (!el) return { mostrar() {}, ocultar() {} };
  const etiqueta = $('.pildora-etiqueta', el), titulo = $('.pildora-titulo', el), punto = $('.pildora-punto', el);
  $('#pildora-escuchar', el).innerHTML = ICONO.audio;
  $('#pildora-cerrar', el).innerHTML = ICONO.cerrar;
  $('#pildora-ver', el).onclick = () => alVer();
  $('#pildora-escuchar', el).onclick = () => alEscuchar();
  $('#pildora-cerrar', el).onclick = () => alCerrar();
  let ultimo = '';
  return {
    mostrar({ etiqueta: e, lugar, pieza, pulso }) {
      const texto = `${lugar} · ${pieza}`;
      if (!el.classList.contains('oculta') && texto !== ultimo && !reducido()) {
        el.classList.remove('cambio'); void el.offsetWidth; el.classList.add('cambio'); // destello suave al cambiar de contenido
      }
      etiqueta.textContent = e; titulo.textContent = texto; ultimo = texto;
      el.setAttribute('aria-label', `${e}: ${texto}`);
      punto.classList.toggle('pulso', !!pulso);
      el.classList.remove('oculta'); el.inert = false;
    },
    ocultar() { el.classList.add('oculta'); el.inert = true; ultimo = ''; }
  };
}

// Iconos en línea (trazo de 2 px, heredan el color del texto)
const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONO = {
  galeria: svg('<rect x="7" y="4" width="10" height="16" rx="3"/><path d="M4 7v10M20 7v10"/>'),
  paseo: svg('<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2.2-6.2L15 17v4M9.5 11.5l2.5-3.5 3 1.8 1.8 3M12 8l-1.5 6.5"/>'),
  aerea: svg('<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 12l9 4 9-4M3 16l9 4 9-4"/>'),
  audio: svg('<path d="M4 10v4h4l5 4V6L8 10H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  expandir: svg('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
  cerrar: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  izq: svg('<path d="M15 5l-7 7 7 7"/>'),
  der: svg('<path d="M9 5l7 7-7 7"/>'),
  calma: '<span class="bombilla" aria-hidden="true"></span>'
};
