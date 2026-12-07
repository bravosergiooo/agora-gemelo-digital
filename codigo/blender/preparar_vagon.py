"""ÁGORA · Prepara en Blender la escena del vagón a partir de lo exportado por Fusion.

Entrada: vagon_fusion.json (codigo/fusion/exportar_vagon.py). Salida: una escena limpia
con ~30 objetos, lista para exportar a glTF (ver exportar_glb() al final).

Qué hace:
  - Un material por acabado (MAT_Castano, MAT_Crema, MAT_Laton...), Principled BSDF.
  - Une la geometría fija que comparte material en un objeto (como Ctrl+J): ZOCALO_MADERA,
    PASAMANOS_METAL, RAILES_LUZ_48V, LUZ_TECHO_TAMIZ...
  - Lo que se repite (baldosas, focos, muebles) queda como duplicados enlazados (Alt+D):
    una sola malla en memoria; gltf-transform los convierte en instancias de GPU.
  - Carcasa (sólido cerrado): caras interiores castaño por debajo de 1,05 m y crema por
    encima; caras exteriores en gris claro.
  - Crea LUZ_FOCO_01..08 (vacíos) sobre 8 focos repartidos: la web pone ahí sus 8 luces.
  - Colección VAGON (va a vagon.glb) y colección MODULOS (muebles y gachapón, aparte).

Uso: en Blender > Scripting, abrir este archivo, revisar RUTA_JSON y Ejecutar. OJO: borra la
escena abierta. Deja vagon_blender.glb (colección VAGON) y modulos_blender.glb (colección MODULOS)
junto al JSON. Después, para la web:  cd codigo && npm run glb -- <vagon_blender.glb> ../web/modelos/vagon.glb
(no uséis «gltf-transform optimize» a secas: junta mallas y borra los nombres que lee la web).
"""
import bpy, json, os, re, math
from mathutils import Matrix, Vector

RUTA_JSON = os.path.join(os.path.expanduser('~'), 'Documents', 'AGORA_export', 'vagon_fusion.json')
COTA = 1.05          # cambio madera / crema (m)
N_LUCES = 8          # luces que usa la web (MAX_FOCOS en iluminacion.js)

# ------------------------------------------------------------------ materiales
MATERIALES = {  # nombre: (color base sRGB, metálico, rugosidad, emisión, alfa)
    'MAT_Castano':      ('#7A4A33', 0.0, 0.55, None, 1),
    'MAT_Suelo':        ('#5E3B2B', 0.0, 0.60, None, 1),
    'MAT_Crema':        ('#F2EBE7', 0.0, 0.75, None, 1),
    'MAT_Exterior':     ('#D9DCDF', 0.2, 0.45, None, 1),
    'MAT_Laton':        ('#B59A6A', 1.0, 0.40, None, 1),
    'MAT_Aluminio':     ('#C9CCCF', 1.0, 0.35, None, 1),
    'MAT_NegroMate':    ('#222223', 0.3, 0.60, None, 1),
    'MAT_TamizLuz':     ('#F2EBE7', 0.0, 0.80, ('#FFD9A8', 0.6), 1),
    'MAT_Acero':        ('#B8BBBE', 1.0, 0.30, None, 1),
    'MAT_Policarbonato': ('#E8EEF2', 0.0, 0.05, None, 0.25),
}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def crear_materiales():
    mats = {}
    for nombre, (col, met, rug, emi, alfa) in MATERIALES.items():
        m = bpy.data.materials.get(nombre) or bpy.data.materials.new(nombre)
        m.use_nodes = True
        p = m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value = srgb(col)
        p.inputs['Metallic'].default_value = met
        p.inputs['Roughness'].default_value = rug
        if emi:
            p.inputs['Emission Color'].default_value = srgb(emi[0])
            p.inputs['Emission Strength'].default_value = emi[1]
        if alfa < 1:
            p.inputs['Alpha'].default_value = alfa
            m.surface_render_method = 'BLENDED'
        m.diffuse_color = srgb(col)[:3] + [alfa]  # color en vista sólida
        mats[nombre] = m
    return mats


