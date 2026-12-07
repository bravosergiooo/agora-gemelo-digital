// Vagón de prueba generado con las medidas del proyecto ÁGORA (en metros).
// Ejes: X = a lo largo del tren, Y = altura, Z = a lo ancho (+Z = lado izquierdo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const L = 23.8;              // longitud interior
export const HL = L / 2;
export const VEST = 1.5;            // vestíbulo libre en cada extremo
export const ZONA = HL - VEST;      // media longitud de la zona útil (10.4)
export const PASO = 0.35;           // paso de la rejilla a 45°
export const COTA = 1.05;           // cota de las ventanas / cambio de material
export const TECHO_RAILES = 2.25;
export const ESPESOR = 0.1;          // espesor de la carcasa (100 mm)
export const CORTE = 1.06;           // altura del corte de la vista aérea: 1 cm sobre la repisa de 1.050 mm (ventanas y cristal de puertas). No justo a 1,05: los pedestales acaban ahí y su tapa parpadearía
export const COLOR_SECCION = 0x4a3f36; // color de la "tapa" del corte (macizo seccionado)

// Semiancho interior según la altura (radio ~27 m): 1.400 a 0, 1.380 a 1.05, 1.294 a 2.4
export const semiancho = (y) => 1.4 - 0.0184 * y * y;
const Y_BOVEDA = 2.4, Y_CLAVE = 2.62;
// Ventanas laterales: hueco de 1,45 × 0,62 m entre las cotas 1,11 y 1,73 (centro 1,42), una cada 2,1 m en la zona útil
export const VENTANA = { ancho: 1.45, y0: 1.11, y1: 1.73, yc: 1.42 };
export const VENTANAS_X = [];
for (let x = -ZONA + 1.2; x <= ZONA - 1.2; x += 2.1) VENTANAS_X.push(+x.toFixed(3));

export const COLORES = {
  castano: 0x8a5634, castanoOsc: 0x6b3f24, crema: 0xf3ede2, cremaOsc: 0xe2d8c6,
  suelo: 0x9c8a78, vestibulo: 0x6f6a66, aluminio: 0xb9bcbf, puerta: 0x8d9296, vidrio: 0x9fc4dc
};

// Acabado «clay» (maqueta blanca sin texturas) para la web de GESTIÓN: blanco roto para carcasa y suelo,
// arena cálida para la base hasta 1,05 m. La web del PASAJERO mantiene las texturas realistas.
export const CLAY = { claro: 0xF2EFE9, arena: 0xD8CFC6 };

export function materiales({ clay = false } = {}) {
  if (clay) return materialesClay();
  return {
    madera: new THREE.MeshStandardMaterial({ color: 0xe0ad84, roughness: 0.62, map: texturaMadera() }),
    pared: new THREE.MeshStandardMaterial({ color: COLORES.crema, roughness: 0.9, side: THREE.FrontSide }),
    maderaOsc: new THREE.MeshStandardMaterial({ color: COLORES.castanoOsc, roughness: 0.6 }),
    crema: new THREE.MeshStandardMaterial({ color: COLORES.crema, roughness: 0.9, side: THREE.DoubleSide }),
    cremaOsc: new THREE.MeshStandardMaterial({ color: COLORES.cremaOsc, roughness: 0.85 }),
    aluminio: new THREE.MeshStandardMaterial({ color: COLORES.aluminio, metalness: 0.6, roughness: 0.35 }),
    puerta: new THREE.MeshStandardMaterial({ color: COLORES.puerta, metalness: 0.3, roughness: 0.5 }),
    ventana: new THREE.MeshStandardMaterial({ color: 0x24384a, emissive: 0x7fa9c9, emissiveIntensity: 0.55, roughness: 0.2 }),
    vidrio: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }),
    foco: new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff1d6, emissiveIntensity: 1.2 }),
    exterior: new THREE.MeshStandardMaterial({ color: 0xdcd9d3, roughness: 0.7, side: THREE.DoubleSide }),
    seccion: new THREE.MeshBasicMaterial({ color: COLOR_SECCION, side: THREE.DoubleSide })
  };
}

function materialesClay() {
  const mate = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...extra });
  return {
    clay: true,
    madera: mate(CLAY.arena),
    pared: mate(CLAY.claro, { side: THREE.FrontSide }),
    maderaOsc: mate(0xcdc3b8),
    crema: mate(CLAY.claro, { side: THREE.DoubleSide }),
    cremaOsc: mate(0xe7e1d9),
    aluminio: mate(0xdedad4),
    puerta: mate(0xe4dfd7),
    ventana: new THREE.MeshStandardMaterial({ color: 0xb9c3ca, emissive: 0xe6eef3, emissiveIntensity: 0.55, roughness: 0.4 }),
    vidrio: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.1, depthWrite: false }),
    foco: mate(0xe9e4dc, { emissive: 0xfff6e8, emissiveIntensity: 0.4 }),
    exterior: mate(CLAY.claro, { side: THREE.DoubleSide }),
    seccion: new THREE.MeshBasicMaterial({ color: COLOR_SECCION, side: THREE.DoubleSide }),
    suelo: mate(CLAY.claro), vestibulo: mate(0xe6e1da),
    cojin: mate(CLAY.arena), pantalla: mate(0xd0c8be), rejilla: new THREE.LineBasicMaterial({ color: 0xd6cec4 })
  };
}

