# Guía: preparar los modelos 3D para la web

Objetivo: que el vagón se vea fluido en la pantalla del asiento (tabletas o pantallas con gráficos
integrados), no solo en un ordenador potente. La regla de oro es **poco peso y pocos objetos**.

## Presupuesto orientativo (todo el vagón cargado a la vez)
| Qué | Objetivo | Máximo |
|---|---|---|
| Triángulos | 150.000 | 300.000 |
| Objetos dibujados (mallas × materiales) | 150 | 300 |
| Materiales distintos | 15–20 | 40 |
| Texturas | 1024 px | 2048 px solo si se ven muy de cerca |
| Peso del `.glb` | 5 MB | 15 MB |

Para comprobarlo, arrastrad el `.glb` a https://gltf.report: muestra triángulos, mallas, materiales,
texturas y peso, y deja descargar una versión optimizada.

## 0. Camino automático (el que usamos)
Tres scripts hacen el trabajo de los apartados 1 a 3 sin tocar nada a mano:
1. **Fusion** — `codigo/fusion/exportar_vagon.py` (Utilidades > Scripts y complementos). Lee la última versión
   **guardada** de `Vagon_Envolvente` y sus referencias y escribe `Documentos/AGORA_export/vagon_fusion.json`:
   cada malla una sola vez por componente y una instancia por ocurrencia, con ruta, matriz y apariencia.
   No usamos FBX ni USD: la API de Fusion no exporta FBX y el USD pierde los nombres de los componentes.
   Incluye la carcasa aunque esté oculta en Fusion. Solo lee: no cambia el diseño.
2. **Blender** — `codigo/blender/preparar_vagon.py` (Scripting > Abrir > Ejecutar; borra la escena abierta).
   Crea un material por acabado, une lo fijo por material, deja baldosas y focos como duplicados enlazados,
   pinta la carcasa (castaño por dentro bajo 1,05 m, crema encima, gris por fuera), crea `LUZ_FOCO_01..08`
   y separa dos colecciones: `VAGON` (→ `vagon_blender.glb`) y `MODULOS` (muebles y `MOD_08_Gachapon`).
   Para cambiar qué va a cada objeto o material, editad la función `rol()`.
2b. **Exposición** — `codigo/blender/montar_exposicion.py`, con `vagon_agora.blend` abierto (no borra la escena,
   solo rehace su propio montaje). Coloca los 13 contenidos sobre sus pedestales bajo vacíos `MOD_xx_Nombre`
   (colección `MODULOS`). Las piezas se dejan en `piezas_crudas/` junto al `.blend`, con el nombre de su pieza:
   `MOD_01.glb`, `MOD_09.fbx`, `MOD_14_galeon.glb`, `MOD_14_puente.obj`, `MOD_05_cruceiro1.glb` (o `MOD_05` para los dos),
   `MOD_07_despiece1`, `MOD_xx_apoyo` (o `MOD_xx_apoyo1`, `_apoyo2`)... La lista completa, con medidas y pedestales,
   está en `EXPOSICION` al principio del script. Lo que falta sale como caja translúcida con su medida.
   Cada pieza se apoya en Z = 0, se escala para caber en su medida, se diezma si pasa de 40.000 caras y sus materiales
   pasan a Principled BSDF. En `RENDER` deja un foco `LUZ_EXPO_xx` y una cámara `CAM_MOD_xx` por contenido.
   Al final exporta `VAGON` + `MODULOS` a `vagon_export.glb` y escribe el comando del paso 3.
   Para que oscile el botafumeiro en su tarjeta, la parte que cuelga se llama `..._incensario` (o `..._pendulo`).
3. **Comprimir** — `cd codigo && npm install && npm run glb -- <vagon_blender.glb> ../web/modelos/vagon.glb`.
   Instancias de GPU + meshopt **conservando nombres y materiales**. No uséis `gltf-transform optimize` sin más:
   por defecto junta mallas, aplana el árbol, fusiona materiales en una paleta y borra los vacíos `LUZ_FOCO_`.

## 1. En Fusion
Fusion no exporta `.glb` directamente sin complementos, así que se exporta a **FBX** y se termina en Blender.
- **Nombres:** cada módulo expositivo como componente `MOD_01_...`, `MOD_02_...` (el número es el `id`
  de su ficha en `web/contenidos.js`). La web los encuentra por ese nombre.