# ------------------------------------------------------------------ clasificación
def rol(inst):
    """(grupo, material, modo) de cada cuerpo. modo: 'unir' | 'instancia' | 'carcasa' | 'modulo'"""
    c, b = inst['comp'], inst['body']
    if c == 'Tren_Carcasa':                     return ('ESTRUCTURA_CARCASA', None, 'carcasa')
    if c == 'Bastidor':                         return ('BASTIDOR_METAL', 'MAT_NegroMate', 'unir')
    if c == 'Relleno entradas':                 return ('SUELO_ENTRADAS', 'MAT_Suelo', 'unir')
    if b.startswith('Zocalo'):                  return ('ZOCALO_MADERA', 'MAT_Castano', 'unir')
    if b.startswith(('Pasamanos', 'Soportes_pasamanos')): return ('PASAMANOS_METAL', 'MAT_Laton', 'unir')
    if b.startswith('Rail'):                    return ('RAILES_LUZ_48V', 'MAT_Aluminio', 'unir')
    if b == 'Tamiz':                            return ('LUZ_TECHO_TAMIZ', 'MAT_TamizLuz', 'unir')
    if c == 'Foco_Adaptador':                   return ('FOCO_ADAPTADOR', 'MAT_NegroMate', 'instancia')
    if c == 'Foco_Cabezal':                     return ('FOCO_CABEZAL', 'MAT_NegroMate', 'instancia')
    if 'gachap' in inst['path'] or c.startswith('gacha'):
        mat = 'MAT_Policarbonato' if 'olicarbonato' in b or 'Barrera' in b else \
              'MAT_NegroMate' if 'Pulsador' in b else 'MAT_Acero'
        return ('MOD_08_Gachapon', mat, 'modulo')
    if c.startswith(('Baldosa', 'Pedestal', 'Asiento')):
        # La base de cada mueble es una baldosa: se queda en el suelo; la caja va a MODULOS
        if b in ('Cuerpo1', 'Baldosa triangular'):
            return ('SUELO_BALDOSA', 'MAT_Suelo', 'instancia')
        tipo = 'ASIENTO' if c.startswith('Asiento') else 'PEDESTAL'
        return (tipo, 'MAT_Castano', 'mueble')
    return ('OTROS', 'MAT_Acero', 'unir')


def limpiar(nombre):
    return re.sub(r'[^A-Za-z0-9_]+', '_', nombre).strip('_')


# ------------------------------------------------------------------ mallas
def malla_local(nombre, d, mat_por_cara=None, mats=()):
    """Crea una malla Blender desde una malla del JSON (coordenadas locales del componente)."""
    v, n, idx = d['v'], d['n'], d['i']
    me = bpy.data.meshes.new(nombre)
    verts = [v[k:k + 3] for k in range(0, len(v), 3)]
    caras = [idx[k:k + 3] for k in range(0, len(idx), 3)]
    me.from_pydata(verts, [], caras)
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if n:
        me.normals_split_custom_set_from_vertices([n[k:k + 3] for k in range(0, len(n), 3)])
    me.update()
    return me


def malla_unida(nombre, partes, mats_lista, mat_de_cara=None):
    """Une varias (malla JSON, matriz, índice de material) en una sola malla en coordenadas del mundo."""
    verts, normales, caras, mat_idx = [], [], [], []
    for d, M, mi in partes:
        base = len(verts)
        R = M.to_3x3()
        v, n, idx = d['v'], d['n'], d['i']
        for k in range(0, len(v), 3):
            verts.append(M @ Vector(v[k:k + 3]))
            normales.append((R @ Vector(n[k:k + 3])).normalized() if n else Vector((0, 0, 1)))
        for k in range(0, len(idx), 3):
            tri = [base + idx[k], base + idx[k + 1], base + idx[k + 2]]
            caras.append(tri)
            mat_idx.append(mat_de_cara(tri, verts, normales) if mat_de_cara else mi)
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(p) for p in verts], [], caras)
    for m in mats_lista: me.materials.append(m)
    me.polygons.foreach_set('material_index', mat_idx)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices([tuple(x) for x in normales])
    me.update()
    return me


def matriz(m):
    return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]])