function texturaMadera() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c99a72'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(90,50,25,${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * 256;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x / 40 + i) * 3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaRejilla() {
  // Una baldosa de 0,7 x 0,7 m con el rombo de la celda de 495 mm girada 45°
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#a39280'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#6e5f50'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(n / 2, 0); g.lineTo(n, n / 2); g.lineTo(n / 2, n); g.lineTo(0, n / 2); g.closePath();
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Perfil interior de la sección (de suelo izquierdo a suelo derecho), desde la cota y0
function perfil(y0) {
  const pts = [];
  const N = 10;
  for (let k = 0; k <= N; k++) { const y = y0 + (Y_BOVEDA - y0) * k / N; pts.push([semiancho(y), y]); }
  const hb = semiancho(Y_BOVEDA);
  for (let k = 1; k <= 24; k++) {
    const a = (k / 24) * Math.PI;
    pts.push([hb * Math.cos(a), Y_BOVEDA + (Y_CLAVE - Y_BOVEDA) * Math.sin(a)]);
  }
  for (let k = N - 1; k >= 0; k--) { const y = y0 + (Y_BOVEDA - y0) * k / N; pts.push([-semiancho(y), y]); }
  return pts;
}

// Perfil exterior: el interior desplazado el espesor de la carcasa
function perfilExterior(y0) {
  const e = ESPESOR, pts = [], N = 10;
  for (let k = 0; k <= N; k++) { const y = y0 + (Y_BOVEDA - y0) * k / N; pts.push([semiancho(y) + e, y]); }
  const hb = semiancho(Y_BOVEDA) + e;
  for (let k = 1; k <= 24; k++) {
    const a = (k / 24) * Math.PI;
    pts.push([hb * Math.cos(a), Y_BOVEDA + (Y_CLAVE + e - Y_BOVEDA) * Math.sin(a)]);
  }
  for (let k = N - 1; k >= 0; k--) { const y = y0 + (Y_BOVEDA - y0) * k / N; pts.push([-semiancho(y) - e, y]); }
  return pts;
}

