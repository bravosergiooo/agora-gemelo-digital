"""ÁGORA · Monta la exposición de 13 contenidos sobre los pedestales de vagon_agora.blend.

Qué hace (se puede ejecutar las veces que haga falta: cada vez borra el montaje anterior y lo rehace):
  1. Lee la carpeta piezas_crudas/ (junto al .blend). Cada archivo se llama como su pieza:
       MOD_01.glb, MOD_09.fbx, MOD_14_galeon.glb, MOD_01_apoyo.obj...   (formatos: .glb .gltf .fbx .obj)
     - Si el archivo existe: lo importa, aplica sus transformaciones, lo une en una malla, lo apoya en
       Z = 0, lo escala para que quepa en la medida de su maqueta, le pone un Decimate si pasa de 40.000
       caras, limpia los materiales duplicados (.001, .002) y deja todos en Principled BSDF.
     - Si no existe: crea una caja provisional translúcida con la medida exacta y una etiqueta.
  2. Coloca cada pieza centrada sobre sus pedestales, a su altura, girada como el pedestal.
     Los pedestales se buscan por su posición en planta (no por el número), así que sigue funcionando
     aunque preparar_vagon.py los vuelva a numerar.
  3. Agrupa cada contenido bajo un vacío MOD_xx_Nombre en la colección MODULOS (la web detecta «MOD_xx»).
  4. preparar_materiales_y_luces(): materiales para Cycles/Eevee y, en la colección RENDER (no se exporta),
     un foco LUZ_EXPO_xx sobre cada contenido y una cámara por contenido más dos generales.
  5. Exporta VAGON + MODULOS a vagon_export.glb y escribe en la consola el comando para la web.

Uso: abrir vagon_agora.blend > Scripting > abrir este archivo > Ejecutar. Necesita preparar_vagon.py en la
misma carpeta que el .blend (de ahí saca materiales y la exportación) o en la misma carpeta que este script.
No guarda el .blend: revisad el resultado y guardad vosotros (Ctrl+S).

Colecciones (se mantienen las que ya usa todo el camino Fusion → Blender → web):
  VAGON    carcasa, suelo, techo, CRISTAL_VENTANA, LUZ_TECHO_*, LUZ_FOCO_01..08, LUZ_PERIMETRO_*  → .glb
  MODULOS  pedestales, asientos, MOD_08_Gachapon y los 13 contenidos MOD_xx_...                   → .glb
  RENDER   luces de área de las 24 zonas, focos LUZ_EXPO_xx y cámaras                           (no va al .glb)
  ETIQUETAS  textos de las cajas provisionales                                                  (no va al .glb)
"""
import bpy, bmesh, os, re, math
from mathutils import Vector, Matrix

# ------------------------------------------------------------------ configuración
CARPETA = bpy.path.abspath('//') or os.path.join(os.path.expanduser('~'), 'Documents', 'AGORA_export')
RUTA_MODELOS = os.path.join(CARPETA, 'piezas_crudas')
EXPORTAR = True                      # False: solo monta, no escribe vagon_export.glb
RUTA_GLB = os.path.join(CARPETA, 'vagon_export.glb')
MAX_CARAS_PIEZA = 40000              # Decimate automático por encima de esto
PRESUPUESTO_TRIS = 150000            # triángulos de todo el .glb (vagón + módulos)
TEX_MAX = 1024                       # lado máximo de las texturas (px)
EXTENSIONES = ('.glb', '.gltf', '.fbx', '.obj')
APOYO = (300, 150, 40)               # cartela táctil provisional (mm)
PASAMANOS_ALUMINIO = True            # True: pasamanos en aluminio cepillado (en Fusion venían en latón)

