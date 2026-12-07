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
  - Crea LUZ_TECHO_ZONA_01..24 (luz ambiental por zonas).
  - Colección VAGON (va a vagon.glb) y colección MODULOS (muebles y gachapón, aparte).

Uso: en Blender > Scripting, abrir este archivo, revisar RUTA_JSON y Ejecutar. OJO: borra la
escena abierta. Deja vagon_blender.glb (colección VAGON) y modulos_blender.glb (colección MODULOS)
junto al JSON. Después, para la web:  cd codigo && npm run glb -- <vagon_blender.glb> ../web/modelos/vagon.glb
(no uséis «gltf-transform optimize» a secas: junta mallas y borra los nombres que lee la web).
"""
import bpy, bmesh, json, os, re, math
from mathutils.bvhtree import BVHTree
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
    'MAT_LuzZona':      ('#FFF3E4', 0.0, 0.90, ('#FFD9A8', 3.0), 1),
    'MAT_Marco':        ('#4A3F3A', 0.6, 0.45, None, 1),     # aluminio anodizado bronce
    'MAT_Vidrio':       ('#DDE8EE', 0.0, 0.05, None, 0.2),   # la web lo cambia por su vidrio (CRISTAL_VENTANA)
    'MAT_Puerta':       ('#C9CDD1', 0.0, 0.60, None, 1),     # hojas de las puertas laterales
    'MAT_PasilloLuz':   ('#FFFFFF', 0.0, 0.90, ('#FFFFFF', 2.5), 1),   # pasillo luminoso tras los testeros
}
# Luz ambiental sobre el tamiz: 2 hileras × 12 zonas (como un teclado RGB de 24 zonas).
# Zona 01..12 = hilera izquierda (y < 0 en Blender, +Z en la web) de -X a +X; 13..24 = hilera derecha.
ZONAS_POR_HILERA = 12
ZONA_Y = 0.55          # distancia del eje a cada hilera (m)
ZONA_Z = 2.95          # altura de los planos (tamiz arriba a 2,60; techo a 3,13 en y = 0,55)
ZONA_X = 11.4          # de -ZONA_X a +ZONA_X
ZONA_TAM = (1.70, 0.80)
MARCO_ANCHO = 0.03    # cerco que forra el canto del hueco (m)
MARCO_TAPA = 0.05     # tapajuntas sobre la cara interior
MARCO_RESALTE = 0.02  # lo que sobresale hacia dentro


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
    if c.startswith('Baldosa'):                 return ('SUELO_BALDOSA', 'MAT_Suelo', 'instancia')
    if c.startswith(('Pedestal', 'Asiento')):
        # Cada configuración (0, 1, 2 esquinas, triangular) es una malla propia; alto: pedestal 1.050, asiento 495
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


def malla_unida(nombre, partes, mats_lista, mat_de_cara=None, con_normales=True):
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
    if con_normales:
        me.normals_split_custom_set_from_vertices([tuple(x) for x in normales])
    me.update()
    return me


def pintar_carcasa(me):
    """Corta la carcasa por el plano z = COTA y pinta cada cara: 0 castaño (dentro, abajo),
    1 crema (dentro, arriba), 2 exterior. Una cara es interior si justo delante de ella hay techo
    encima y suelo debajo (dentro del vagón); delante de una cara exterior, uno de los dos falta."""
    bm = bmesh.new(); bm.from_mesh(me)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, COTA), plane_no=(0, 0, 1))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    arbol = BVHTree.FromBMesh(bm)
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        if c.z < -0.15:                       # bajos del vagón: siempre exterior
            f.material_index = 2; continue
        q = c + n * 0.01                      # punto justo delante de la cara
        arriba = arbol.ray_cast(q, Vector((0, 0, 1)), 10)[0] is not None
        abajo = arbol.ray_cast(q, Vector((0, 0, -1)), 10)[0] is not None
        # Dentro del vagón hay techo encima y suelo debajo. Los cantos de los huecos de puertas y
        # ventanas no siempre: esos se reconocen porque ven el canto de enfrente a menos de 1,5 m.
        cerca = arbol.ray_cast(q, n, 1.5)[0] is not None
        interior = (arriba and abajo) or cerca
        f.material_index = (0 if c.z < COTA else 1) if interior else 2
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(30))
    me.update()


# ------------------------------------------------------------------ huecos, marcos y cristales
def _huecos_en(arbol, eje, signo, us, zs, paso):
    """Rejilla de rayos desde el interior hacia una pared: celdas por las que el rayo sale fuera.
    Devuelve las cajas (u0, u1, z0, z1) de cada grupo conectado de celdas."""
    libre = set()
    for i, u in enumerate(us):
        for j, z in enumerate(zs):
            if eje == 'y':
                o, d = Vector((u, 0, z)), Vector((0, signo, 0))
            else:
                o, d = Vector((signo * 10.0, u, z)), Vector((signo, 0, 0))
            if arbol.ray_cast(o, d, 4)[0] is None:
                libre.add((i, j))
    cajas, vistos = [], set()
    for c in libre:
        if c in vistos: continue
        pila, grupo = [c], []
        vistos.add(c)
        while pila:
            i, j = pila.pop(); grupo.append((i, j))
            for v in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if v in libre and v not in vistos: vistos.add(v); pila.append(v)
        if len(grupo) < 20: continue
        ii = [g[0] for g in grupo]; jj = [g[1] for g in grupo]
        if min(ii) == 0 or max(ii) == len(us) - 1: continue      # se sale por el extremo: no es un hueco
        cajas.append((us[min(ii)] - paso / 2, us[max(ii)] + paso / 2, zs[min(jj)] - paso / 2, zs[max(jj)] + paso / 2))
    return cajas


def _caja_local(bm, M, a0, a1, b0, b1, c0, c1):
    """Caja en coordenadas locales (u, v, w) transformada por M."""
    vs = [bm.verts.new(M @ Vector((a, b, c))) for a in (a0, a1) for b in (b0, b1) for c in (c0, c1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        bm.faces.new([vs[k] for k in f])


def buscar_huecos(carcasa, paso=0.02):
    """Huecos de la carcasa (ventanas, puertas laterales y de testero) con su marco local:
    [{eje, s, M, ancho, largo, t, puerta}]. M lleva U a lo ancho, V hacia arriba y W hacia dentro del vagón;
    el origen está en la cara interior, abajo y en el centro del hueco. t: grosor de la pared."""
    arbol = BVHTree.FromObject(carcasa, bpy.context.evaluated_depsgraph_get())
    zs = [k * paso for k in range(1, int(2.6 / paso))]
    cajas = []
    for s in (1, -1):   # paredes laterales
        xs = [-11.98 + k * paso for k in range(int(23.96 / paso))]
        for c in _huecos_en(arbol, 'y', s, xs, zs, paso): cajas.append(('y', s, c))
    for s in (1, -1):   # testeros
        ys = [-1.3 + k * paso for k in range(int(2.6 / paso))]
        for c in _huecos_en(arbol, 'x', s, ys, zs, paso): cajas.append(('x', s, c))
    huecos = []
    for eje, s, (u0, u1, z0, z1) in cajas:
        uc = (u0 + u1) / 2
        def cara_interior(z):   # punto de la cara interior de la pared junto al hueco, a la altura z
            o = Vector((uc, 0, z)) if eje == 'y' else Vector((s * 10.0, uc, z))
            for du in (-(u1 - u0) / 2 - 0.08, (u1 - u0) / 2 + 0.08):
                oo = o + (Vector((du, 0, 0)) if eje == 'y' else Vector((0, du, 0)))
                d = Vector((0, s, 0)) if eje == 'y' else Vector((s, 0, 0))
                p, *_ = arbol.ray_cast(oo, d, 4)
                if p is not None:
                    q, *_ = arbol.ray_cast(p + d * 0.003, d, 1)
                    return p - (Vector((du, 0, 0)) if eje == 'y' else Vector((0, du, 0))), ((q - p).length if q else 0.1)
            return None, 0.1
        pb, t = cara_interior(max(z0 + 0.02, 0.05))
        pt, _ = cara_interior(z1 - 0.02)
        if pb is None or pt is None: continue
        U = Vector((1, 0, 0)) if eje == 'y' else Vector((0, 1, 0))
        V = (pt - pb).normalized()
        W = U.cross(V).normalized()
        afuera = Vector((0, s, 0)) if eje == 'y' else Vector((s, 0, 0))
        if W.dot(afuera) > 0: W = -W                         # W apunta hacia dentro del vagón
        M = Matrix((U, V, W)).transposed().to_4x4(); M.translation = pb - V * 0.02
        huecos.append(dict(eje=eje, s=s, M=M, ancho=u1 - u0, largo=(pt - pb).length + 0.04, t=t, puerta=z0 < 0.3))
    return huecos


def marcos_y_cristales(carcasa, col, mats, nuevo, paso=0.02, huecos=None):
    """Crea MARCOS_HUECOS (un cerco en cada hueco) y CRISTAL_VENTANA (un vidrio en cada ventana)."""
    huecos = huecos if huecos is not None else buscar_huecos(carcasa, paso)
    bm_m, bm_c = bmesh.new(), bmesh.new()
    n_v = n_p = 0
    for h in huecos:
        M, ancho, largo, t, puerta = h['M'], h['ancho'], h['largo'], h['t'], h['puerta']
        a0, a1 = -ancho / 2, ancho / 2
        e, tp, r = MARCO_ANCHO, MARCO_TAPA, MARCO_RESALTE
        # cerco (forra el canto) + tapajuntas (cara interior); las puertas no llevan travesaño abajo
        for (w0, w1, ext) in ((-t + 0.002, 0.0, 0.0), (0.0, r, tp)):
            _caja_local(bm_m, M, a0 - ext, a0 + e, 0 if puerta else -ext, largo + ext, w0, w1)
            _caja_local(bm_m, M, a1 - e, a1 + ext, 0 if puerta else -ext, largo + ext, w0, w1)
            _caja_local(bm_m, M, a0 + e, a1 - e, largo - e, largo + ext, w0, w1)
            if not puerta: _caja_local(bm_m, M, a0 + e, a1 - e, -ext, e, w0, w1)
        if puerta:
            n_p += 1
        else:
            _caja_local(bm_c, M, a0 + e, a1 - e, e, largo - e, -t / 2 - 0.005, -t / 2 + 0.005)
            n_v += 1
    for nombre, bm, mat in (('MARCOS_HUECOS', bm_m, 'MAT_Marco'), ('CRISTAL_VENTANA', bm_c, 'MAT_Vidrio')):
        me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
        me.materials.append(mats[mat])
        nuevo(nombre, me, col)
    return {'ventanas': n_v, 'puertas': n_p}


def puertas_y_pasillos(carcasa, col, mats, nuevo, huecos=None):
    """Puertas laterales: dos hojas correderas cerradas con su ventanilla (PUERTAS_LATERALES; el vidrio va a
    CRISTAL_PUERTA para que la web lo trate como ventana). Puertas de testero: abiertas, con un pasillo blanco
    muy luminoso detrás (PASILLO_CONTINUA_01/02) que da a entender que el tren sigue; no se puede entrar."""
    huecos = huecos if huecos is not None else buscar_huecos(carcasa)
    for n in ('PUERTAS_LATERALES', 'CRISTAL_PUERTA', 'PASILLO_CONTINUA_01', 'PASILLO_CONTINUA_02'):
        o = bpy.data.objects.get(n)
        if o: bpy.data.objects.remove(o, do_unlink=True)
    bm_p, bm_v = bmesh.new(), bmesh.new()
    n_p = n_t = 0
    for h in huecos:
        if not h['puerta']: continue
        M, ancho, largo, t = h['M'], h['ancho'], h['largo'], h['t']
        a0, a1, e = -ancho / 2 + MARCO_ANCHO, ancho / 2 - MARCO_ANCHO, MARCO_ANCHO
        if h['eje'] == 'y':
            w0, w1 = -t / 2 - 0.02, -t / 2 + 0.02          # hojas en el plano medio de la pared
            mitad, junta = 0.0, 0.004
            for (b0, b1) in ((a0, mitad - junta), (mitad + junta, a1)):
                v0, v1 = 0.0, largo - e                       # ventanilla: de 1,05 m a 25 cm del techo del hueco
                c0, c1, d0, d1 = b0 + 0.09, b1 - 0.09, 1.05, v1 - 0.25
                _caja_local(bm_p, M, b0, b1, v0, d0, w0, w1)          # abajo
                _caja_local(bm_p, M, b0, b1, d1, v1, w0, w1)          # arriba
                _caja_local(bm_p, M, b0, c0, d0, d1, w0, w1)          # lados de la ventanilla
                _caja_local(bm_p, M, c1, b1, d0, d1, w0, w1)
                _caja_local(bm_v, M, c0, c1, d0, d1, -t / 2 - 0.004, -t / 2 + 0.004)
            n_p += 1
        else:
            # pasillo: caja abierta hacia el vagón, de 4 m, un poco más ancha y alta que el hueco, caras hacia dentro
            n_t += 1
            bm = bmesh.new()
            L, x0, x1, y0, y1 = 4.0, a0 - 0.25, a1 + 0.25, 0.0, largo + 0.3
            w_in, w_out = -t, -t - L
            vs = {}
            for a in (x0, x1):
                for b in (y0, y1):
                    for c in (w_in, w_out): vs[(a, b, c)] = bm.verts.new(M @ Vector((a, b, c)))
            V = lambda a, b, c: vs[(a, b, c)]
            for cara in ((V(x0, y0, w_in), V(x1, y0, w_in), V(x1, y0, w_out), V(x0, y0, w_out)),      # suelo
                         (V(x0, y1, w_out), V(x1, y1, w_out), V(x1, y1, w_in), V(x0, y1, w_in)),      # techo
                         (V(x0, y0, w_out), V(x0, y1, w_out), V(x0, y1, w_in), V(x0, y0, w_in)),      # pared
                         (V(x1, y0, w_in), V(x1, y1, w_in), V(x1, y1, w_out), V(x1, y0, w_out)),      # pared
                         (V(x1, y0, w_out), V(x1, y1, w_out), V(x0, y1, w_out), V(x0, y0, w_out))):   # fondo
                bm.faces.new(cara)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for f in bm.faces: f.normal_flip()                      # normales hacia dentro del pasillo
            me = bpy.data.meshes.new(f'PASILLO_CONTINUA_{n_t:02d}'); bm.to_mesh(me); bm.free()
            me.materials.append(mats['MAT_PasilloLuz'])
            nuevo(f'PASILLO_CONTINUA_{n_t:02d}', me, col)
    for nombre, bm, mat in (('PUERTAS_LATERALES', bm_p, 'MAT_Puerta'), ('CRISTAL_PUERTA', bm_v, 'MAT_Vidrio')):
        me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
        me.materials.append(mats[mat])
        nuevo(nombre, me, col)
    return {'puertas_laterales': n_p, 'pasillos': n_t}


# ------------------------------------------------------------------ luz ambiental por zonas
def zonas_techo(col, mats, nuevo):
    """24 planos emisivos LUZ_TECHO_ZONA_01..24 sobre el tamiz (van al .glb: la web los controla uno a uno)
    y, en la colección RENDER (no se exporta), una luz de área LUZ_ZONA_xx en cada uno para los renders.
    Cada plano lleva su propia malla en coordenadas del mundo para que el optimizador no los junte."""
    render = bpy.data.collections.get('RENDER') or bpy.data.collections.new('RENDER')
    if render.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(render)
    paso = 2 * ZONA_X / ZONAS_POR_HILERA
    w, h = ZONA_TAM
    k = 0
    for fila, y in enumerate((-ZONA_Y, ZONA_Y)):   # Blender -Y = +Z en la web (lado izquierdo)
        for c in range(ZONAS_POR_HILERA):
            k += 1
            x = -ZONA_X + paso * (c + 0.5)
            me = bpy.data.meshes.new(f'LUZ_TECHO_ZONA_{k:02d}')
            v = [(x - w / 2, y - h / 2, ZONA_Z), (x - w / 2, y + h / 2, ZONA_Z), (x + w / 2, y + h / 2, ZONA_Z), (x + w / 2, y - h / 2, ZONA_Z)]
            me.from_pydata(v, [], [(0, 1, 2, 3)])   # normal hacia abajo
            me.materials.append(mats['MAT_LuzZona'])
            o = nuevo(f'LUZ_TECHO_ZONA_{k:02d}', me, col)
            o['zona'] = k; o['fila'] = fila + 1; o['columna'] = c + 1
            ld = bpy.data.lights.new(f'LUZ_ZONA_{k:02d}', 'AREA')
            ld.shape = 'RECTANGLE'; ld.size, ld.size_y = w, h
            ld.energy = 120; ld.color = (1.0, 0.86, 0.70)
            luz = bpy.data.objects.new(f'LUZ_ZONA_{k:02d}', ld); render.objects.link(luz)
            luz.location = (x, y, ZONA_Z - 0.01)       # las luces de área miran hacia -Z
            luz['zona'] = k
    return k


def matriz(m):
    return Matrix([m[0:4], m[4:8], m[8:12], m[12:16]])


# ------------------------------------------------------------------ escena
def preparar(ruta=RUTA_JSON):
    D = json.load(open(ruta, encoding='utf-8'))
    M_, I_ = D['meshes'], D['instances']

    # Escena vacía
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for col in list(bpy.data.collections): bpy.data.collections.remove(col)
    for bloque in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights):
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
    huecos = None
    gacha = []
    for (g, mat, modo), lista in grupos.items():
        if modo == 'carcasa':
            partes = [(M_[i['mesh']], matriz(i['m']), 0) for i in lista]
            me = malla_unida(g, partes, [mats['MAT_Castano'], mats['MAT_Crema'], mats['MAT_Exterior']], con_normales=False)
            pintar_carcasa(me)
            carcasa = nuevo(g, me, VAGON)
            lista = buscar_huecos(carcasa)
            huecos = marcos_y_cristales(carcasa, VAGON, mats, nuevo, huecos=lista)
            huecos.update(puertas_y_pasillos(carcasa, VAGON, mats, nuevo, huecos=lista))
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

    zonas = zonas_techo(VAGON, mats, nuevo)

    # Resumen
    tris = 0
    for o in escena.objects:
        if o.type == 'MESH':
            o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
    return {'huecos': huecos, 'zonas': zonas, 'objetos': len(escena.objects), 'mallas': len(bpy.data.meshes),
            'materiales': len(bpy.data.materials), 'triangulos': tris}


def exportar_glb(ruta, coleccion='VAGON'):
    """Exporta a .glb una colección (o una lista de colecciones) con +Y arriba, modificadores aplicados y sin Draco.
    No exporta cámaras ni luces de Blender (las luces de la web son los vacíos LUZ_FOCO_ y los planos emisivos)."""
    opciones = dict(filepath=ruta, export_format='GLB', export_apply=True, export_yup=True,
                    export_draco_mesh_compression_enable=False, export_lights=False,
                    export_cameras=False, export_extras=False)
    if isinstance(coleccion, str):
        capa = bpy.context.view_layer.layer_collection.children[coleccion]
        bpy.context.view_layer.active_layer_collection = capa
        bpy.ops.export_scene.gltf(use_active_collection=True, use_active_collection_with_nested=True, **opciones)
    else:   # varias colecciones (p. ej. VAGON + MODULOS): se exporta lo seleccionado
        objs = set()
        for c in coleccion: objs |= set(bpy.data.collections[c].all_objects)
        for o in bpy.context.view_layer.objects: o.select_set(o in objs)
        bpy.ops.export_scene.gltf(use_selection=True, **opciones)
        for o in objs: o.select_set(False)
    return os.path.getsize(ruta)


if __name__ == '__main__':
    print(preparar())
    carpeta = os.path.dirname(RUTA_JSON)
    print('vagon_blender.glb', exportar_glb(os.path.join(carpeta, 'vagon_blender.glb'), 'VAGON'), 'bytes')
    print('modulos_blender.glb', exportar_glb(os.path.join(carpeta, 'modulos_blender.glb'), 'MODULOS'), 'bytes')