// Superficie extruida a lo largo de X a partir de un perfil (z, y)
function extruir(pts, x0, x1, mat) {
  const pos = [], idx = [];
  pts.forEach(([z, y]) => { pos.push(x0, y, z, x1, y, z); });
  for (let k = 0; k < pts.length - 1; k++) {
    const a = 2 * k, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Puntos de un costado entre dos cotas (s = +1 lado izquierdo, -1 derecho; e = desplazamiento hacia fuera)
function costado(yA, yB, s, e, N = 4) {
  const pts = [];
  for (let k = 0; k <= N; k++) { const y = yA + (yB - yA) * k / N; pts.push([s * (semiancho(y) + e), y]); }
  return pts;
}
// Pared (interior o exterior) con los huecos de las ventanas: franja baja, machones entre ventanas y bóveda.
// Mismo orden de puntos que perfil(): costado izquierdo subiendo, bóveda, costado derecho bajando (normales hacia dentro).
function paredConHuecos(e, yIni, amp, x0, x1, mat) {
  const g = new THREE.Group();
  const { y0, y1, ancho } = VENTANA;
  g.add(extruir(costado(yIni, y0, 1, e), x0, x1, mat), extruir(costado(y0, yIni, -1, e), x0, x1, mat));
  const tramos = []; let a = x0;
  VENTANAS_X.forEach(x => { tramos.push([a, x - ancho / 2]); a = x + ancho / 2; });
  tramos.push([a, x1]);
  tramos.forEach(([xa, xb]) => g.add(extruir(costado(y0, y1, 1, e, 2), xa, xb, mat), extruir(costado(y1, y0, -1, e, 2), xa, xb, mat)));
  const hb = semiancho(Y_BOVEDA) + e, arco = [];
  for (let k = 1; k <= 24; k++) { const t = (k / 24) * Math.PI; arco.push([hb * Math.cos(t), Y_BOVEDA + amp * Math.sin(t)]); }
  g.add(extruir([...costado(y1, Y_BOVEDA, 1, e, 6), ...arco, ...costado(Y_BOVEDA, y1, -1, e, 6).slice(1)], x0, x1, mat));
  return g;
}

export function construirVagon(M) {
  const g = new THREE.Group(); g.name = 'vagon_generado';

  // Bóveda y paredes superiores (crema) desde la cota 1,05, con los huecos de las ventanas
  g.add(paredConHuecos(0, COTA, Y_CLAVE - Y_BOVEDA, -HL, HL, M.pared));
  // Marcos de las ventanas (cubren el canto de la carcasa de 100 mm): una sola malla para todos
  const barras = [];
  const { ancho: va, y0: vy0, y1: vy1, yc: vyc } = VENTANA;
  for (const s of [1, -1]) for (const x of VENTANAS_X) {
    const z = s * (semiancho(vyc) + 0.05);
    for (const [w, h, y, dx] of [[va + 0.08, 0.04, vy0, 0], [va + 0.08, 0.04, vy1, 0], [0.04, vy1 - vy0, vyc, -va / 2], [0.04, vy1 - vy0, vyc, va / 2]]) {
      const b = new THREE.BoxGeometry(w, h, 0.14); b.translate(x + dx, y, z); barras.push(b);
    }
  }
  const marcos = new THREE.Mesh(mergeGeometries(barras), M.cremaOsc); marcos.name = 'marcos_ventana'; g.add(marcos);

  // Revestimiento interior recto bajo 1,05 (madera) y repisa superior
  for (const s of [1, -1]) {
    let mw = M.madera;
    if (M.madera.map) { mw = M.madera.clone(); mw.map = M.madera.map.clone(); mw.map.repeat.set(14, 1); mw.map.needsUpdate = true; }
    const w = new THREE.Mesh(new THREE.PlaneGeometry(L, COTA), mw);
    w.position.set(0, COTA / 2, s * 1.4); w.rotation.y = s > 0 ? Math.PI : 0;
    g.add(w);
    const repisa = new THREE.Mesh(new THREE.BoxGeometry(2 * ZONA, 0.03, 0.06), M.maderaOsc);
    repisa.position.set(0, COTA, s * 1.375); g.add(repisa);
    // Pasamanos
    const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2 * ZONA, 12), M.aluminio);
    pm.rotation.z = Math.PI / 2; pm.position.set(0, 0.9, s * 1.34); g.add(pm);
    // Zócalo con tira LED cálida encima (LUZ_ZOCALO: la escena de iluminación modula su emisión)
    const zo = new THREE.Mesh(new THREE.BoxGeometry(2 * ZONA, 0.1, 0.02), M.maderaOsc);
    zo.position.set(0, 0.05, s * 1.39); g.add(zo);
    const led = new THREE.Mesh(new THREE.BoxGeometry(2 * ZONA, 0.012, 0.014), M.clay ? M.foco
      : new THREE.MeshStandardMaterial({ color: 0xfff3e2, emissive: 0xffd9a8, emissiveIntensity: 0.4, roughness: 0.5 }));
    led.position.set(0, 0.106, s * 1.372); led.name = `LUZ_ZOCALO_${s > 0 ? 'izq' : 'der'}`; g.add(led);
    // Vidrios de las ventanas, en mitad del espesor de la carcasa (CRISTAL_VENTANA: en el pasajero pasan a vidrio transparente)
    VENTANAS_X.forEach((x, k) => {
      const v = new THREE.Mesh(new THREE.PlaneGeometry(VENTANA.ancho, VENTANA.y1 - VENTANA.y0), M.ventana);
      v.position.set(x, VENTANA.yc, s * (semiancho(VENTANA.yc) + 0.04)); v.rotation.y = s > 0 ? Math.PI : 0;
      v.name = `CRISTAL_VENTANA_${s > 0 ? 'I' : 'D'}${k + 1}`;
      v.userData.ventana = true; g.add(v);
    });
    // Puertas laterales en los vestíbulos
    for (const e of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.0), M.puerta);
      p.position.set(e * (HL - 0.75), 1.0, s * 1.385); p.rotation.y = s > 0 ? Math.PI : 0; g.add(p);
      const pv = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), M.ventana);
      pv.position.set(e * (HL - 0.75), 1.45, s * 1.38); pv.rotation.y = p.rotation.y; g.add(pv);
    }
  }

  // Testeros con puerta central
  const forma = new THREE.Shape();
  const ptsT = [[1.4, 0], ...perfil(0).slice(1, -1), [-1.4, 0]];
  forma.moveTo(ptsT[0][0], ptsT[0][1]); ptsT.slice(1).forEach(([z, y]) => forma.lineTo(z, y));
  const hueco = new THREE.Path(); hueco.moveTo(-0.45, 0); hueco.lineTo(0.45, 0); hueco.lineTo(0.45, 2.0); hueco.lineTo(-0.45, 2.0); hueco.closePath();
  forma.holes.push(hueco);
  for (const e of [1, -1]) {
    const t = new THREE.Mesh(new THREE.ShapeGeometry(forma), M.pared);
    t.rotation.y = e > 0 ? -Math.PI / 2 : Math.PI / 2; t.position.x = e * HL; g.add(t);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.0), M.puerta);
    p.rotation.y = e > 0 ? -Math.PI / 2 : Math.PI / 2; p.position.set(e * (HL - 0.01), 1.0, 0); g.add(p);
  }

  // Carcasa exterior (piel de 100 mm por fuera): así el vagón se lee como un sólido desde la vista
  // aérea, sin caras que aparecen y desaparecen según el ángulo.
  const ext = new THREE.Group(); ext.name = 'carcasa_exterior';
  const pe = perfilExterior(-ESPESOR);
  ext.add(paredConHuecos(ESPESOR, -ESPESOR, Y_CLAVE + ESPESOR - Y_BOVEDA, -HL - ESPESOR, HL + ESPESOR, M.exterior));
  const formaExt = new THREE.Shape();
  formaExt.moveTo(pe[0][0], pe[0][1]); pe.slice(1).forEach(([z, y]) => formaExt.lineTo(z, y)); formaExt.closePath();
  for (const e of [1, -1]) {
    const t = new THREE.Mesh(new THREE.ShapeGeometry(formaExt), M.exterior);
    t.rotation.y = Math.PI / 2; t.position.x = e * (HL + ESPESOR); ext.add(t);
  }
  const base = new THREE.Mesh(new THREE.PlaneGeometry(2 * (HL + ESPESOR), 2 * (1.4 + ESPESOR)), M.exterior);
  base.rotation.x = Math.PI / 2; base.position.y = -ESPESOR; ext.add(base);
  g.add(ext);

  // Tapa de la sección: el macizo de la carcasa cortado a la altura CORTE (solo en la vista aérea)
  const wi = semiancho(CORTE), we = wi + ESPESOR;
  const anillo = new THREE.Shape();
  anillo.moveTo(-HL - ESPESOR, -we); anillo.lineTo(HL + ESPESOR, -we); anillo.lineTo(HL + ESPESOR, we); anillo.lineTo(-HL - ESPESOR, we); anillo.closePath();
  const huecoTapa = new THREE.Path();
  huecoTapa.moveTo(-HL, -wi); huecoTapa.lineTo(-HL, wi); huecoTapa.lineTo(HL, wi); huecoTapa.lineTo(HL, -wi); huecoTapa.closePath();
  anillo.holes.push(huecoTapa);
  const tapa = new THREE.Mesh(new THREE.ShapeGeometry(anillo), M.seccion);
  tapa.rotation.x = Math.PI / 2; tapa.position.y = CORTE - 0.002; tapa.name = 'tapa_seccion';
  tapa.userData.tapaSeccion = true; tapa.raycast = () => {};
  g.add(tapa);

  // Suelo: rejilla a 45° en la zona útil, vestíbulos lisos. En clay, sin textura: la rejilla se dibuja con líneas finas.
  let suelo;
  if (M.clay) {
    suelo = new THREE.Mesh(new THREE.PlaneGeometry(2 * ZONA, 2.8), M.suelo);
    const pts = [];
    // rectas x = c + sg·z, recortadas a |z| ≤ 1,4 y |x| ≤ ZONA
    for (const sg of [1, -1]) for (let c = -ZONA - 3; c <= ZONA + 3; c += 0.7) {
      const za = Math.max(-1.4, sg > 0 ? -ZONA - c : c - ZONA), zb = Math.min(1.4, sg > 0 ? ZONA - c : c + ZONA);
      if (zb - za > 0.05) pts.push(c + sg * za, 0.003, za, c + sg * zb, 0.003, zb);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lineas = new THREE.LineSegments(geo, M.rejilla); lineas.raycast = () => {}; g.add(lineas);
  } else {
    const tex = texturaRejilla(); tex.repeat.set((2 * ZONA) / 0.7, 2.8 / 0.7);
    suelo = new THREE.Mesh(new THREE.PlaneGeometry(2 * ZONA, 2.8), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  }
  suelo.rotation.x = -Math.PI / 2; suelo.name = 'suelo'; suelo.userData.pieza = 'baldosas'; g.add(suelo);
  for (const e of [1, -1]) {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(VEST, 2.8), M.vestibulo || new THREE.MeshStandardMaterial({ color: COLORES.vestibulo, roughness: 0.9 }));
    v.rotation.x = -Math.PI / 2; v.position.x = e * (ZONA + VEST / 2); v.name = 'suelo'; g.add(v);
  }

  // Tamiz de techo (translúcido) y cuadrícula de raíles a 45°
  const hw = semiancho(TECHO_RAILES) - 0.12;
  const tamiz = new THREE.Mesh(new THREE.PlaneGeometry(2 * ZONA, 2 * hw + 0.1),
    new THREE.MeshStandardMaterial({ color: COLORES.crema, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: M.clay ? 0x000000 : 0x8a7a68, emissiveIntensity: 0.3 }));
  tamiz.rotation.x = Math.PI / 2; tamiz.position.y = TECHO_RAILES + 0.08; tamiz.name = 'LUZ_TECHO_tamiz'; g.add(tamiz);
  // Luz ambiental sobre el tamiz: 2 hileras × 12 zonas (LUZ_TECHO_ZONA_01..24; ambiente.js las controla)
  // 01..12 = hilera izquierda (+Z), 13..24 = derecha, de -X a +X. Mismo orden que el script de Blender.
  const geoZona = new THREE.PlaneGeometry(1.5, 0.7); geoZona.rotateX(Math.PI / 2); // cara emisiva hacia abajo
  for (let k = 0; k < 24; k++) {
    const f = Math.floor(k / 12), c = k % 12, pasoZ = (2 * ZONA) / 12;
    const z = new THREE.Mesh(geoZona, M.crema);
    z.position.set(-ZONA + pasoZ * (c + 0.5), TECHO_RAILES + 0.24, f === 0 ? 0.55 : -0.55);
    z.name = `LUZ_TECHO_ZONA_${String(k + 1).padStart(2, '0')}`; g.add(z);
  }
  // Raíles y focos como InstancedMesh: un solo objeto para cada tipo (mucho más ligero de dibujar)
  const railes = new THREE.Group(); railes.name = 'railes';
  const tramos = [];
  for (const sg of [1, -1]) {
    for (let c = -ZONA - 3; c <= ZONA + 3; c += 0.7) {
      // recta x - sg*z = c recortada a |z|<=hw y |x|<=ZONA
      const za = -hw, zb = hw;
      const p0 = new THREE.Vector2(c + sg * za, za), p1 = new THREE.Vector2(c + sg * zb, zb);
      const clip = (p, q) => {
        if (p.x < -ZONA) { const t = (-ZONA - p.x) / (q.x - p.x); p.set(-ZONA, p.y + t * (q.y - p.y)); }
        if (p.x > ZONA) { const t = (ZONA - p.x) / (q.x - p.x); p.set(ZONA, p.y + t * (q.y - p.y)); }
      };
      clip(p0, p1); clip(p1, p0);
      if (p0.distanceTo(p1) >= 0.2) tramos.push([p0, p1]);
    }
  }
  const mRail = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.016, 0.022), M.aluminio, tramos.length);
  const o = new THREE.Object3D();
  tramos.forEach(([p0, p1], k) => {
    o.position.set((p0.x + p1.x) / 2, TECHO_RAILES, (p0.y + p1.y) / 2);
    o.rotation.set(0, -Math.atan2(p1.y - p0.y, p1.x - p0.x), 0);
    o.scale.set(p0.distanceTo(p1), 1, 1); o.updateMatrix(); mRail.setMatrixAt(k, o.matrix);
  });
  mRail.userData.sistema = 'iluminacion';
  mRail.userData.descripcion = 'Raíl electrificado 48 V DC · aluminio extruido 22 × 16 mm, a 45°';
  railes.add(mRail);
  const posFocos = [];
  for (let i = -28; i <= 28; i += 4) for (const j of [-2, 0, 2]) posFocos.push([i * PASO, j * PASO]);
  const mFoco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 0.09, 12), M.foco, posFocos.length);
  posFocos.forEach(([x, z], k) => { o.position.set(x, TECHO_RAILES - 0.05, z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); mFoco.setMatrixAt(k, o.matrix); });
  mFoco.name = 'LUZ_TECHO_focos'; mFoco.userData.sistema = 'iluminacion'; mFoco.userData.pieza = 'focos';
  mFoco.userData.descripcion = 'Foco LED orientable sobre raíl de 48 V';
  railes.add(mFoco);
  g.add(railes);

  // Climatización: conductos de impulsión sobre el tamiz y sensores ambientales en las paredes
  const clima = new THREE.Group(); clima.name = 'clima';
  const matConducto = M.cremaOsc;
  for (const s of [1, -1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(2 * ZONA, 0.14, 0.28), matConducto);
    c.position.set(0, 2.42, s * 1.0); c.name = 'conducto';
    c.userData.sistema = 'clima';
    c.userData.descripcion = `Conducto de impulsión de climatización · lado ${s > 0 ? 'izquierdo' : 'derecho'}`;
    clima.add(c);
  }
  let nSensor = 0;
  for (const x of [-7, 0, 7]) for (const s of [1, -1]) {
    const se = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.03), M.cremaOsc);
    se.position.set(x, 1.75, s * (semiancho(1.75) - 0.02)); se.name = 'sensor';
    se.userData.sistema = 'clima'; se.userData.pieza = 'sensores'; se.userData.sensor = ++nSensor;
    se.userData.descripcion = `Sensor ambiental nº ${nSensor} (CO₂, temperatura y humedad)`;
    clima.add(se);
  }
  g.add(clima);
  return g;
}