# Pedestales de vagon_agora.blend: número → centro en planta (m). Pares 002–050: completos (495 × 495, a 45°);
# 051–061: triangulares contra la pared.
PEDESTALES = {
    2: (8.4, 1.05), 4: (8.05, 0.7), 6: (7.7, 0.35), 8: (1.4, 0.35), 10: (8.4, 0.35), 12: (8.75, 0.7),
    14: (9.1, 1.05), 16: (8.05, 0.0), 18: (4.55, -0.7), 20: (4.9, -1.05), 22: (4.2, -1.05), 24: (-7.7, 1.05),
    26: (-7.35, 0.7), 28: (-7.0, 1.05), 30: (-0.7, -1.05), 32: (-1.4, -1.05), 34: (-2.1, -1.05),
    36: (-2.8, -1.05), 38: (-3.5, -1.05), 40: (-4.55, 0.0), 42: (-4.9, 0.35), 44: (-4.2, 0.35),
    46: (-4.55, 0.7), 48: (1.05, 0.0), 50: (1.75, 0.0),
    51: (5.25, -1.225), 52: (4.55, -1.225), 53: (-7.35, 1.225), 54: (-6.65, 1.225), 55: (8.75, 1.225),
    56: (9.45, 1.225), 57: (-3.15, -1.225), 58: (-0.35, -1.225), 59: (-1.05, -1.225), 60: (-1.75, -1.225),
    61: (-2.45, -1.225),
}

# Exposición en orden de ruta (A Coruña → Vigo). Cada pieza:
#   parte: sufijo del objeto (MOD_01_TorreHercules_torre)   archivos: nombres a buscar en piezas_crudas (el primero que exista)
#   ped: pedestales (si son varios, se centra en su centroide)   tam: largo × ancho × alto de la maqueta (mm)
#   forma: caja provisional (caja, cilindro, botafumeiro, cartela)   giro: grados sobre el del pedestal (None = el del pedestal)
def P(parte, archivos, ped, tam, escala='', forma='caja', giro=None):
    return dict(parte=parte, archivos=archivos, ped=ped, tam=tam, escala=escala, forma=forma, giro=giro)

def apoyos(mod, peds):
    if len(peds) == 1: return [P('apoyo', [f'{mod}_apoyo'], peds, APOYO, 'apoyo', 'cartela')]
    return [P(f'apoyo{k}', [f'{mod}_apoyo{k}', f'{mod}_apoyo'], [p], APOYO, 'apoyo', 'cartela') for k, p in enumerate(peds, 1)]

EXPOSICION = [
    dict(id='MOD_01', nombre='TorreHercules', titulo='Torre de Hércules', piezas=[
        P('torre', ['MOD_01'], [26], (180, 180, 550), '1:100', 'cilindro'), *apoyos('MOD_01', [24, 53])]),
    dict(id='MOD_09', nombre='GaleriasMarina', titulo='Galerías de la Marina', piezas=[
        P('fachada', ['MOD_09'], [28], (400, 120, 220), '1:100'), *apoyos('MOD_09', [54])]),
    dict(id='MOD_02', nombre='CatedralSantiago', titulo='Catedral de Santiago', piezas=[
        P('catedral', ['MOD_02'], [40, 42, 44, 46], (650, 900, 490), '1:150')]),
    dict(id='MOD_10', nombre='Botafumeiro', titulo='Botafumeiro', piezas=[
        P('botafumeiro', ['MOD_10'], [38], (450, 150, 450), '1:5', 'botafumeiro'), *apoyos('MOD_10', [57])]),
    dict(id='MOD_03', nombre='Horreo', titulo='El hórreo', piezas=[
        P('horreo', ['MOD_03'], [36], (400, 80, 140), '1:25'), *apoyos('MOD_03', [61])]),
    dict(id='MOD_11', nombre='TorresOeste', titulo='Torres de Oeste', piezas=[
        P('torres', ['MOD_11'], [34], (400, 270, 100), '1:150'), *apoyos('MOD_11', [60])]),
    dict(id='MOD_04', nombre='BateasArousa', titulo='Las bateas de Arousa', piezas=[
        P('batea', ['MOD_04'], [32], (450, 330, 300), '1:60'), *apoyos('MOD_04', [59])]),
    dict(id='MOD_12', nombre='Dorna', titulo='La dorna', piezas=[
        P('dorna', ['MOD_12'], [30], (400, 110, 400), '1:15'), *apoyos('MOD_12', [58])]),
    dict(id='MOD_13', nombre='Petroglifos', titulo='Petroglifos de Campo Lameiro', piezas=[
        P('petroglifo', ['MOD_13'], [48], (400, 300, 60), '1:10')]),
    dict(id='MOD_05', nombre='Cruceiros', titulo='Cruceiros de piedra', piezas=[
        P('cruceiro1', ['MOD_05_cruceiro1', 'MOD_05'], [8], (100, 100, 420), '1:12'),
        P('cruceiro2', ['MOD_05_cruceiro2', 'MOD_05'], [50], (100, 100, 420), '1:12')]),
    dict(id='MOD_14', nombre='Rande', titulo='Rande: puente y galeones', piezas=[
        P('puente', ['MOD_14_puente', 'MOD_14'], [22, 20], (400, 200, 60), '1:4000', giro=0),
        P('galeon', ['MOD_14_galeon'], [18], (400, 120, 350), '1:100'), *apoyos('MOD_14', [52, 51])]),
    dict(id='MOD_06', nombre='IslasCies', titulo='Islas Cíes', piezas=[
        P('cies', ['MOD_06'], [4, 6, 10, 16], (800, 250, 50), '1:8000')]),
    dict(id='MOD_07', nombre='Gaita', titulo='La gaita gallega', piezas=[
        P('gaita', ['MOD_07'], [2, 12, 14], (450, 250, 250), '1:2'),
        P('despiece1', ['MOD_07_despiece1', 'MOD_07_despiece'], [55], (350, 60, 60), '1:1', giro=0),
        P('despiece2', ['MOD_07_despiece2', 'MOD_07_despiece'], [56], (350, 60, 60), '1:1', giro=0)]),
]


