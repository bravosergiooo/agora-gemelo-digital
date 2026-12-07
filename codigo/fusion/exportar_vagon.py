"""Exporta Vagon_Envolvente desde Autodesk Fusion a un JSON de mallas para Blender.

Por qué no FBX/USD: la API de Fusion no exporta FBX y el USD pierde los nombres de los
componentes (todo sale como MeshInstance_N). Este script guarda, de cada cuerpo:
  - su malla UNA sola vez por componente (las piezas repetidas comparten malla = instancias)
  - una instancia por ocurrencia con su ruta completa, matriz (en metros) y apariencia.
Incluye también las ocurrencias ocultas (p. ej. Tren_Carcasa), porque la web necesita la carcasa.

Uso: Fusion > Utilidades > Scripts y complementos > + > este archivo, con el documento
Vagon_Envolvente abierto (no hace falta que sea el activo). Solo lee el diseño: no lo modifica.
Exporta la ÚLTIMA versión GUARDADA de las referencias: guardad antes Suelo_Tren, etc.
Salida: Documentos/AGORA_export/vagon_fusion.json -> abrir con codigo/blender/preparar_vagon.py
"""
import adsk.core, adsk.fusion, os, json

DOCUMENTO = 'Vagon_Envolvente'
CALIDAD = adsk.fusion.TriangleMeshQualityOptions.NormalQualityTriangleMesh  # Low... si pesa demasiado


def run(_context: str):
    app = adsk.core.Application.get()
    doc = next(d for d in app.documents if d.name == DOCUMENTO)
    design = adsk.fusion.Design.cast(doc.products.itemByProductType('DesignProductType'))
    mallas, instancias = {}, []

    def malla(comp, cuerpo):
        # Las configuraciones de Fusion (Pedestal/Asiento con 0, 1, 2 esquinas...) comparten comp.id:
        # el nombre de la fila de configuración también entra en la clave, si no salen todas iguales.
        clave = comp.id + '|' + comp.name + '|' + cuerpo.name
        if clave not in mallas:
            mc = cuerpo.meshManager.createMeshCalculator()
            mc.setQuality(CALIDAD)
            tm = mc.calculate()
            mallas[clave] = {'comp': comp.name, 'body': cuerpo.name,
                             'v': [round(c / 100.0, 5) for c in tm.nodeCoordinatesAsDouble],  # cm -> m
                             'n': [round(c, 4) for c in tm.normalVectorsAsDouble],
                             'i': list(tm.nodeIndices)}
        return clave

    for occ in design.rootComponent.allOccurrences:
        comp = occ.component
        if comp.bRepBodies.count == 0:
            continue
        m = occ.transform2.asArray()
        m = [m[k] / 100.0 if k in (3, 7, 11) else m[k] for k in range(16)]
        for b in comp.bRepBodies:
            instancias.append({'path': occ.fullPathName, 'comp': comp.name, 'body': b.name,
                               'mesh': malla(comp, b), 'm': m,
                               'ap': b.appearance.name if b.appearance else '',
                               'vis': occ.isVisible, 'bvis': b.isLightBulbOn})

    carpeta = os.path.join(os.path.expanduser('~'), 'Documents', 'AGORA_export')
    os.makedirs(carpeta, exist_ok=True)
    salida = os.path.join(carpeta, 'vagon_fusion.json')
    with open(salida, 'w', encoding='utf-8') as f:
        json.dump({'units': 'm', 'up': 'Z', 'meshes': mallas, 'instances': instancias}, f)
    tris = sum(len(mallas[x['mesh']]['i']) // 3 for x in instancias)
    print(f'{len(mallas)} mallas, {len(instancias)} instancias, {tris} triángulos -> {salida}')