// ---------------- Módulos ----------------

function rombo(lado, alto, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(lado, alto, lado), mat);
  m.rotation.y = Math.PI / 4; m.position.y = alto / 2;
  return m;
}

const CELDA = 0.495;

export function construirModulo(def, ficha, M) {
  const g = new THREE.Group();
  g.name = def.id;
  g.position.set(def.i * PASO, 0, def.j * PASO);
  const tipo = def.tipo || 'vitrina';
  if (tipo === 'mesa') {
    const base = rombo(CELDA, 0.82, M.madera); g.add(base);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x3d6f9a, emissiveIntensity: 0.9 }));
    pant.position.y = 0.84; pant.rotation.set(-0.35 * Math.sign(def.j || 1), Math.PI / 2, 0); pant.userData.pieza = 'pantallas'; g.add(pant);
    const maq = maqueta(ficha?.maqueta || 'gaita', M); maq.position.y = 0.86; maq.scale.setScalar(0.7);
    maq.position.x = 0.12; g.add(maq);
  } else if (tipo === 'grua') {
    g.userData.pieza = 'garra';
    g.add(rombo(CELDA, 0.95, M.madera));
    const vit = rombo(0.42, 0.7, M.vidrio); vit.position.y = 0.95 + 0.35; g.add(vit);
    const tapa = rombo(CELDA, 0.12, M.cremaOsc); tapa.position.y = 1.71; g.add(tapa);
    const maq = maqueta('grua', M); maq.position.y = 0.95; g.add(maq);
  } else {
    g.add(rombo(CELDA, COTA, M.madera));
    const vit = rombo(0.38, 0.42, M.vidrio); vit.position.y = COTA + 0.21; g.add(vit);
    const maq = maqueta(ficha?.maqueta || 'horreo', M); maq.position.y = COTA; g.add(maq);
  }
  g.userData.modulo = def.id;
  return g;
}