# ------------------------------------------------------------------ utilidades
def cargar_preparar():
    """Reutiliza preparar_vagon.py (materiales, srgb, exportar_glb) en vez de duplicarlo."""
    sitios = [CARPETA]
    try: sitios.insert(0, os.path.dirname(os.path.abspath(__file__)))
    except NameError: pass
    for d in sitios:
        ruta = os.path.join(d, 'preparar_vagon.py')
        if os.path.exists(ruta):
            ns = {'__name__': 'agora_preparar'}
            exec(compile(open(ruta, encoding='utf-8').read(), ruta, 'exec'), ns)
            return ns
    raise FileNotFoundError('No encuentro preparar_vagon.py junto al .blend ni junto a este script')


def coleccion(nombre, excluir_render=False):
    c = bpy.data.collections.get(nombre) or bpy.data.collections.new(nombre)
    if c.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(c)
    if excluir_render: c.hide_render = True
    return c


def casco(puntos):
    """Envolvente convexa 2D (monotone chain)."""
    p = sorted(set((round(v.x, 4), round(v.y, 4)) for v in puntos))
    if len(p) < 3: return [Vector(q) for q in p]
    def cruz(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    inf, sup = [], []
    for q in p:
        while len(inf) >= 2 and cruz(inf[-2], inf[-1], q) <= 0: inf.pop()
        inf.append(q)
    for q in reversed(p):
        while len(sup) >= 2 and cruz(sup[-2], sup[-1], q) <= 0: sup.pop()
        sup.append(q)
    return [Vector(q) for q in inf[:-1] + sup[:-1]]


def area_centroide(poli):
    a, cx, cy = 0, 0, 0
    for i in range(len(poli)):
        p, q = poli[i], poli[(i + 1) % len(poli)]
        c = p.x * q.y - q.x * p.y
        a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c
    a /= 2
    return abs(a), Vector((cx / (6 * a), cy / (6 * a)))


def medir_pedestal(o):
    """Centro, cota superior, giro (rad) y si es triangular, a partir de la malla en planta."""
    M = o.matrix_world
    vs = [M @ v.co for v in o.data.vertices]
    top = max(v.z for v in vs)
    poli = casco([v.to_2d() for v in vs])
    area, centro = area_centroide(poli)
    mejor = (1e9, 0)
    for g in range(90):     # rectángulo mínimo que lo envuelve: da el giro del pedestal
        a = math.radians(g); c, s = math.cos(a), math.sin(a)
        xs = [p.x * c + p.y * s for p in poli]; ys = [-p.x * s + p.y * c for p in poli]
        r = (max(xs) - min(xs)) * (max(ys) - min(ys))
        if r < mejor[0] - 1e-6: mejor = (r, a)
    triangular = area / mejor[0] < 0.75
    giro = mejor[1]
    if triangular:          # se alinea con el lado más largo (el de la pared)
        lados = [(poli[(i + 1) % len(poli)] - poli[i]) for i in range(len(poli))]
        l = max(lados, key=lambda v: v.length)
        giro = math.atan2(l.y, l.x) % math.pi
    return dict(obj=o, centro=centro, top=top, giro=giro, triangular=triangular)


def buscar_pedestales():
    """{número: medida}. Busca cada pedestal por su posición (el más cercano entre los PEDESTAL_ altos)."""
    candidatos = []
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith('PEDESTAL_'):
            if max((o.matrix_world @ Vector(c)).z for c in o.bound_box) > 0.5:
                candidatos.append(medir_pedestal(o))
    res, avisos = {}, []
    for n, (x, y) in PEDESTALES.items():
        m = min(candidatos, key=lambda c: (c['centro'] - Vector((x, y))).length)
        if (m['centro'] - Vector((x, y))).length > 0.15:
            avisos.append(f'PEDESTAL_{n:03d}: no hay ninguno cerca de ({x}, {y}); se usa {m["obj"].name}')
        elif m['obj'].name != f'PEDESTAL_{n:03d}':
            avisos.append(f'PEDESTAL_{n:03d} ahora se llama {m["obj"].name} (se usa por su posición)')
        res[n] = m
    return res, avisos


def tris(o):
    me = o.data; me.calc_loop_triangles(); return len(me.loop_triangles)


def tris_evaluados(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); n = len(me.loop_triangles)
    o.evaluated_get(dg).to_mesh_clear(); return n


# ------------------------------------------------------------------ materiales
def material_provisional(mats_prep):
    m = bpy.data.materials.get('MAT_Provisional') or bpy.data.materials.new('MAT_Provisional')
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = mats_prep['srgb']('#7BA4DB')
    p.inputs['Roughness'].default_value = 0.6
    p.inputs['Alpha'].default_value = 0.35
    m.surface_render_method = 'BLENDED'
    m.diffuse_color = (0.2, 0.37, 0.7, 0.35)
    return m


def limpiar_materiales(o):
    """Duplicados .001/.002 → el original; todo material sin Principled BSDF pasa a Principled; texturas ≤ TEX_MAX."""
    for slot in o.material_slots:
        m = slot.material
        if not m: continue
        base = re.sub(r'\.\d{3}$', '', m.name)
        if base != m.name and bpy.data.materials.get(base):
            slot.material = m = bpy.data.materials[base]
        m.use_nodes = True
        nodos = m.node_tree.nodes
        if not any(n.type == 'BSDF_PRINCIPLED' for n in nodos):
            color = tuple(m.diffuse_color)
            nodos.clear()
            p = nodos.new('ShaderNodeBsdfPrincipled'); s = nodos.new('ShaderNodeOutputMaterial')
            s.location = (300, 0)
            m.node_tree.links.new(p.outputs['BSDF'], s.inputs['Surface'])
            p.inputs['Base Color'].default_value = color
        for n in nodos:
            img = getattr(n, 'image', None)
            if img and max(img.size) > TEX_MAX:
                f = TEX_MAX / max(img.size)
                img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
                try: img.pack()
                except RuntimeError: pass


# ------------------------------------------------------------------ piezas
def buscar_archivo(nombres):
    if not os.path.isdir(RUTA_MODELOS): return None
    archivos = {f.lower(): f for f in os.listdir(RUTA_MODELOS)}
    for n in nombres:
        for ext in EXTENSIONES:
            f = archivos.get((n + ext).lower())
            if f: return os.path.join(RUTA_MODELOS, f)
    return None


def importar(ruta, temporal):
    """Importa un archivo y devuelve una malla nueva con todo unido (modificadores y transformaciones aplicados)."""
    capa = bpy.context.view_layer.layer_collection.children[temporal.name]
    bpy.context.view_layer.active_layer_collection = capa
    antes = set(bpy.data.objects)
    ext = os.path.splitext(ruta)[1].lower()
    if ext in ('.glb', '.gltf'): bpy.ops.import_scene.gltf(filepath=ruta)
    elif ext == '.fbx': bpy.ops.import_scene.fbx(filepath=ruta)
    else: bpy.ops.wm.obj_import(filepath=ruta)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new(); mats = []
    for o in nuevos:
        if o.type != 'MESH': continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.transform(o.matrix_world)
        indices = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            indices.append(mats.index(m))
        for p in me.polygons:      # índices de material en la lista común
            if indices: p.material_index = indices[p.material_index] if p.material_index < len(indices) else 0
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for o in nuevos: bpy.data.objects.remove(o, do_unlink=True)
    malla = bpy.data.meshes.new(os.path.basename(ruta))
    bm.to_mesh(malla); bm.free()
    for m in mats: malla.materials.append(m)
    return malla


def normalizar(malla, tam_mm):
    """Base en Z = 0, centrada en X/Y, lado largo en X y escala uniforme para caber en tam (mm). Devuelve la escala."""
    L, A, H = (t / 1000 for t in tam_mm)
    vs = [v.co for v in malla.vertices]
    if not vs: return 1
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    d = mx - mn
    malla.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    if (d.y > d.x) != (A > L):  # el lado largo de la pieza va donde el lado largo de la maqueta
        malla.transform(Matrix.Rotation(math.pi / 2, 4, 'Z')); d.x, d.y = d.y, d.x
    s = min(L / max(d.x, 1e-6), A / max(d.y, 1e-6), H / max(d.z, 1e-6))
    malla.transform(Matrix.Scale(s, 4))
    malla.update()
    return s


def caja_provisional(nombre, forma, tam_mm, mat):
    """Volumen provisional con la medida exacta. El botafumeiro sale en dos partes: arco y incensario."""
    L, A, H = (t / 1000 for t in tam_mm)
    def bm_caja(bm, cx, cy, cz, sx, sy, sz):
        r = bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=r['verts'])
        bmesh.ops.translate(bm, vec=(cx, cy, cz + sz / 2), verts=r['verts'])
    def bm_cil(bm, cx, cy, cz, rad, alto, seg=24):
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rad, radius2=rad, depth=alto)
        bmesh.ops.translate(bm, vec=(cx, cy, cz + alto / 2), verts=r['verts'])
    def malla(n, fn):
        bm = bmesh.new(); fn(bm); me = bpy.data.meshes.new(n); bm.to_mesh(me); bm.free()
        me.materials.append(mat); return me
    if forma == 'cilindro':
        return [('', malla(nombre, lambda bm: bm_cil(bm, 0, 0, 0, L / 2, H)))]
    if forma == 'botafumeiro':
        e = 0.02
        def arco(bm):
            bm_caja(bm, 0, 0, 0, L, A, 0.015)                                    # peana
            for x in (-L / 2 + e / 2, L / 2 - e / 2): bm_caja(bm, x, 0, 0.015, e, e, H - 0.015 - e)
            bm_caja(bm, 0, 0, H - e, L, e, e)                                    # travesaño
        def incensario(bm):
            alto = 0.30 * H / 0.45
            bm_cil(bm, 0, 0, 0.04, 0.06 * H / 0.45, alto * 0.45)                 # cuerpo del incensario
            bm_cil(bm, 0, 0, 0.04 + alto * 0.45, 0.003, H - e - 0.04 - alto * 0.45, 6)   # cuerda hasta el arco
        return [('arco', malla(nombre + '_arco', arco)), ('incensario', malla(nombre + '_incensario', incensario))]
    return [('', malla(nombre, lambda bm: bm_caja(bm, 0, 0, 0, L, A, H)))]