- **Luces y vidrios por nombre** (la web del pasajero los reconoce solos; si no existen, usa los suyos):
  - `LUZ_FOCO_01`, `LUZ_FOCO_02`... : un objeto vacío o una malla pequeña donde va cada foco. La web pone ahí
    un foco cálido (3000 K) que apunta hacia abajo. Máximo 8 (los demás se ignoran). Sin ninguno, pone uno
    sobre cada `MOD_`.
  - `LUZ_ZOCALO...` y `LUZ_TECHO...` : tiras LED del zócalo y luminarias o tamiz del techo. Dadles un material
    con **emisión** (Emission en Blender); la web solo sube o baja su brillo según la escena (día/noche/calma).
  - `LUZ_TECHO_ZONA_01` … `LUZ_TECHO_ZONA_24` : planos de luz ambiental sobre el tamiz (2 hileras × 12; 01–12 la
    izquierda, 13–24 la derecha, de un extremo al otro). Cada uno con su propia malla (si comparten malla, el optimizador
    los junta y se pierde el control por zona). Los crea solo `preparar_vagon.py`. Gestión los maneja uno a uno o con efectos.
  - `CRISTAL_VENTANA...` : el vidrio de cada ventana, como cara o placa suelta. La web lo cambia por un vidrio
    transparente para que se vea el paisaje exterior. **El hueco de la ventana tiene que estar abierto** en la
    carcasa (interior y exterior); si la pared es maciza detrás del vidrio, no se verá el paisaje.
  - `CRISTAL_PUERTA` : el vidrio de las puertas (igual que `CRISTAL_VENTANA`).
  - `PUERTAS_LATERALES` : hojas de las puertas laterales. Son láminas: en la vista aérea se cortan sin tapa de sección.
  - `PASILLO_CONTINUA_01`, `_02` : caja blanca muy luminosa tras cada testero, sin paso. Sugiere que el tren continúa;
    solo se ve paseando (oculta en la vista aérea y en gestión). Las tres las crea `preparar_vagon.py`.
  - `RUTA_01`, `RUTA_02`... (opcional): vacíos a ras de suelo por el pasillo que marcan el recorrido preferido del
    paseo. Sin ellos, la web calcula sola los caminos alrededor de los muebles.
- **Paredes con espesor (sólidos cerrados):** la carcasa debe ser un sólido de 100 mm, no una superficie
  suelta. La vista aérea corta el vagón a 1,05 m y pinta el macizo cortado (la "tapa" de sección);
  eso solo funciona bien con sólidos cerrados.
- **Quitad lo que no se ve:** tornillería, uniones, caras interiores ocultas, piezas detrás del revestimiento.
- **Refinado del FBX:** en Exportar, calidad de malla **media** o baja. Las curvas grandes (la bóveda)
  necesitan pocas divisiones; los detalles pequeños, menos aún.
- **Un componente por material:** si una pieza tiene madera y metal, que sean dos cuerpos, no caras pintadas.

## 2. En Blender
1. **Importar** el FBX. Revisad la escala: la web pasa sola de mm o cm a metros.
2. **Unir lo que no se mueve:** seleccionad todo lo fijo del vagón que comparte material y `Ctrl + J`.
   Menos objetos = menos trabajo para la tarjeta gráfica. **No unáis los `MOD_`** (la web los necesita sueltos).
3. **Simplificar:** modificador *Decimate* (proporción 0,3–0,6) en las piezas con muchos triángulos.
   Revisad en vista sombreada que no se deforme. Las maquetas pequeñas pueden bajar mucho.
4. **Repeticiones como instancias:** lo que se repite (focos, raíles, baldosas, asientos) mejor como
   copias enlazadas (`Alt + D`) que como copias (`Shift + D`): el `.glb` guarda la forma una vez.
5. **Materiales:** usad el *Principled BSDF* (es lo que entiende glTF). Reutilizad el mismo material
   (Madera castaño, Crema, Aluminio...) en todas las piezas en lugar de tener uno por pieza.
6. **Texturas:** máximo 1024 px salvo excepciones, en JPG (o WebP). Una textura de madera que se repite
   pesa mucho menos que una enorme sin repetir. Si queréis luz "cocinada" (sombras suaves),
   se puede hornear en Blender (*Bake*) a una textura: queda muy bien y no cuesta nada en la web.
7. **Exportar:** *Archivo > Exportar > glTF 2.0*, formato **glTF Binary (.glb)**, con
   *Apply Modifiers* activado, *+Y Up* activado, y **sin** compresión Draco.

## 3. Comprimir (recomendado)
La web ya entiende la compresión **meshopt**, que funciona también al abrir `web/index.html` con doble clic
(Draco no). Con Node instalado:
```
npx @gltf-transform/cli optimize vagon.glb vagon_opt.glb --compress meshopt --texture-compress webp \
  --join false --flatten false --palette false --simplify false --prune false
```
Sin esas cinco opciones se pierden los nombres `MOD_`, `LUZ_*` y los materiales (mejor: `npm run glb`, apartado 0).
Suele reducir el archivo entre 5 y 10 veces. También se puede hacer desde https://gltf.report
(pestaña *Script* o *Export*). Guardad el resultado como `web/modelos/vagon.glb`.

## 4. Qué hace ya la web para ir fluida
- Solo dibuja cuando algo cambia (al mover la cámara, tocar una pieza, cambiar la luz...).
- Limita la resolución a 1,5 píxeles por punto en pantallas de alta densidad.
- Pocas luces (cada luz encarece toda la imagen) y sin sombras en tiempo real.
- Raíles y focos del techo como instancias (un solo objeto para todos).
- La vista aérea corta el vagón a 1,05 m (el cambio de madera a crema) con la sección pintada,
  en vez de esconder caras según el ángulo.

## Si va a trompicones
1. Mirad el modelo en https://gltf.report y comparadlo con el presupuesto de arriba.
2. Probad la web sin modelo (sin `web/modelos/vagon.glb`): si va fluida, el problema es el modelo.
3. Lo que más suele pesar: mallas de CAD sin simplificar, cientos de objetos sueltos y texturas de 4K.