# ------------------------------------------------------------------ escena
def preparar(ruta=RUTA_JSON):
    D = json.load(open(ruta, encoding='utf-8'))
    M_, I_ = D['meshes'], D['instances']

    # Escena vacía
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for col in list(bpy.data.collections): bpy.data.collections.remove(col)
    for bloque in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for x in list(bloque):
            if x.users == 0: bloque.remove(x)
    mats = crear_materiales()
    escena = bpy.context.scene
    escena.unit_settings.system = 'METRIC'; escena.unit_settings.scale_length = 1
    VAGON = bpy.data.collections.new('VAGON'); escena.collection.children.link(VAGON)
    MODULOS = bpy.data.collections.new('MODULOS'); escena.collection.children.link(MODULOS)

    grupos = {}
    for inst in I_:
        g, mat, modo = rol(inst)
        grupos.setdefault((g, mat, modo), []).append(inst)

    def nuevo(nombre, datos, col, M=None, padre=None):
        o = bpy.data.objects.new(nombre, datos)
        col.objects.link(o)
        if M is not None: o.matrix_world = M
        if padre: o.parent = padre; o.matrix_parent_inverse = padre.matrix_world.inverted()
        return o

    focos = []
    vacios = {}
    gacha = []
    for (g, mat, modo), lista in grupos.items():
        if modo == 'carcasa':
            interior_lista = [mats['MAT_Castano'], mats['MAT_Crema'], mats['MAT_Exterior']]

            def mat_carcasa(tri, verts, normales):
                c = sum((verts[t] for t in tri), Vector()) / 3
                nrm = sum((normales[t] for t in tri), Vector()).normalized()
                # Hacia fuera = normal que se aleja del eje del vagón (y = 0, z = 1,5)
                fuera = Vector((0, c.y, c.z - 1.5))
                if abs(c.x) > 11.85:  # testeros
                    fuera = Vector((c.x, 0, 0))
                if nrm.dot(fuera) > 0: return 2
                return 0 if c.z < COTA else 1
            partes = [(M_[i['mesh']], matriz(i['m']), 0) for i in lista]
            nuevo(g, malla_unida(g, partes, interior_lista, mat_carcasa), VAGON)
        elif modo == 'unir':
            partes = [(M_[i['mesh']], matriz(i['m']), 0) for i in lista]
            nuevo(g, malla_unida(g, partes, [mats[mat]]), VAGON)
        elif modo in ('instancia', 'mueble'):
            col = VAGON if modo == 'instancia' else MODULOS
            padre = vacios.get((g, col.name))
            if not padre:
                nombre_padre = {'SUELO_BALDOSA': 'SUELO_BALDOSAS_45', 'FOCO_ADAPTADOR': 'FOCOS_TECHO',
                                'FOCO_CABEZAL': 'FOCOS_TECHO', 'PEDESTAL': 'PEDESTALES',
                                'ASIENTO': 'ASIENTOS'}.get(g, g + 'S')
                padre = bpy.data.objects.get(nombre_padre) or nuevo(nombre_padre, None, col)
                vacios[(g, col.name)] = padre
            compartidas = {}
            for k, i in enumerate(lista, 1):
                me = compartidas.get(i['mesh'])
                if me is None:  # una malla por forma (Alt+D: el resto la comparte)
                    me = malla_local(f'{g}_malla{len(compartidas) + 1}', M_[i['mesh']], mats=[mats[mat]])
                    compartidas[i['mesh']] = me
                o = nuevo(f'{g}_{k:03d}', me, col, matriz(i['m']), padre)
                if g == 'FOCO_CABEZAL': focos.append(o)
        elif modo == 'modulo':
            gacha += [(i, mat) for i in lista]

    # Gachapón: un vacío MOD_08_Gachapon con una malla por material
    if gacha:
        raiz = nuevo('MOD_08_Gachapon', None, MODULOS)
        por_mat = {}
        for i, mat in gacha: por_mat.setdefault(mat, []).append(i)
        for mat, lista in por_mat.items():
            partes = [(M_[i['mesh']], matriz(i['m']), 0) for i in lista]
            o = nuevo(f'MOD_08_Gachapon_{mat[4:]}', malla_unida('MOD_08_' + mat[4:], partes, [mats[mat]]), MODULOS)
            o.parent = raiz

    # LUZ_FOCO_01..08: vacíos 5 cm por debajo de 8 cabezales repartidos a lo largo del vagón
    focos.sort(key=lambda o: (o.matrix_world.translation.x, o.matrix_world.translation.y))
    if focos:
        paso = len(focos) / N_LUCES
        elegidos = [focos[int(paso * (k + 0.5))] for k in range(N_LUCES)]
        luces = nuevo('LUCES_FOCOS', None, VAGON)
        for k, f in enumerate(sorted(elegidos, key=lambda o: o.matrix_world.translation.x), 1):
            p = f.matrix_world.translation.copy(); p.z -= 0.05
            e = nuevo(f'LUZ_FOCO_{k:02d}', None, VAGON, Matrix.Translation(p), luces)
            e.empty_display_type = 'SINGLE_ARROW'; e.empty_display_size = 0.3
            e.rotation_euler = (math.pi, 0, 0)

    # Resumen
    tris = 0
    for o in escena.objects:
        if o.type == 'MESH':
            o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
    return {'objetos': len(escena.objects), 'mallas': len(bpy.data.meshes),
            'materiales': len(bpy.data.materials), 'triangulos': tris}


def exportar_glb(ruta, coleccion='VAGON'):
    """Exporta solo la colección indicada a .glb (+Y arriba, modificadores aplicados, sin Draco)."""
    capa = bpy.context.view_layer.layer_collection.children[coleccion]
    bpy.context.view_layer.active_layer_collection = capa
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_active_collection=True,
                              use_active_collection_with_nested=True, export_apply=True, export_yup=True,
                              export_draco_mesh_compression_enable=False, export_lights=False,
                              export_cameras=False, export_extras=False)
    return os.path.getsize(ruta)


if __name__ == '__main__':
    print(preparar())
    carpeta = os.path.dirname(RUTA_JSON)
    print('vagon_blender.glb', exportar_glb(os.path.join(carpeta, 'vagon_blender.glb'), 'VAGON'), 'bytes')
    print('modulos_blender.glb', exportar_glb(os.path.join(carpeta, 'modulos_blender.glb'), 'MODULOS'), 'bytes')