export function construirPanel(p, M) {
  const s = p.lado >= 0 ? 1 : -1;
  const largo = 0.8 * Math.SQRT2;
  const g = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(largo, COTA, 0.05), M.madera);
  cuerpo.position.y = COTA / 2; g.add(cuerpo);
  const remate = new THREE.Mesh(new THREE.BoxGeometry(largo, 0.03, 0.07), M.cremaOsc);
  remate.position.y = COTA + 0.015; g.add(remate);
  g.position.set(p.i * PASO + 0.4, 0, s * 1.0);
  g.rotation.y = s * Math.PI / 4;
  return g;
}

export function construirBanco(b, M) {
  const g = new THREE.Group();
  g.add(rombo(CELDA, 0.42, M.madera));
  const cojin = rombo(CELDA - 0.04, 0.05, M.cojin || new THREE.MeshStandardMaterial({ color: 0x5f6e5a, roughness: 1 }));
  cojin.position.y = 0.445; cojin.userData.pieza = 'tapiceria'; g.add(cojin);
  g.position.set(b.i * PASO, 0, b.j * PASO);
  g.userData.banco = true;
  return g;
}

// Maquetas sencillas de prueba (caben en ~0,3 m)
export function maqueta(tipo, M) {
  const g = new THREE.Group();
  const piedra = new THREE.MeshStandardMaterial({ color: 0xb8b0a3, roughness: 0.95 });
  const teja = new THREE.MeshStandardMaterial({ color: 0xa4553a, roughness: 0.8 });
  const verde = new THREE.MeshStandardMaterial({ color: 0x6d8f4e, roughness: 1 });
  const agua = new THREE.MeshStandardMaterial({ color: 0x3f7896, roughness: 0.3 });
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
  switch (tipo) {
    case 'torre':
      add(new THREE.BoxGeometry(0.12, 0.26, 0.12), piedra, 0, 0.13, 0);
      add(new THREE.BoxGeometry(0.09, 0.06, 0.09), piedra, 0, 0.29, 0);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffd27a, emissiveIntensity: 0.8 }), 0, 0.345, 0);
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 24), verde, 0, 0.01, 0);
      break;
    case 'catedral':
      add(new THREE.BoxGeometry(0.22, 0.12, 0.12), piedra, 0, 0.06, 0);
      for (const z of [-0.045, 0.045]) {
        add(new THREE.BoxGeometry(0.05, 0.24, 0.05), piedra, -0.09, 0.12, z);
        add(new THREE.ConeGeometry(0.035, 0.07, 4), piedra, -0.09, 0.275, z, Math.PI / 4);
      }
      add(new THREE.ConeGeometry(0.04, 0.08, 8), piedra, 0.06, 0.16, 0);
      break;
    case 'horreo':
      for (const x of [-0.09, 0, 0.09]) for (const z of [-0.035, 0.035]) add(new THREE.BoxGeometry(0.02, 0.07, 0.02), piedra, x, 0.035, z);
      add(new THREE.BoxGeometry(0.24, 0.012, 0.1), piedra, 0, 0.076, 0);
      add(new THREE.BoxGeometry(0.22, 0.09, 0.08), new THREE.MeshStandardMaterial({ color: 0xa57a4f }), 0, 0.127, 0);
      { const tri = new THREE.Shape(); tri.moveTo(-0.06, 0); tri.lineTo(0.06, 0); tri.lineTo(0, 0.06); tri.closePath();
        const r = add(new THREE.ExtrudeGeometry(tri, { depth: 0.25, bevelEnabled: false }), teja, -0.125, 0.172, 0); r.rotation.y = Math.PI / 2; }
      add(new THREE.BoxGeometry(0.012, 0.03, 0.012), piedra, -0.12, 0.22, 0);
      add(new THREE.BoxGeometry(0.012, 0.03, 0.012), piedra, 0.12, 0.22, 0);
      break;
    case 'batea':
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 24), agua, 0, 0.008, 0);
      add(new THREE.BoxGeometry(0.2, 0.012, 0.2), new THREE.MeshStandardMaterial({ color: 0x7b5a3a }), 0, 0.03, 0, Math.PI / 4);
      for (let k = 0; k < 9; k++) add(new THREE.CylinderGeometry(0.004, 0.004, 0.025, 6), new THREE.MeshStandardMaterial({ color: 0x222222 }), ((k % 3) - 1) * 0.05, 0.02, (Math.floor(k / 3) - 1) * 0.05);
      break;
    case 'cruceiro':
      add(new THREE.BoxGeometry(0.1, 0.03, 0.1), piedra, 0, 0.015, 0);
      add(new THREE.CylinderGeometry(0.012, 0.016, 0.24, 8), piedra, 0, 0.15, 0);
      add(new THREE.BoxGeometry(0.012, 0.07, 0.012), piedra, 0, 0.3, 0);
      add(new THREE.BoxGeometry(0.06, 0.012, 0.012), piedra, 0, 0.3, 0);
      break;
    case 'isla':
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 32), agua, 0, 0.008, 0);
      add(new THREE.SphereGeometry(0.07, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), verde, -0.05, 0.015, 0.02).scale.set(1.3, 0.8, 0.8);
      add(new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), verde, 0.07, 0.015, -0.03).scale.set(1.2, 0.9, 0.8);
      add(new THREE.BoxGeometry(0.06, 0.004, 0.02), new THREE.MeshStandardMaterial({ color: 0xeee2c4 }), 0.0, 0.017, 0.07);
      break;
    case 'gaita':
      add(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: 0x5b2a3c }), 0, 0.07, 0).scale.set(1.3, 0.9, 0.9);
      { const p = add(new THREE.CylinderGeometry(0.006, 0.01, 0.16, 8), M.maderaOsc, 0.05, 0.05, 0); p.rotation.z = 0.5; }
      { const r = add(new THREE.CylinderGeometry(0.007, 0.007, 0.26, 8), M.maderaOsc, -0.04, 0.2, 0); r.rotation.z = 0.3; }
      break;
    case 'grua':
      add(new THREE.BoxGeometry(0.3, 0.02, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }), 0, 0.01, 0, Math.PI / 4);
      for (let k = 0; k < 7; k++) add(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: [0xd9822b, 0x3d6f9a, 0x6d8f4e, 0xb5412e][k % 4] }), Math.cos(k) * 0.07, 0.04, Math.sin(k * 1.7) * 0.07);
      add(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 6), M.aluminio, 0, 0.5, 0);
      add(new THREE.ConeGeometry(0.03, 0.05, 3), M.aluminio, 0, 0.33, 0);
      break;
    case 'galerias': {          // fachada de galerías blancas acristaladas (A Coruña)
      const blanco = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 });
      const vidrio = new THREE.MeshStandardMaterial({ color: 0x9fc3d6, roughness: 0.15, metalness: 0.2 });
      add(new THREE.BoxGeometry(0.3, 0.012, 0.09), piedra, 0, 0.006, 0);
      add(new THREE.BoxGeometry(0.28, 0.17, 0.06), piedra, 0, 0.097, -0.01);
      for (let k = 0; k < 4; k++) for (let n = 0; n < 3; n++) {
        add(new THREE.BoxGeometry(0.066, 0.045, 0.02), blanco, -0.105 + k * 0.07, 0.04 + n * 0.055, 0.03);
        add(new THREE.BoxGeometry(0.056, 0.036, 0.004), vidrio, -0.105 + k * 0.07, 0.04 + n * 0.055, 0.041);
      }
      break;
    }
    case 'botafumeiro': {       // arco con el incensario colgado; la galería lo hace oscilar (nodo MOD_10_Botafumeiro)
      const laton = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.8, roughness: 0.35 });
      const bota = new THREE.Group(); bota.name = 'MOD_10_Botafumeiro'; g.add(bota);
      const pieza = (geo, mat, x, y, z, padre = bota) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); padre.add(m); return m; };
      pieza(new THREE.BoxGeometry(0.3, 0.01, 0.08), M.maderaOsc, 0, 0.005, 0);
      for (const x of [-0.14, 0.14]) pieza(new THREE.BoxGeometry(0.012, 0.29, 0.012), M.maderaOsc, x, 0.155, 0);
      pieza(new THREE.BoxGeometry(0.3, 0.012, 0.012), M.maderaOsc, 0, 0.3, 0);
      const inc = new THREE.Group(); inc.name = 'MOD_10_Botafumeiro_incensario'; bota.add(inc);
      pieza(new THREE.CylinderGeometry(0.0015, 0.0015, 0.17, 6), M.aluminio, 0, 0.21, 0, inc);
      pieza(new THREE.SphereGeometry(0.035, 16, 12), laton, 0, 0.1, 0, inc).scale.set(1, 1.25, 1);
      pieza(new THREE.ConeGeometry(0.022, 0.04, 12), laton, 0, 0.15, 0, inc);
      break;
    }
    case 'torres':              // ruinas de las Torres de Oeste en la orilla
      add(new THREE.BoxGeometry(0.3, 0.01, 0.2), verde, 0, 0.005, -0.02);
      add(new THREE.BoxGeometry(0.3, 0.006, 0.07), agua, 0, 0.003, 0.11);
      for (const [x, h] of [[-0.09, 0.11], [-0.02, 0.07], [0.05, 0.13], [0.11, 0.06]]) add(new THREE.CylinderGeometry(0.022, 0.026, h, 10), piedra, x, h / 2 + 0.01, -0.03);
      add(new THREE.BoxGeometry(0.22, 0.03, 0.012), piedra, 0.01, 0.025, 0.02);
      break;
    case 'dorna': {             // barca tradicional con su vela
      const madera = new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8 });
      const casco = add(new THREE.SphereGeometry(0.1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), madera, 0, 0.045, 0);
      casco.scale.set(1.5, 0.45, 0.4);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 6), M.maderaOsc, 0.02, 0.16, 0);
      { const v = new THREE.Shape(); v.moveTo(0, 0); v.lineTo(0.12, 0); v.lineTo(0.02, 0.19); v.closePath();
        add(new THREE.ShapeGeometry(v), new THREE.MeshStandardMaterial({ color: 0xe9dcc0, side: THREE.DoubleSide }), -0.07, 0.07, 0.003); }
      break;
    }
    case 'petroglifo': {        // losa de granito con círculos concéntricos grabados
      add(new THREE.BoxGeometry(0.28, 0.035, 0.21), piedra, 0, 0.0175, 0);
      const surco = new THREE.MeshStandardMaterial({ color: 0x6f665a, roughness: 1 });
      for (const [x, z, n] of [[-0.06, -0.02, 3], [0.07, 0.04, 2]])
        for (let k = 1; k <= n; k++) { const r = add(new THREE.TorusGeometry(0.014 * k, 0.0025, 4, 28), surco, x, 0.035, z); r.rotation.x = -Math.PI / 2; }
      break;
    }
    case 'rande':               // estrecho de Rande con el puente atirantado y un galeón
      add(new THREE.BoxGeometry(0.32, 0.008, 0.16), agua, 0, 0.004, 0);
      for (const z of [-0.07, 0.07]) add(new THREE.BoxGeometry(0.32, 0.02, 0.03), verde, 0, 0.01, z);
      add(new THREE.BoxGeometry(0.006, 0.006, 0.16), piedra, 0, 0.05, 0);
      for (const z of [-0.035, 0.035]) add(new THREE.BoxGeometry(0.008, 0.11, 0.008), piedra, 0, 0.055, z);
      add(new THREE.BoxGeometry(0.06, 0.018, 0.02), new THREE.MeshStandardMaterial({ color: 0x5a3b26 }), 0.09, 0.017, 0.0);
      add(new THREE.CylinderGeometry(0.002, 0.002, 0.06, 4), M.maderaOsc, 0.09, 0.055, 0);
      break;
    default:
      add(new THREE.BoxGeometry(0.15, 0.15, 0.15), piedra, 0, 0.075, 0);
  }
  return g;
}