def etiqueta(texto, M, col):
    cu = bpy.data.curves.new('ETQ', 'FONT'); cu.body = texto; cu.size = 0.045; cu.align_x = 'CENTER'
    o = bpy.data.objects.new('ETQ_' + texto.split()[0], cu); col.objects.link(o)
    o.matrix_world = M; o.hide_render = True
    return o


# ------------------------------------------------------------------ montaje
def borrar_montaje():
    ids = {e['id'] for e in EXPOSICION}
    borrar = set()
    for o in bpy.data.objects:
        m = re.match(r'MOD_(\d+)', o.name)
        if (m and f'MOD_{m.group(1)}' in ids) or o.name.startswith(('LUZ_EXPO_', 'CAM_EXPO', 'CAM_MOD_', 'ETQ_')):
            borrar.add(o); borrar.update(o.children_recursive)
    for o in borrar: bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):      # mallas de montajes anteriores (si no, los nombres nuevos salen con .001)
        m = re.match(r'MOD_(\d+)', me.name)
        if m and f'MOD_{m.group(1)}' in ids: bpy.data.meshes.remove(me)
    for bloque in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for x in list(bloque):
            if x.users == 0: bloque.remove(x)


def montar():
    prep = cargar_preparar()
    if 'MODULOS' not in bpy.data.collections or 'VAGON' not in bpy.data.collections:
        raise RuntimeError('Abre antes vagon_agora.blend (hacen falta las colecciones VAGON y MODULOS)')
    escena = bpy.context.scene
    escena.unit_settings.system = 'METRIC'; escena.unit_settings.scale_length = 1; escena.unit_settings.length_unit = 'MILLIMETERS'
    borrar_montaje()
    MODULOS = coleccion('MODULOS'); ETIQ = coleccion('ETIQUETAS', True)
    temporal = coleccion('_IMPORTACION')
    ped, avisos = buscar_pedestales()
    mat_prov = material_provisional(prep)
    cache = {}                  # ruta → malla ya importada (MOD_05 usa el mismo cruceiro dos veces)
    informe, importadas = [], []

    for e in EXPOSICION:
        nombre = f"{e['id']}_{e['nombre']}"
        objs = []
        for p in e['piezas']:
            meds = [ped[n] for n in p['ped']]
            centro = sum((m['centro'] for m in meds), Vector((0, 0))) / len(meds)
            top = max(m['top'] for m in meds)
            giro = meds[0]['giro'] if p['giro'] is None else math.radians(p['giro'])
            M = Matrix.Translation((centro.x, centro.y, top)) @ Matrix.Rotation(giro, 4, 'Z')
            nom = f"{nombre}_{p['parte']}"
            ruta = buscar_archivo(p['archivos'])
            if ruta:
                if ruta not in cache:
                    cache[ruta] = importar(ruta, temporal)
                    esc = normalizar(cache[ruta], p['tam'])
                    informe.append(f'  {nom}: {os.path.basename(ruta)} (escala ×{esc:.4g})')
                me = cache[ruta].copy() if any(o.data == cache[ruta] for o in objs) else cache[ruta]
                me.name = nom
                o = bpy.data.objects.new(nom, me); MODULOS.objects.link(o); o.matrix_world = M
                limpiar_materiales(o)
                caras = len(me.polygons)
                if caras > MAX_CARAS_PIEZA:
                    d = o.modifiers.new('Decimate', 'DECIMATE'); d.ratio = MAX_CARAS_PIEZA / caras
                    informe.append(f'    {caras} caras → Decimate {d.ratio:.2f}')
                importadas.append(o); objs.append(o)
            else:
                for sufijo, me in caja_provisional(nom, p['forma'], p['tam'], mat_prov):
                    o = bpy.data.objects.new(nom + (f'_{sufijo}' if sufijo else ''), me); MODULOS.objects.link(o); o.matrix_world = M
                    o['provisional'] = True; o.show_name = sufijo != 'incensario'
                    objs.append(o)
                L, A, H = p['tam']
                etiqueta(f"{e['id']} {p['parte']}\n{L}×{A}×{H} mm {p['escala']}".strip(),
                         M @ Matrix.Translation((0, 0, H / 1000 + 0.04)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), ETIQ)
                informe.append(f"  {nom}: caja provisional {L}×{A}×{H} mm (falta {p['archivos'][0]}.glb/.fbx/.obj)")
        # Vacío raíz del contenido, en el centro de sus piezas, a ras de suelo (la web lo detecta por «MOD_xx»)
        c = sum((o.matrix_world.translation for o in objs), Vector()) / len(objs); c.z = 0
        raiz = bpy.data.objects.new(nombre, None); MODULOS.objects.link(raiz)
        raiz.location = c; raiz.empty_display_type = 'PLAIN_AXES'; raiz.empty_display_size = 0.15
        raiz['titulo'] = e['titulo']
        bpy.context.view_layer.update()
        for o in objs:
            Mw = o.matrix_world.copy(); o.parent = raiz; o.matrix_world = Mw
        e['raiz'] = raiz

    # Mallas importadas que nadie usa (por si una pieza se importó y luego no se colocó)
    for me in cache.values():
        if me.users == 0: bpy.data.meshes.remove(me)
    bpy.data.collections.remove(temporal)

    # Presupuesto: si el total pasa de PRESUPUESTO_TRIS, se diezman más las piezas importadas
    bpy.context.view_layer.update()
    resto = sum(tris(o) for c in ('VAGON', 'MODULOS') for o in bpy.data.collections[c].all_objects
                if o.type == 'MESH' and o not in importadas)
    piezas = sum(tris_evaluados(o) for o in importadas)
    if importadas and resto + piezas > PRESUPUESTO_TRIS:
        f = max(0.05, (PRESUPUESTO_TRIS - resto) / piezas)
        for o in importadas:
            d = o.modifiers.get('Decimate') or o.modifiers.new('Decimate', 'DECIMATE')
            d.ratio = max(0.02, (d.ratio if d.ratio < 1 else 1) * f)
        bpy.context.view_layer.update()
        piezas = sum(tris_evaluados(o) for o in importadas)
        informe.append(f'  Presupuesto: piezas reducidas ×{f:.2f} para no pasar de {PRESUPUESTO_TRIS} triángulos')
    total = resto + piezas
    return dict(informe=informe, avisos=avisos, total_tris=total, importadas=len(importadas))


