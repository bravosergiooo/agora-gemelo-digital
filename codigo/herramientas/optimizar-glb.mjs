// Optimiza el .glb que sale de Blender para la web, SIN perder los nombres que la web lee
// (MOD_xx, LUZ_FOCO_xx, LUZ_TECHO, CRISTAL_VENTANA...) ni los materiales.
//   cd codigo && npm install && npm run glb -- ruta/vagon_blender.glb ../web/modelos/vagon.glb
// Equivale a «gltf-transform optimize --compress meshopt» pero sin los pasos que destrozan
// el árbol (join, flatten, palette, simplify, prune de vacíos): con ellos se pierden los nombres.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, instance, weld, reorder, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [entrada, salida] = process.argv.slice(2);
if (!entrada || !salida) { console.error('Uso: npm run glb -- entrada.glb salida.glb'); process.exit(1); }

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(entrada);

// Piezas repetidas (Alt+D en Blender) -> EXT_mesh_gpu_instancing: un solo draw call por forma.
// Excepto dentro de los módulos MOD_xx: instance() saca los nodos instanciados de su padre y los cuelga
// de la escena, y el módulo se quedaría vacío (p. ej. los dos cruceiros o las cartelas de apoyo iguales).
// Por eso cada pieza de un módulo conserva su propia malla, con copia de sus datos: si dos mallas compartieran
// los mismos vértices, quantize() los cuantizaría dos veces y la pieza saldría con otra escala.
await doc.transform(dedup(), weld());
const copiaProfunda = m => {
  const c = doc.createMesh(m.getName());
  for (const p of m.listPrimitives()) {
    const q = p.clone();
    for (const s of p.listSemantics()) q.setAttribute(s, p.getAttribute(s).clone());
    if (p.getIndices()) q.setIndices(p.getIndices().clone());
    c.addPrimitive(q);
  }
  return c;
};
const dentroDeModulo = n => { for (let p = n; p; p = p.getParentNode()) if (/^MOD_?\d+/i.test(p.getName())) return true; return false; };
const usadas = new Set();
for (const n of doc.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m || !dentroDeModulo(n)) continue;
  if (usadas.has(m) || m.listParents().filter(x => x.propertyType === 'Node').length > 1) n.setMesh(copiaProfunda(m));
  usadas.add(n.getMesh());
}
await doc.transform(instance({ min: 2 }));

// instance() crea nodos sin nombre: les damos el de su malla sin «_mallaN»
// (p. ej. SUELO_BALDOSA, FOCO_CABEZAL), que es lo que reconocen las capas de gestión.
for (const n of doc.getRoot().listNodes()) {
  if (!n.getName() && n.getMesh()) n.setName(n.getMesh().getName().replace(/_malla\d+$/, '') + '_inst');
}

await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(salida, doc);

let tris = 0, draws = 0;
for (const n of doc.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  const inst = n.getExtension('EXT_mesh_gpu_instancing');
  const c = inst ? inst.getAttribute('TRANSLATION').getCount() : 1;
  for (const p of m.listPrimitives()) { tris += (p.getIndices()?.getCount() ?? 0) / 3 * c; draws++; }
}
const { size } = await import('node:fs').then(fs => fs.promises.stat(salida));
console.log(`${salida}: ${(size / 1024).toFixed(0)} KB · ${tris} triángulos · ${draws} draw calls · ` +
  `${doc.getRoot().listMaterials().length} materiales`);
console.log('Nodos con nombre:', doc.getRoot().listNodes().map(n => n.getName()).filter(n => !/_\d{3}$/.test(n)).join(', '));
