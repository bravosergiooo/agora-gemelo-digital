// Paisaje exterior genérico con parallax de bajo consumo (solo web del PASAJERO).
// Tres planos largos por lado (lejano, medio y cercano) con texturas dibujadas en <canvas> y RepeatWrapping.
// El movimiento es solo texture.offset.x: no hay geometría que se mueva ni luces. Los planos no se iluminan
// (MeshBasicMaterial) y se tiñen con el color de la escena (día/noche/calma).
// Ejes del vagón: X a lo largo (el tren avanza hacia +X), Z a lo ancho, Y altura (suelo del vagón en 0).
import * as THREE from 'three';

// Velocidad visual: fracción de la velocidad real (a 220 km/h real los postes pasarían demasiado rápido para la pantalla)
const ESCALA_VELOCIDAD = 0.25;

// Capas: distancia al eje (z), alto (y0..y1), largo del plano, metros de paisaje por repetición de la textura, factor de velocidad
// Planos muy largos: aunque se mire en diagonal por la ventana del otro extremo del vagón, nunca se llega a su final.
const CAPAS = [
  { nombre: 'lejano',  z: 60, y0: -15, y1: 19, largo: 2400, tramo: 160, factor: 0.05, dibujar: dibujarLejano,  orden: -3 },
  { nombre: 'medio',   z: 24, y0: -11.5, y1: 8.5, largo: 900,  tramo: 40,  factor: 0.25, dibujar: dibujarMedio,   orden: -2 },
  { nombre: 'cercano', z: 4,  y0: -5,  y1: 6,  largo: 300,  tramo: 12,  factor: 1.0,  dibujar: dibujarCercano, orden: -1 }
];
// Suelo continuo bajo las capas (del color de los campos): tapa el hueco entre planos al mirar hacia abajo o en diagonal
const SUELO = { y: -3.6, ancho: 200, largo: 2400, color: '#a3aa8e' };