# ------------------------------------------------------------------ materiales y luces para renders
def preparar_materiales_y_luces():
    """Ajusta los materiales para Cycles/Eevee (siguen exportando bien a glTF) y crea, en RENDER, un foco por
    contenido y las cámaras. Los vacíos LUZ_FOCO_01..08 de la web no se tocan (la web usa como mucho 8 focos)."""
    prep = cargar_preparar()
    mats = prep['crear_materiales']()      # los MAT_ de siempre (si existen, se reutilizan)
    def ajusta(nombre, **v):
        m = mats.get(nombre) or bpy.data.materials.get(nombre)
        if not m: return
        p = m.node_tree.nodes.get('Principled BSDF')
        for k, x in v.items():
            if k in p.inputs: p.inputs[k].default_value = x
    ajusta('MAT_Castano', Roughness=0.55)                         # madera de castaño (estrato ≤ 1,05 m)
    ajusta('MAT_Crema', Roughness=0.75)                           # blanco roto (> 1,05 m)
    ajusta('MAT_Aluminio', Metallic=1.0, Roughness=0.32, Anisotropic=0.6)   # aluminio cepillado
    ajusta('MAT_Vidrio', Roughness=0.02, IOR=1.5, **{'Transmission Weight': 1.0})
    for n in ('PASAMANOS_METAL', 'RAILES_LUZ_48V'):
        o = bpy.data.objects.get(n)
        if o and (n == 'RAILES_LUZ_48V' or PASAMANOS_ALUMINIO):
            for s in o.material_slots: s.material = mats['MAT_Aluminio']
    for o in bpy.data.objects:   # vitrinas (si las hay) en vidrio
        if o.type == 'MESH' and re.search(r'VITRINA', o.name, re.I):
            for s in o.material_slots: s.material = mats['MAT_Vidrio']
    faltan = [n for n in ('LUZ_FOCO_01', 'LUZ_TECHO', 'CRISTAL_VENTANA', 'LUZ_ZOCALO')
              if not any(o.name.startswith(n) for o in bpy.data.objects)]

    render = coleccion('RENDER')
    for o in list(render.objects):
        if o.name.startswith(('LUZ_EXPO_', 'CAM_EXPO', 'CAM_MOD_')): bpy.data.objects.remove(o, do_unlink=True)
    for k, e in enumerate(EXPOSICION, 1):
        raiz = e.get('raiz') or bpy.data.objects.get(f"{e['id']}_{e['nombre']}")
        if not raiz: continue
        hijos = [o for o in raiz.children_recursive if o.type == 'MESH']
        pts = [o.matrix_world @ Vector(c) for o in hijos for c in o.bound_box]
        c = sum(pts, Vector()) / len(pts); alto = max(p.z for p in pts)
        ld = bpy.data.lights.new(f'LUZ_EXPO_{k:02d}', 'SPOT')
        ld.energy = 60; ld.spot_size = math.radians(40); ld.spot_blend = 0.5; ld.color = (1.0, 0.85, 0.68)  # ~3000 K
        ld.shadow_soft_size = 0.05
        luz = bpy.data.objects.new(f'LUZ_EXPO_{k:02d}', ld); render.objects.link(luz)
        luz.location = (c.x, c.y, 2.55)                            # bajo el tamiz, mirando hacia abajo
        luz['contenido'] = e['id']
        cd = bpy.data.cameras.new(f'CAM_MOD_{e["id"][4:]}'); cd.lens = 35
        cam = bpy.data.objects.new(f'CAM_MOD_{e["id"][4:]}', cd); render.objects.link(cam)
        lado = -1 if c.y > 0 else 1                                # la cámara mira desde el pasillo
        cam.location = (c.x - 0.9, c.y + lado * 1.3, 1.55)
        objetivo = Vector((c.x, c.y, (alto + 1.05) / 2))
        cam.rotation_euler = (objetivo - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for nombre, pos, obj, lente in (('CAM_EXPO_PASILLO', (-11.2, 0, 1.6), (0, 0, 1.3), 18),
                                    ('CAM_EXPO_PLANTA', (0, 0, 14), (0, 0, 0), 24)):
        cd = bpy.data.cameras.new(nombre); cd.lens = lente
        cam = bpy.data.objects.new(nombre, cd); render.objects.link(cam); cam.location = pos
        cam.rotation_euler = (Vector(obj) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        if nombre == 'CAM_EXPO_PLANTA': cd.type = 'ORTHO'; cd.ortho_scale = 25
    bpy.context.scene.camera = bpy.data.objects['CAM_EXPO_PASILLO']
    return faltan


# ------------------------------------------------------------------ todo junto
def ejecutar(exportar=EXPORTAR):
    r = montar()
    faltan = preparar_materiales_y_luces()
    print('\n=== ÁGORA · exposición montada ===')
    print('\n'.join(r['informe']))
    for a in r['avisos']: print('  AVISO:', a)
    if faltan: print('  AVISO: no hay en la escena', ', '.join(faltan))
    print(f"  Triángulos del .glb (vagón + módulos): {r['total_tris']:,}".replace(',', '.'))
    if exportar:
        prep = cargar_preparar()
        tam = prep['exportar_glb'](RUTA_GLB, ['VAGON', 'MODULOS'])
        print(f'  Exportado {RUTA_GLB} ({tam / 1e6:.1f} MB)')
        print('\nPara la web (meshopt, mantiene los nombres MOD_ / LUZ_). Desde la carpeta del repositorio:')
        print(f'  cd codigo && npm run glb -- "{RUTA_GLB}" ../web/modelos/vagon.glb')
        print('  (no uséis «gltf-transform optimize» a secas: junta mallas y borra los nombres que lee la web)')
    print('No se ha guardado el .blend: revisa y guarda con Ctrl+S.')
    return r


if __name__ in ('__main__', 'agora'):
    ejecutar()
