// Voz de narración: elige la mejor voz en español que ofrezca el dispositivo y trocea el texto en frases
// para que suene más natural (pausas, entonación por frase y sin cortes en voces de red).

// Puntos por nombre: las voces «neuronales» o «naturales» suenan mucho más humanas que las clásicas.
const BUENAS = [
  [/natural|neural|neuronal/i, 60],
  [/online/i, 25],
  [/premium|enhanced|mejorada|siri/i, 40],
  [/google/i, 30],
  [/microsoft/i, 10],
  [/elvira|alvaro|álvaro|abril|arnau|dalia|jorge|lola|paloma|ximena|triana|monica|mónica|paulina|marisol|lucia|lucía|sabela/i, 15],
];
const MALAS = [
  [/compact|compacta|espeak|festival/i, -80],
  // voces de broma de macOS que figuran como español
  [/\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|kathy|ralph)\b/i, -200],
];

export function puntuarVoz(v) {
  const lang = (v.lang || '').replace('_', '-').toLowerCase();
  if (!lang.startsWith('es')) return -Infinity;
  let p = 0;
  if (lang === 'es-es') p += 30; else if (lang === 'es-mx' || lang === 'es-us' || lang === 'es-419') p += 12;
  const n = v.name || '';
  for (const [re, pts] of BUENAS) if (re.test(n)) p += pts;
  for (const [re, pts] of MALAS) if (re.test(n)) p += pts;
  if (v.localService === false && /google|microsoft/i.test(n)) p += 5;
  return p;
}

export function elegirVoz(voces) {
  let mejor = null, mejorP = -Infinity;
  for (const v of voces || []) { const p = puntuarVoz(v); if (p > mejorP) { mejor = v; mejorP = p; } }
  return mejorP < -50 ? null : mejor;   // si solo hay voces malas, mejor la que elija el navegador
}

// Divide en frases de tamaño razonable (≤ ~180 caracteres) sin cortar a mitad de palabra.
export function trocear(texto) {
  const frases = (texto || '').replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*/g) || [];
  const trozos = [];
  for (let f of frases) {
    f = f.trim(); if (!f) continue;
    while (f.length > 180) {
      let corte = f.lastIndexOf(',', 180); if (corte < 60) corte = f.lastIndexOf(' ', 180);
      trozos.push(f.slice(0, corte + 1).trim()); f = f.slice(corte + 1).trim();
    }
    if (f) trozos.push(f);
  }
  return trozos;
}