export function crearExterior(scene) {
  const grupo = new THREE.Group(); grupo.name = 'exterior_parallax';
  const capas = CAPAS.map(c => {
    const tex = new THREE.CanvasTexture(c.dibujar());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(c.largo / c.tramo, 1);
    tex.generateMipmaps = true; tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    // Un plano a cada lado. Sin girarlos (DoubleSide): así la textura avanza en el mismo sentido en los dos.
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(c.largo, c.y1 - c.y0), mat);
      m.position.set(0, (c.y0 + c.y1) / 2, s * c.z);
      m.renderOrder = c.orden; m.raycast = () => {}; m.frustumCulled = true;
      m.name = `exterior_${c.nombre}_${s > 0 ? 'izq' : 'der'}`;
      grupo.add(m);
    }
    return { ...c, tex, mat };
  });
  // Cielo: degradado vertical detrás de todo (en vez del color liso de fondo, que hacía ver el "vacío" entre capas)
  const matCielo = new THREE.MeshBasicMaterial({ map: texturaCielo(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  for (const s of [1, -1]) {
    const cielo = new THREE.Mesh(new THREE.PlaneGeometry(3000, 140), matCielo);
    cielo.position.set(0, 50, s * 120); cielo.renderOrder = -5; cielo.raycast = () => {}; cielo.name = 'exterior_cielo';
    grupo.add(cielo);
  }
  const matSuelo = new THREE.MeshBasicMaterial({ color: SUELO.color, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const baseSuelo = new THREE.Color(SUELO.color);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(SUELO.largo, SUELO.ancho), matSuelo);
  suelo.rotation.x = -Math.PI / 2; suelo.position.y = SUELO.y; suelo.renderOrder = -4; suelo.raycast = () => {};
  suelo.name = 'exterior_suelo'; grupo.add(suelo);
  scene.add(grupo);

  let velocidad = 0;     // km/h del tren (0 en estación o en pausa)
  let actual = 0;        // velocidad suavizada que se dibuja
  return {
    grupo,
    set velocidad(v) { velocidad = Math.max(0, v || 0); },
    get velocidad() { return velocidad; },
    // true si hay que seguir dibujando (paisaje en movimiento)
    enMovimiento: () => velocidad > 0 || actual > 0.05,
    mostrar(si) { grupo.visible = si; },
    get visible() { return grupo.visible; },
    tintar(hex) { capas.forEach(c => c.mat.color.setHex(hex)); matCielo.color.setHex(hex); matSuelo.color.copy(baseSuelo).multiply(new THREE.Color(hex)); },
    // Avanza el paisaje dt segundos. Devuelve true si se ha movido.
    avanzar(dt) {
      actual += (velocidad - actual) * Math.min(1, dt * 1.5);
      if (velocidad === 0 && actual < 0.05) { actual = 0; return false; }
      const mps = actual / 3.6 * ESCALA_VELOCIDAD;
      capas.forEach(c => { c.tex.offset.x = (c.tex.offset.x + mps * c.factor * dt / c.tramo) % 1; });
      return true;
    }
  };
}

// ---------------------------------------------------------------- texturas (paleta desaturada ÁGORA)
// Todas se repiten en horizontal sin costura: las curvas usan senos con un número entero de periodos
// y lo que cruza el borde se dibuja también desplazado un ancho.
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
// Generador pseudoaleatorio con semilla: el paisaje sale siempre igual
function azar(semilla) { let s = semilla; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function envolver(g, W, x, ancho, fn) { fn(x); if (x - ancho < 0) fn(x + W); if (x + ancho > W) fn(x - W); }
function perfilSenos(g, W, base, armonicos, H) {
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) {
    let y = base;
    armonicos.forEach(([amp, per, fase]) => { y -= amp * Math.sin((x / W) * Math.PI * 2 * per + fase); });
    g.lineTo(x, y);
  }
  g.lineTo(W, H); g.closePath(); g.fill();
}

// Lejano: colinas suaves y la ría (40 m de alto: y -10..30; el agua llega a y = 0)
function dibujarLejano() {
  const W = 1024, H = 256, [c, g] = lienzo(W, H);
  const yAgua = H * (1 - 10 / 40);
  g.fillStyle = '#b9c4cd'; perfilSenos(g, W, yAgua - 70, [[26, 2, 0.4], [12, 5, 1.3], [5, 11, 2.1]], H);
  g.fillStyle = '#a3b2b5'; perfilSenos(g, W, yAgua - 38, [[18, 3, 2.2], [9, 7, 0.2], [4, 13, 1.0]], H);
  g.fillStyle = '#93a39c'; perfilSenos(g, W, yAgua - 14, [[8, 4, 1.1], [5, 9, 2.7]], H);
  // ría: banda de agua con reflejos horizontales
  g.fillStyle = '#c2ced3'; g.fillRect(0, yAgua, W, H - yAgua);
  const r = azar(7);
  g.fillStyle = 'rgba(240,244,246,.55)';
  for (let k = 0; k < 40; k++) { const x = r() * W, y = yAgua + 4 + r() * (H - yAgua - 8); envolver(g, W, x, 40, xx => g.fillRect(xx, y, 10 + r() * 30, 1.2)); }
  return c;
}

// Medio: campos, árboles, casas con tejado a dos aguas, hórreos y una torre (20 m: y -6..14; el campo llega a y = 0)
function dibujarMedio() {
  const W = 1024, H = 512, [c, g] = lienzo(W, H);
  const px = W / 40, yCampo = H * (1 - 6 / 20);   // 25,6 px por metro
  const r = azar(42);
  // masa de arbolado al fondo (ondulada)
  g.fillStyle = '#8f9c86'; perfilSenos(g, W, yCampo - 2.4 * px, [[10, 6, 0.3], [6, 15, 1.7], [3, 31, 0.9]], H);
  // árboles sueltos: copas redondas y eucaliptos altos
  for (let k = 0; k < 26; k++) {
    const x = r() * W, alto = (4 + r() * 6) * px, ancho = (2 + r() * 3) * px;
    const tono = ['#7f8f78', '#87977d', '#76866f', '#93a08a'][k % 4];
    envolver(g, W, x, ancho, xx => {
      g.fillStyle = tono;
      if (k % 3 === 0) { g.beginPath(); g.ellipse(xx, yCampo - alto * 0.75, ancho * 0.35, alto * 0.5, 0, 0, Math.PI * 2); g.fill(); }
      else { g.beginPath(); g.ellipse(xx, yCampo - alto * 0.5, ancho * 0.5, alto * 0.42, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#6f6a62'; g.fillRect(xx - 1.5, yCampo - alto * 0.25, 3, alto * 0.25);
    });
  }
  // casas (muros crema, tejado teja desaturado) y hórreos
  const casa = (x, an, al) => envolver(g, W, x, an, xx => {
    g.fillStyle = '#e6ddcf'; g.fillRect(xx - an / 2, yCampo - al, an, al);
    g.fillStyle = '#a8826f'; g.beginPath(); g.moveTo(xx - an / 2 - 4, yCampo - al); g.lineTo(xx, yCampo - al - an * 0.32); g.lineTo(xx + an / 2 + 4, yCampo - al); g.fill();
    g.fillStyle = '#9b958c'; g.fillRect(xx - an * 0.25, yCampo - al * 0.6, an * 0.12, al * 0.25); g.fillRect(xx + an * 0.12, yCampo - al * 0.6, an * 0.12, al * 0.25);
  });
  const horreo = (x) => envolver(g, W, x, 3 * px, xx => {
    const an = 3.2 * px, y = yCampo;
    g.fillStyle = '#b3aca2'; for (const d of [-0.4, 0, 0.4]) g.fillRect(xx + d * an - 3, y - 1.2 * px, 6, 1.2 * px);
    g.fillRect(xx - an / 2 - 3, y - 1.35 * px, an + 6, 0.18 * px);
    g.fillStyle = '#a99079'; g.fillRect(xx - an / 2, y - 2.6 * px, an, 1.25 * px);
    g.fillStyle = '#a8826f'; g.beginPath(); g.moveTo(xx - an / 2 - 5, y - 2.6 * px); g.lineTo(xx, y - 3.3 * px); g.lineTo(xx + an / 2 + 5, y - 2.6 * px); g.fill();
  });
  [[90, 7, 4.5], [330, 9, 5.5], [610, 6.5, 4], [800, 10, 6.5], [950, 7.5, 4.5]].forEach(([x, an, al]) => casa(x, an * px, al * px));
  [200, 520, 880].forEach(horreo);
  // torre de iglesia
  envolver(g, W, 700, 2 * px, xx => {
    g.fillStyle = '#ddd3c4'; g.fillRect(xx - 1.2 * px, yCampo - 11 * px, 2.4 * px, 11 * px);
    g.beginPath(); g.moveTo(xx - 1.5 * px, yCampo - 11 * px); g.lineTo(xx, yCampo - 13 * px); g.lineTo(xx + 1.5 * px, yCampo - 11 * px); g.fill();
    g.fillStyle = '#a69c8e'; g.fillRect(xx - 0.5 * px, yCampo - 9.5 * px, px, 1.2 * px);
  });
  // campos (opacos hasta abajo) con lindes
  g.fillStyle = '#a3aa8e'; g.fillRect(0, yCampo, W, H - yCampo);
  g.fillStyle = '#98a084'; for (let k = 0; k < 6; k++) g.fillRect(0, yCampo + 8 + k * 26, W, 3);
  return c;
}

// Cercano: un poste de catenaria por repetición (12 m), cables y matorral junto a la vía (11 m: y -4..7)
function dibujarCercano() {
  const W = 512, H = 512, [c, g] = lienzo(W, H);
  const py = H / 11, mx = W / 12;              // px por metro
  const Y = (y) => H - (y + 4) * py;           // de metros a píxeles
  const yTierra = Y(-0.8);
  // terraplén y balasto (opaco hasta abajo)
  g.fillStyle = '#8b8a7c'; g.fillRect(0, yTierra, W, H - yTierra);
  g.fillStyle = '#7e7d70'; g.fillRect(0, yTierra + 0.9 * py, W, H);
  // matorral bajo
  const r = azar(3);
  for (let k = 0; k < 18; k++) {
    const x = r() * W, an = (0.6 + r() * 1.4) * mx, al = (0.4 + r() * 0.9) * py;
    envolver(g, W, x, an, xx => { g.fillStyle = k % 2 ? '#7d8b6e' : '#869478'; g.beginPath(); g.ellipse(xx, yTierra, an / 2, al, 0, Math.PI, 0); g.fill(); });
  }
  // cables de contacto y sustentador (continuos de borde a borde)
  g.strokeStyle = 'rgba(60,62,64,.85)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, Y(5.3)); g.lineTo(W, Y(5.3)); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, Y(6.3)); g.quadraticCurveTo(W / 2, Y(5.9), W, Y(6.3)); g.stroke();
  for (let k = 1; k < 6; k++) { const x = (k / 6) * W; g.beginPath(); g.moveTo(x, Y(5.3)); g.lineTo(x, Y(6.3) + Math.sin((k / 6) * Math.PI) * 0.4 * py); g.stroke(); }
  // poste (mástil + ménsula) en el centro de la repetición
  const xp = W / 2;
  g.fillStyle = '#55585b'; g.fillRect(xp - 0.12 * mx, Y(6.8), 0.24 * mx, Y(-0.8) - Y(6.8));
  g.fillStyle = '#4a4d50'; g.fillRect(xp - 0.12 * mx, Y(6.0), 0.9 * mx, 0.12 * py);
  g.fillRect(xp - 0.12 * mx, Y(5.45), 0.75 * mx, 0.08 * py);
  g.fillStyle = '#6a6d70'; g.fillRect(xp - 0.3 * mx, Y(-0.8) - 0.25 * py, 0.6 * mx, 0.25 * py);
  return c;
}

// Cielo: claro y algo cálido en el horizonte, azul grisáceo arriba (y = -20..120 m a 120 m de distancia)
function texturaCielo() {
  const [c, g] = lienzo(4, 256);
  const d = g.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, '#a9bfd3'); d.addColorStop(0.55, '#cfdbe4'); d.addColorStop(0.8, '#e8e6df'); d.addColorStop(1, '#e8e6df');
  g.fillStyle = d; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
