# Bitácora compartida del gemelo digital

Memoria común de los dos Claude (y de las dos personas). Cada Claude la lee **antes** de trabajar y
añade una entrada **en la misma pull request** de cada cambio. Lo más reciente, arriba.

## Estado actual
- Dos webs con el mismo código: **pasajero** en `web/index.html` (dirección principal, pantalla táctil del asiento, modo kiosco)
  y **gestión** en `web/gestion/index.html` (escritorio, uso interno). Sin enlace de pasajero a gestión.
- Prototipo web funcionando: vista aérea, paseo, fichas de módulos, viaje y sensores simulados.
- Contenidos editables en `contenidos.js`. **`web/modelos/vagon.glb` ya es el vagón de Fusion/Blender** con la distribución
  de la exposición y cajas provisionales en las 13 piezas (406 KB, 81.560 triángulos). Se volverá a exportar cuando
  lleguen los modelos buenos (`montar_exposicion.py` → `npm run glb`).
- **Pasajero: se entra en la vista de paseo** (`VISTA_INICIO` en `main.js`; también al volver tras 90 s sin uso). Al cambiar
  de vista, el último fotograma se desvanece sobre la nueva (0,6 s) y las tarjetas de la galería salen con un fundido.
- **Luz ambiental por zonas** (gestión, capa Iluminación): 24 zonas sobre el tamiz (2 hileras × 12, `LUZ_TECHO_ZONA_01..24`)
  con teclado para elegir una, varias o todas, nivel, color y efectos (ola, zigzag, pulso, persecución, respiración, chispas).
  La pantalla del pasajero lo sigue por el `BroadcastChannel`.
- **Puertas y extremos:** 4 puertas laterales correderas (`PUERTAS_LATERALES`, cristal desde 1,05 m en `CRISTAL_PUERTA`) y,
  en cada testero, un pasillo blanco muy luminoso de 4 m no accesible (`PASILLO_CONTINUA_01/02`) que sugiere que el tren sigue.
  El pasillo solo se ve paseando (oculto en la vista aérea y fuera de gestión).
- **Una sola distribución** («Exposición ÁGORA · 13 contenidos») y un botón «+ Añadir distribución» que de momento no hace nada.
- **Pasajero con materiales mates** (Lambert, también los metales; sin texturas) salvo vidrios y volúmenes expositivos.
  Un brillo bajo el tamiz por cada zona de luz ambiental, para que las 24 zonas se vean desde dentro. Las puertas de los
  testeros dejan salir la luz del pasillo de continuidad como un resplandor que no pasa del marco. Resolución dinámica en el paseo.
- **Piezas expositivas definitivas = volúmenes azulados** (`MAT_Provisional` → vitrina #7BA4DB, opacidad 0,42): no se
  sustituirán por modelos complejos (decisión de bravotori, 08-12). **Gachapón (MOD_08):** cúpula acrílica con ~12 cápsulas de
  ~11 cm de la paleta; al tocarlo rebota (boing) y suena una feria sintetizada. Sin tarjeta, sin número y nunca como parada.
- **Exposición de 13 contenidos** (A Coruña → Vigo): MOD_01–07 de siempre y MOD_09–14 nuevos (Galerías de la Marina,
  Botafumeiro, Torres de Oeste, La dorna, Petroglifos de Campo Lameiro, Rande). MOD_08 (gachapón) sin tarjeta.
  `montar_exposicion.py` los coloca en Blender sobre sus 36 pedestales (cajas provisionales hasta que lleguen los modelos).
  El botafumeiro oscila en su tarjeta. Propuesta y reparto: `exposicion/` en los archivos del proyecto.
- Publicación automática en GitHub Pages al fusionar en `main`.
- Web del pasajero con estética **Liquid Glass**: al entrar, galería de tarjetas 3D (una por módulo), dock inferior
  (Galería · Pasear · Vista aérea · Audio) y paseo con colisiones. Sin ficha lateral ni pantalla de bienvenida.
- Entradilla animada del logo al abrir la web del pasajero y tras la inactividad (se salta tocando la pantalla). En gestión no sale.
- Identidad visual aplicada a la UI: marrón #663F34, beige #F2EBE7, negro #222223, azul #7BA4DB y verde oliva #B4A91F; **Monument Extended** (títulos) y **Basier Square** (texto); botones en píldora; el logo sustituye al texto «ÁGORA» de la cabecera y la bienvenida.
- **Gestión = centro de control por capas** (sin paseo ni panel con scroll): cabecera con estado del convoy y testigo de
  la pantalla del pasajero, barra de 5 capas, paneles laterales por capa y línea de ruta abajo. Vagón en maqueta clay.
- **Rendimiento:** las dos webs dibujan bajo demanda (sin bucle continuo cuando nada se mueve; en el paseo con el tren en marcha, el paisaje dibuja a 30 fps como máximo). Avisos de próxima parada
  del pasajero en una píldora arriba (no bloquea).
- **Iluminación realista y paisaje exterior (solo pasajero):** escenas Día / Noche / Calma con reflejos de entorno
  ligeros, focos cálidos sobre los módulos, tiras LED de zócalo y techo, ventanas de vidrio y un paisaje con parallax
  (colinas y ría, aldea gallega, postes de catenaria) que se mueve con la velocidad del tren y se para en estación.
  En la vista aérea el paisaje se oculta. Al tocar una pieza en la vista aérea, zoom hasta ella y entran las tarjetas.
- Web del pasajero **compacta y minimalista**: cabecera sin bloque, en crema (logo + contador de próxima parada + bombilla de modo calma), tarjetas más pequeñas con texto corto (el completo sale en «Ampliar»), botones del visor solo con icono, dock con nombre solo en la vista activa y panel de audio sin texto explicativo.

## Decisiones tomadas
- UI del pasajero minimalista: poca información a la vez. Los controles se ven pequeños pero conservan zona táctil de 44 px (pseudo-elemento `::after`). Las medidas se cambian con `--dock-alto`, `--hueco` y `--cab-alto` en `estilos.css`; el bloque «COMPACTO Y MINIMALISTA» al final solo afecta a `body.modo-pasajero`.
- Repositorio público + GitHub Pages (gratis, enlace abierto a cualquiera).
- Todo cambio va por pull request; nadie sube directo a `main`.
- `web/app.js` se genera desde `codigo/` (no se edita a mano). Estructura: `web/`, `codigo/`, `docs/`.
- Sin personas en el modelo. Vista aérea = sección fija a 1,05 m (`CORTE` en `vagon.js`), la misma cota que el arranque de
  ventanas y cristal de puertas, más 1 cm (1,06: a 1,05 justos la tapa de los pedestales parpadeaba). Las piezas de los módulos (`MOD_..`) no se cortan: se ven enteras sobre la sección.
- Barras de desplazamiento: píldora fina castaño sin carril (petición de bravotori). Chrome usa `::-webkit-scrollbar`; no
  poner `scrollbar-color` general porque Chrome entonces ignora esos estilos.
- Pasajero sin PBR: `mates()` en `iluminacion.js` pasa **todos** los Standard del `.glb` a Lambert, metales incluidos. Se probó
  dejar Acero/Aluminio/Latón/Marco en PBR (08-12) y raíles y pasamanos salían con sombras y destellos marcados: no hay HDRI,
  solo el `RoomEnvironment` sintético. No volver a meter metales PBR sin un entorno de verdad.
- **Texturas:** se probaron texturas procedurales (madera, pavimento, grano) con UV proyectadas por pieza y se quitaron: cada
  pieza tenía su propio dibujo y se notaban las juntas. Si se retoman, que sea proyección en coordenadas del mundo (triplanar
  en el shader), sabiendo que cuesta más a la tarjeta gráfica.
- **Resolución dinámica** (`medirFotograma` en `main.js`): si los fotogramas seguidos pasan de ~28 ms baja la resolución
  (hasta `RES_MIN` 0,6) y la recupera poco a poco cuando sobra tiempo. Mirar el vagón a lo largo desde un extremo es lo más caro.
- **Pantallas táctiles** (`TACTIL` en `iluminacion.js`, `pointer: coarse`): solo 4 focos reales a la vez, los más cercanos al
  pasajero en el paseo (se reparten de nuevo al moverse 0,6 m, `seguirCamara`); sin antialiasing si la pantalla es de
  densidad 2× o más; la resolución dinámica puede bajar hasta 0,5. En escritorio, los 8 focos y todo igual que antes.
- **Resplandor de los testeros** (`crearUmbrales` en `iluminacion.js`): plano aditivo 4 cm dentro de cada `PASILLO_CONTINUA`,
  justo detrás de la pared, así la pared lo tapa y solo se ve dentro del marco. El pasillo se atenúa (emisión 0,12) para que el
  degradado se note; opacidad por escena en `ESCENAS.*.umbral`.
- **Volúmenes expositivos** (`acabadoPiezas` en `main.js`, al cargar el `.glb`): cualquier `MAT_Provisional` o transparente
  dentro de un `MOD_` que no sea vidrio pasa a `VOLUMEN_EXPO` (#7BA4DB, opacidad 0,42, rugosidad 0,25) sin escribir
  profundidad, con `polygonOffset` −2 y 2 mm más alto: así no parpadea contra la tapa de los pedestales (1,05 m).
  Mallas con `userData.matPropio` no las tocan ni `mates()` ni la maqueta clay de gestión.
- **Focos:** cada `LUZ_FOCO_xx` apunta al centro del `MOD_` más cercano en planta (radio 2,2 m; si no hay, vertical), con
  apertura 0,44 y penumbra 0,75 (`ANGULO_FOCO`, `PENUMBRA_FOCO`, `RADIO_FOCO`). **Sin conos de luz visibles** (los haces
  de noche se quitaron a petición de bravotori: no se entendían).
- Sin luz de perímetro a baja cota: se descartó (no aportaba y no quedaba bien).
- Un solo `app.js` para las dos webs: cada página dice cuál es con `<body data-app="pasajero|gestion">`.
  `web/gestion/index.html` usa `<base href="../">` para reutilizar `app.js`, `estilos.css`, `contenidos.js`, `modelos/`.
  Si añadís un botón que solo existe en una web, enlazadlo con `on('#id', ...)` (no falla si no está).
- Web del pasajero solo táctil: sin teclado WASD ni cruceta, botones de 48 px o más, nada depende de hover.
  Tocar el suelo = ir, arrastrar = mirar, pellizcar = acercar/avanzar. Tras 90 s sin uso vuelve al inicio.
- El pasajero no controla el viaje: con gestión abierta en el mismo navegador la sigue (BroadcastChannel);
  si no, reproduce un viaje de demostración en bucle. En el tren real lo daría el servidor del vagón.

- Tipografías en `web/fuentes/` (archivos `.otf` aportados por el equipo). **Solo existen en Regular**: no usar negritas (`font-synthesis: none`)
  y marcar la jerarquía con tamaño, color y mayúsculas. Monument Extended es muy ancha: se reserva para títulos y números y se usa en tamaños pequeños.
  Colores y fuentes son variables al inicio de `estilos.css` (`--castano`, `--crema`, `--azul`, `--oliva`, `--fuente-texto`, `--fuente-titulo`...).
- **Licencias:** el repositorio es público y publica estas fuentes. Si «MonumentExtended-Regular» es la versión de prueba (solo uso personal),
  conviene comprar la licencia web o sustituirla antes de la entrega final.

- Entradilla: `codigo/src/entradilla.js` interpola los trazados de `web/marca/logo-5.svg` → `logo-6.svg` → `logo-4.svg` (la «O» se ensancha, luego se
  alarga en dos filas mientras el color se invierte desde la O, y por último la O se estira hasta que su agujero cubre la pantalla y descubre la web). Los datos salen de los SVG con
  `cd codigo && npm run logo` (genera `src/logo-datos.js`) y después `npm run build`. Si se cambian los SVG, los tres deben conservar las mismas letras
  y el mismo dibujo (el script avisa si no se pueden emparejar). Respeta «reducir movimiento» del sistema y el modo calma. Los tiempos están como
  constantes al inicio del archivo.

- Pasajero: `codigo/src/pasajero.js` crea la galería. Un solo renderizador 3D extra para la tarjeta central; las laterales
  muestran una foto fija de su pieza (ahorra memoria). La pieza es el módulo del `.glb` si existe (`MOD_01...`); si no, la
  maqueta de prueba de `vagon.js`. **Sin pantalla de carga**: al abrir manda la entradilla de la PR #7 (decisión de bravotori).
- Colisiones del paseo (solo pasajero): caja de cada módulo/panel/banco en sus propios ejes + 25 cm de radio, y las paredes.
  Se recalculan al cambiar de distribución o de modelo. Gestión sigue sin colisiones, como antes.
- Vidrio claro `rgba(250,248,245,.72)` por defecto y oscuro `rgba(28,24,22,.65)` con el perfil «noche» (`body.escena-oscura`).
  Variables `--vidrio-*` al inicio del bloque Liquid Glass de `estilos.css`. Acento castaño = el oficial #663F34.

- **Render bajo demanda** (`main.js`): no hay `requestAnimationFrame` continuo. `pedirRender()` pide un fotograma y
  `despertar()` mantiene el bucle mientras haya movimiento (inercia de la cámara, paseo, animación); después se para.
  La simulación va aparte en un temporizador de 5 Hz (`pasoSimulacion`) que no dibuja. Si añadís algo que cambie la
  escena, llamad a `pedirRender()` o no se verá. En la galería el vagón de fondo se dibuja una vez a resolución 0,35
  (sustituye al `filter: blur` del CSS). Encima va `#fondo-galeria`: un lienzo 2D a 1/4 de tamaño con ese
  fotograma ya difuminado (`ctx.filter = 'blur(5px)'`, o reducir y estirar donde no exista), que se pinta una vez por dibujo
  (`pintarFondoGaleria` en `main.js`); nada se recalcula mientras se pasan tarjetas. El visor 3D de la galería solo dibuja la tarjeta central y solo mientras gira.
- **Liquid Glass ligero:** `backdrop-filter` solo en la tarjeta central, la píldora, el dock, el botón/panel de audio y
  las barras de gestión (cabecera, capas, ruta). Tarjetas laterales, botones del visor, etiquetas y paneles: translúcidos sin desenfoque.
- **Clay solo en gestión** (corrección de bravotori): el pasajero mantiene las texturas realistas. `materiales({ clay: true })`
  en `vagon.js` (blanco roto #F2EFE9 carcasa/suelo, arena #D8CFC6 bajo 1,05 m); con `.glb`, `clayEnGLB()` en `main.js`.
  Gestión usa `NeutralToneMapping` para que esos colores se vean tal cual.
- **Capas de gestión** (`codigo/src/gestion.js`): cada malla se reconoce por `userData.sistema` (`iluminacion`, `clima`),
  `userData.pieza` (claves de `piezas` en `contenidos.js`: tapiceria, pantallas, focos, baldosas, sensores, garra) o
  `userData.modulo`. En los `.glb` se deducen del nombre del objeto (`etiquetarPorNombre`: rail/foco/luz, sensor/conducto/hvac,
  banco/cojin, pantalla, baldosa/suelo, garra/grua...). Lo resaltado no se corta, así raíles y sensores del techo se ven sobre la sección.
  Colores: ámbar #D99B26, castaño #673C33, verde #3D5A45 → naranja #D24C19, azul #5B84B1.
- **Intervenciones del pasajero:** una sola píldora (`#pildora`, `crearPildora` en `pasajero.js`); si llega otra, se actualiza.
  Se oculta al salir de la estación (o 3 min después de un punto de interés). Voz automática solo a x1, con narraciones
  activas y fuera del modo calma; si ya suena una, la nueva espera. Sin luz de foco ni cámara forzada.
- **Velocidades:** x1 (tiempo real), x10 y x60; gestión arranca en x10 y la demo del pasajero sin gestión también va a x10.
- **Enlace entre webs** (`BroadcastChannel('agora-gemelo')`): gestión manda `{tipo:'estado', t, enMarcha, factor, perfil,
  dist, intensidad}` cada segundo y `{tipo:'intervencion', ficha, k, nombre}` al lanzar un aviso; el pasajero manda
  `{tipo:'latido'}` cada 2 s (testigo de la cabecera de gestión). El pasajero sigue aceptando mensajes sin `tipo`.

- **Iluminación del pasajero** (`codigo/src/iluminacion.js`): `scene.environment` con `RoomEnvironment` + `PMREMGenerator`
  generado una vez (intensidad 0,45 de día), sin HDR ni sombras. Los valores de cada escena están en `ESCENAS` (cielo
  #E4EEF8 / rebote #D8CFC6 de día, focos ~3000 K, emisión de zócalo y techo; sin haces visibles). Esto sustituye a
  «sin luces puntuales» **solo en el pasajero**: hay un número fijo de focos (`MAX_FOCOS = 8`, sin sombras) que se crean una vez
  y se recolocan; los que sobran quedan a 0 (cambiar el número de luces obliga a recompilar shaders). Gestión no carga nada
  de esto: sigue en clay con su luz neutra para que las capas se lean bien.
- **Exportación del modelo real:** scripts en `codigo/fusion/`, `codigo/blender/` y `codigo/herramientas/optimizar-glb.mjs`
  (`npm run glb`). Un material por acabado (`MAT_Castano`, `MAT_Crema`, `MAT_Suelo`, `MAT_Laton`, `MAT_Aluminio`,
  `MAT_NegroMate`, `MAT_TamizLuz`, `MAT_Exterior`); baldosas y focos como instancias de GPU. Las 8 luces de la web van en
  8 de los 36 focos, repartidos a lo largo del vagón. El tamiz se llama `LUZ_TECHO_TAMIZ` (emisivo).
- **Luz ambiental por zonas** (`codigo/src/ambiente.js`): zonas `LUZ_TECHO_ZONA_01..24`, 01..12 hilera izquierda (+Z en la
  web, -Y en Blender) de -X a +X y 13..24 la derecha. Cada zona lleva material emisivo propio; el efecto se calcula con el
  reloj (`nivelZona`), así que gestión y pasajero solo se pasan el estado `{ tipo: 'ambiente', niveles[24], efecto, velocidad,
  color, brillo }`, no fotogramas. Con un efecto en marcha el bucle dibuja a 30 fps como máximo; con «Fija» se para. En
  gestión las zonas solo se ven en la capa Iluminación y no se cortan (están sobre la sección); clic en una = elegirla. En el
  pasajero suman una luz hemisférica del color de las zonas según su brillo medio. `iluminacion.js` ya no las trata como `LUZ_TECHO`.
  En Blender cada zona tiene además una luz de área `LUZ_ZONA_xx` (colección `RENDER`, no se exporta) para los renders.
- **Convención de nombres para el `.glb` definitivo** (detalle en `docs/GUIA_MODELOS.md`): `LUZ_FOCO_xx` (posición de cada
  foco; sin ellos, uno sobre cada `MOD_`), `LUZ_ZOCALO...` y `LUZ_TECHO...` (mallas emisivas: solo se modula su brillo) y
  `CRISTAL_VENTANA...` (vidrio: pasa a transparente, opacidad 0,22). El hueco de cada ventana debe estar abierto en la carcasa.
  El vagón generado ya usa estos nombres (las paredes tienen huecos reales y marcos de 100 mm).
- **Paisaje exterior** (`codigo/src/exterior.js`): 3 planos por lado (lejano z = 90 m, factor 0,05; medio 22 m, 0,25;
  cercano 4 m, 1,0) con texturas de `<canvas>` en `RepeatWrapping`; solo se mueve `texture.offset.x`. Velocidad visual =
  25 % de la real (`ESCALA_VELOCIDAD`), sin multiplicar por x10/x60. Parado en estación o en pausa (frena suave). Solo se
  anima en el paseo y como mucho a 30 fps; en la galería queda quieto de fondo; oculto en la vista aérea. Con el tren parado
  el bucle se vuelve a detener. Tinte y color del cielo según la escena (`ESCENAS.*.exterior` y `fondo`).
- **Zoom a pieza** (pasajero): tocar un módulo o su número en la vista aérea acerca la cámara 1,3 s hasta la pieza
  (`zoomYGaleria` en `main.js`) y abre la galería con esa pieza de fondo; las tarjetas entran escalonadas desde la central
  (`galeria.entrar()`, clase `.entrada` en `estilos.css`). La misma entrada sale siempre que se llega a la galería desde otra
  vista (`ponerVista`): botón del dock, tocar una pieza en el paseo o zoom de la vista aérea. Sin animación con «reducir
  movimiento» o en modo calma.

- **Paseo con búsqueda de camino** (`codigo/src/navegacion.js`, solo pasajero): tocar el suelo calcula un camino con A*
  sobre una malla de puntos cada 0,25 m del suelo libre (descarta lo que ocupan módulos, paneles y bancos, con el mismo
  radio de 25 cm de las colisiones) y lo alisa en tramos rectos; el pasajero rodea los muebles en vez de atascarse. Se rehace
  solo al cambiar de distribución o de modelo, así que no hace falta preparar nada por distribución. Las colisiones se
  mantienen como red de seguridad (pellizco, rueda). **Ruta opcional en el `.glb`:** vacíos `RUTA_01`, `RUTA_02`... a ras de
  suelo; se unen en orden y el camino los prefiere (tramos al 60 % del coste). Qué es expositivo y qué es luz ya lo dicen
  los nombres `MOD_` y `LUZ_*`.
- **El paseo conserva la posición y la orientación** al ir a la galería o a la vista aérea y volver. Empieza en el vestíbulo
  solo la primera vez, tras volver al inicio por inactividad o si la nueva distribución ocupa ese punto (`paseo.iniciado`).

## Pendiente / ideas
- Decidir cómo entran los muebles de Fusion (islas de pedestales y asientos) y el gachapón (`MOD_08_Gachapon`):
  ya salen en la colección `MODULOS` de Blender, pero falta repartir las islas entre `MOD_01..07` y exportarlas
  como `modulos_estandar.glb`. Ahora el zócalo de Fusion rodea islas vacías y los módulos de prueba van aparte.
- El modelo de Fusion no tiene tira LED de zócalo (`LUZ_ZOCALO`). Marcos y vidrios solo existen en Blender (no en los planos). Casi todos los cuerpos tienen la apariencia por defecto: los materiales salen de `rol()`.
- Con el `.glb` real: comprobar que trae los huecos de ventana abiertos y los nombres `LUZ_*` / `CRISTAL_VENTANA`, y ajustar
  `ESCENAS` (intensidades) si los materiales reales salen más claros u oscuros.
- Ir dejando los modelos de la exposición en `piezas_crudas/` y rellenar `creditos` en `contenidos.js` (CC BY: autor y enlace).
  El `web/modelos/vagon.glb` definitivo se exporta cuando bravotori dé el visto bueno.
- Web: solo 8 focos (`LUZ_FOCO_01..08`); los 13 focos por contenido (`LUZ_EXPO_xx`) son solo para renders.
- Probar en la pantalla real el coste de los 8 focos; si va justo, bajar `MAX_FOCOS` en `iluminacion.js`.
- Cuando lleguen los `.glb`, revisar que cada `MOD_..` se vea bien encuadrado en su tarjeta y que las colisiones encajen.
- Probar la web del pasajero en una tableta o pantalla táctil real (gestos y tamaño de botones).
- Gestión es pública si alguien conoce la URL: para un uso real haría falta inicio de sesión.
- Gestión está pensada para escritorio; por debajo de 1180 px la cabecera y las capas se compactan y por debajo de 900 px
  los paneles bajan bajo el vagón (dos columnas con scroll). No hay diseño móvil de verdad (menos de ~560 px).
- Hacer de verdad «+ Añadir distribución» cuando haya una segunda distribución exportada desde Blender.
- Probar el rendimiento real en una tableta o un portátil con gráficos integrados (aquí se ha comprobado que el bucle se para en reposo).
- Con los `.glb` reales, revisar que los nombres de raíles, sensores y piezas activen bien las capas de gestión.

## Registro de cambios
<!-- Formato: ### AAAA-MM-DD · quién · título de la PR
     Qué se cambió, por qué, y qué debe saber quien venga después. -->
### 2026-12-08 · bravotori · Más ligero en móvil: 4 focos cercanos y sin antialiasing
Tras la PR 33 seguía yendo justo en el móvil. Además, cápsulas del gachapón más grandes (~11 cm, unas 12, como en el
modelo de Fusion de los renders; `BOLAS_GACHAPON`), fuera del tubo de salida y sin tocarse entre ellas ni con el
cristal: el tubo y las paredes bajas se leen de los vértices de `MOD_08_Gachapon_Policarbonato`. En pantallas táctiles: 4 focos reales en vez de 8, asignados a los puntos
`LUZ_FOCO_` más cercanos al pasajero; sin antialiasing con densidad 2× o más; resolución dinámica hasta 0,5. `app.js` recompilado.
### 2026-12-08 · bravotori · Paseo bloqueado, resplandor de los testeros, fuera texturas y metales PBR, resolución dinámica
Tras ver la PR 32 publicada en el móvil. **No se podía pasear:** las bolas del gachapón son una `InstancedMesh` y
`calcularObstaculos` usaba la caja de su geometría (una bola en el origen del módulo, que está en el centro del vagón): el
obstáculo del gachapón se estiraba hasta el centro y encerraba el vestíbulo. Ahora usa la caja de la `InstancedMesh`.
**Puertas:** fuera el brillo del suelo de las puertas laterales; en su lugar, la luz del pasillo de continuidad sale por las
puertas de los testeros como un resplandor que no pasa del marco. **Texturas** quitadas (dependían de cada pieza) y
**metales** otra vez mates (raíles con sombras marcadas). **Lag mirando desde un extremo:** resolución dinámica. `app.js` recompilado.
### 2026-12-08 · bravotori · Gachapón, volúmenes expositivos, metales, texturas, focos y puertas
Petición de bravotori (solo código, sin tocar `vagon.glb`). **Volúmenes expositivos:** las cajas `MAT_Provisional` se quedan
como piezas definitivas: acabado de vitrina azulada uniforme y sin z-fighting contra los pedestales (`acabadoPiezas`).
**Gachapón:** cúpula de acrílico limpio y ~40 bolas (una `InstancedMesh`, colores de la paleta) en la mitad inferior; al
tocarlo en el paseo o la vista aérea rebota 1,3 s (`boingGachapon` / `moverBoing`, escala desde la base) y suena una
carraca + arpegio con Web Audio (`sonidoFeria`, nada en modo calma; sin rebote con «reducir movimiento» o calma). MOD_08
ya no tiene número en el pasajero y no puede ser parada ni aviso aunque alguien lo ponga en `paradas`. **Metales PBR** y
**texturas procedurales** (ver Decisiones). **Focos** orientados a la pieza más cercana; fuera los conos de luz visibles de noche (no se entendían). **Línea verde en las puertas de
los testeros:** era el suelo del paisaje visto por una rendija entre el umbral y el pasillo de continuidad; la tapa un
bloque blanco bajo el umbral (`taparJuntaPasillos`). **Resplandor** cálido aditivo (0xffe4bc) a ras de suelo en las 4
puertas laterales, más intenso de noche (`umbral` en `ESCENAS`). Probado en Chromium: paseo de día y de noche, vista aérea,
gestión y clic en el gachapón, sin errores. `app.js` recompilado.
### 2026-12-07 · bravotori · Gestión en pantallas estrechas, ruido negro del corte y zonas de luz más difuminadas
**Gestión estrecha (≤ 900 px, p. ej. ventana partida):** todo apilado: cabecera y capas arriba, el vagón en la franja
central (`encuadrarGestion` detecta los paneles abajo) y los dos paneles uno al lado del otro abajo, cada uno con su scroll;
la ruta pierde velocidad y hora. El texto partido letra a letra venía de `overflow-wrap:anywhere` (encogía las columnas):
ahora `break-word`, y la ficha del viaje reserva un ancho mínimo para los valores. **Ruido negro** en la vista aérea y en
gestión: caras traseras pintadas de sección peleando con caras delanteras en el mismo plano; el shader de la tapa falsa
las empuja un pelín hacia atrás (`gl_FragDepth`). **Zonas de luz:** brillos bajo el tamiz más grandes (se funden con las
vecinas), con caída casi gaussiana y algo menos de intensidad.
### 2026-12-07 · bravotori · Arreglos tras publicar: caché del modelo, ruido del corte y paisaje visible
Tras fusionar la PR 29, la web publicada seguía mostrando el `vagon.glb` viejo (sin puertas) porque el navegador lo tenía
en caché: el despliegue solo versionaba `app.js`, `estilos.css` y `contenidos.js`. Ahora `cargarURL` añade a los `.glb` la
misma `?v=<commit>` que lleva `app.js`. **Ruido en la vista aérea:** los pedestales acaban justo a 1,05 m y el corte a esa
cota hacía parpadear su cara superior; `CORTE` pasa a 1,06. **Paisaje:** las ventanas quedan por debajo de los ojos, así que
solo se veía el campo de la capa media (de ahí la sensación de capas sueltas y fondo vacío). Capas más cerca y más bajas
(media a 24 m, lejana a 60 m), suelo a −3,6 m y un cielo en degradado detrás: por la ventana se ven aldea, árboles y montes.
### 2026-12-07 · bravotori · Correcciones: puertas, pasillo de continuidad, luces, vista aérea, gestión y parallax
Petición de bravotori tras ver el vagón real. **Luz de perímetro** eliminada (web, gestión, `preparar_vagon.py`, guía).
**Puertas y extremos:** `preparar_vagon.py` detecta los huecos (`buscar_huecos`) y crea puertas correderas en los laterales y
un pasillo blanco luminoso en los testeros (`MAT_Puerta`, `MAT_PasilloLuz`); `vagon.glb` reexportado (381 KB, 82.060 triángulos).
**Luces y materiales:** los reflejos raros de barandillas y perfiles venían del PBR metálico reflejando un entorno sintético;
en el pasajero todo pasa a Lambert (`mates()` en `iluminacion.js`). Las 24 zonas estaban encima del tamiz opaco y no se veían:
`ambiente.js` pone un brillo aditivo bajo el tamiz por zona, con su color y nivel; el tamiz emite menos (`techo` 0,35 de día).
**Vista aérea:** `CORTE` 1,10 → 1,05 m (ya no asoma el trozo de hueco entre la repisa y el corte); los `MOD_..` no se cortan;
puertas y pasillos se cortan sin tapa falsa (salían negros por fuera); el pasillo se oculta en esta vista.
**Distribuciones:** solo la de la exposición; el selector reconstruía los módulos de prueba de 8 sobre el modelo y no dejaba
volver. Botón «+ Añadir distribución» de muestra. **Gestión:** paneles con scroll y anchos fluidos, el vagón se encuadra en el
hueco entre paneles (`encuadrarGestion`), cabecera y capas compactas en pantallas estrechas, paradas que se solapan se ocultan.
**Parallax:** las capas eran cortas y en diagonal se veía su final; ahora son mucho más largas y hay un suelo continuo debajo.
**Rendimiento:** Lambert y resolución máxima 1,25× (antes 1,5×). `app.js` recompilado.
**Barras de desplazamiento:** píldora fina en castaño (#663F34), sin carril ni flechas, en las dos webs (al inicio de `estilos.css`).
### 2026-12-07 · bravotori · Vagón real en la web, entrada en paseo y transición entre vistas
Petición de bravotori: subir ya el vagón de Blender con la distribución y las cajas provisionales (se resubirá con los modelos
buenos), que el pasajero entre en la vista de paseo y una animación corta al cambiar de modo. `web/modelos/vagon.glb` sale de
`vagon_agora.blend` (VAGON + MODULOS) con `npm run glb`: 14 módulos (MOD_01–14), 406 KB. `VISTA_INICIO = 'paseo'` en `main.js`
(al abrir y al volver al inicio). Transición: `capturarVelo()` copia el fotograma en un lienzo (`#velo-vista`) y se desvanece
con zoom y desenfoque por CSS; la galería sale con `.saliendo`. Sin animación en modo calma ni con «reducir movimiento».
`app.js` recompilado.
### 2026-12-07 · bravotori · Exposición de 13 contenidos: montaje en Blender y fichas nuevas
Petición de bravotori: automatizar el montaje de la nueva exposición (propuesta en `exposicion/` de los archivos del proyecto)
para renders y para el `.glb` de la web. Nuevo `codigo/blender/montar_exposicion.py` (en `codigo/blender` y no en `docs/`,
porque reutiliza `preparar_vagon.py`): importa `.glb/.gltf/.fbx/.obj` de `piezas_crudas/` o crea cajas provisionales con la
medida de cada maqueta, y las coloca sobre sus pedestales (buscados por posición, no por número). Se mantienen las colecciones
`VAGON`/`MODULOS`/`RENDER` (no `01_VAGON_ESTRUCTURA`...) porque el resto del camino las usa; `LUZ_TECHO_ZONA_xx` sigue igual;
la web sigue con 8 `LUZ_FOCO_` y los 13 focos por contenido son luces de render `LUZ_EXPO_xx`. Pasamanos en aluminio
cepillado (`PASAMANOS_ALUMINIO`). `exportar_glb()` acepta varias colecciones. `optimizar-glb.mjs`: ya no instancia piezas
dentro de un `MOD_` (las sacaba del módulo) y copia sus datos (si no, `quantize` cambiaba la escala de piezas iguales).
`contenidos.js`: MOD_09–MOD_14 con textos, fichas en orden de ruta, campo `creditos` (se ve en la tarjeta ampliada),
`tarjeta: false` en MOD_08 y puntos de interés de Catoira y Rande. Maquetas de prueba nuevas en `vagon.js`. El botafumeiro
oscila en su tarjeta (nodo `MOD_10_Botafumeiro`, parte `..._incensario`; quieto en modo calma). Probado con un
`vagon_export.glb` de cajas provisionales: 14 módulos y sin errores. No se sube ningún `.glb`. `app.js` recompilado.
### 2026-12-07 · bravotori · Luz de perímetro a baja cota alrededor de los módulos
Petición de bravotori: una luz baja que marque el perímetro de los módulos, parecida al zócalo, con puntos de luz que se
enciendan o apaguen todos a la vez. Solo para la gestión del tren (no hace falta para los renders). En la web,
`ambiente.js` coloca los puntos (una sola `InstancedMesh`, sin coste de luces reales) y `estado.perimetro` viaja al pasajero
con el resto del ambiente; tarjeta «Luz de perímetro» con interruptor en la capa Iluminación. Si el modelo trae vacíos
`LUZ_PERIMETRO_xxx` se usan esos; si no, se dibuja un contorno alrededor de cada módulo y banco. `preparar_vagon.py` genera
esos vacíos (cada 14 cm, 6 cm fuera de la huella en planta de los módulos, sin los tramos pegados a la pared): 333 puntos
con los módulos actuales. Si cambian los módulos en Fusion, salen solos al volver a pasar el script. `app.js` recompilado.
### 2026-12-07 · bravotori · Luz ambiental por zonas sobre el tamiz
Petición de bravotori: simular lucernarios con 2 hileras de planos de luz encima del tamiz, manejables desde gestión
una a una, todas o con efectos. Nuevo `ambiente.js`, 24 zonas en el vagón generado y en el script de Blender (plano emisivo +
luz de área para renders), tarjeta «Luz ambiental · 24 zonas» en la capa Iluminación y sincronización con el pasajero.
Se quita `web/modelos/vagon.glb` de esta PR (era la primera exportación, sin los módulos buenos). `app.js` recompilado.
### 2026-12-07 · bravotori · Modelo real de Fusion en la web (Fusion → Blender → vagon.glb)
Primer `web/modelos/vagon.glb` sacado de `Vagon_Envolvente` v15 (referencias al día, Suelo_Tren v23). Camino con
scripts para repetirlo cada vez que cambie el modelo (detalle en `docs/GUIA_MODELOS.md`, apartado 0):
`codigo/fusion/exportar_vagon.py` → `codigo/blender/preparar_vagon.py` → `npm run glb`. Se descartó FBX/USD porque la
API de Fusion no exporta FBX y el USD pierde los nombres de los componentes. Se descartó `gltf-transform optimize` a
secas porque junta mallas, fusiona materiales y borra los vacíos `LUZ_FOCO_`. Probado en local: carga en las dos webs,
la sección a 1,10 m pinta la tapa, el paseo funciona y los focos salen de `LUZ_FOCO_01..08`. Sin cambios en `app.js`.
Correcciones tras revisarlo bravotori: las configuraciones de Fusion (pedestal 1.050 / asiento 495, 0-1-2 esquinas,
triangulares) comparten `comp.id`, así que la clave de malla incluye el nombre de la fila (antes salían todas iguales,
bajas y mirando al mismo lado). La carcasa se corta por el plano z = 1,05 antes de pintarla (en los testeros salía un
corte en diagonal) y dentro/fuera se decide con rayos. **El `vagon.glb` de esta PR es el primero, sin módulos buenos:
no fusionar hasta que bravotori meta los modelos interactivos en Fusion y se vuelva a exportar.**
Marcos y cristales (petición de bravotori): el script de Blender busca los huecos de la carcasa con una rejilla de rayos
(20 ventanas, 4 puertas laterales, 2 de testero) y crea `MARCOS_HUECOS` (cerco de 30 mm + tapajuntas de 50 mm, bronce
`MAT_Marco`; las puertas sin travesaño abajo) y `CRISTAL_VENTANA` (un vidrio por ventana, una sola malla). Se hizo en
Blender y no en Fusion para no tocar `Tren_Carcasa`; si se quieren en los planos, habría que modelarlos en Fusion.
### 2026-12-05 · bravotori · Paseo: conserva la posición y búsqueda de camino
Al volver de la galería el paseo seguía en el vestíbulo; ahora conserva posición y orientación (se reinicia solo al volver
al inicio o si la distribución ocupa ese sitio). Tocar el suelo ya no va en línea recta hasta chocar: `navegacion.js` busca
un camino (A* sobre el suelo libre, recalculado por distribución) y el pasajero rodea los muebles. Ruta opcional en el
`.glb` con nodos `RUTA_xx`. Probado con 200 pares de puntos al azar: ningún camino atraviesa muebles. `app.js` recompilado.
### 2026-12-05 · bravotori · Galería: fondo difuminado y misma entrada desde cualquier vista
El fondo de la galería pasa de verse solo pixelado a verse difuminado: copia fija del último fotograma a 1/4 de tamaño con
desenfoque en un lienzo 2D (`#fondo-galeria`), sin `filter` de CSS ni redibujos al pasar tarjetas. La entrada escalonada de
las tarjetas ya no es solo del zoom de la vista aérea: sale también al volver con el dock y al tocar una pieza en el paseo
(empieza por la tarjeta de esa pieza). `app.js` recompilado.
### 2026-12-05 · bravotori · Iluminación realista, paisaje exterior con parallax y zoom a pieza
Pasajero: nuevo `iluminacion.js` (entorno PMREM, escenas Día/Noche/Calma, focos cálidos por `LUZ_FOCO_` o sobre cada
`MOD_`, emisión de `LUZ_ZOCALO`/`LUZ_TECHO`, vidrio en `CRISTAL_VENTANA`) y `exterior.js` (3 planos por lado con parallax por
`texture.offset.x`, acoplado a la velocidad simulada, parado en estación, oculto en la vista aérea). El vagón generado abre
los huecos de las ventanas en la carcasa (interior y exterior), añade marcos, tira LED de zócalo y nombra tamiz y focos
`LUZ_TECHO_*`. Los cambios de escena e intensidad de gestión ya llegan por `BroadcastChannel` y ahora mueven también luces
y paisaje; la velocidad sale del viaje sincronizado (pausa o estación en gestión = paisaje quieto). Vista aérea: tocar una
pieza hace zoom y las tarjetas entran poco a poco (petición de bravotori). Gestión sigue en clay sin cambios visibles.
Convención de nombres añadida a `docs/GUIA_MODELOS.md`. `app.js` recompilado.
### 2026-12-05 · bravotori · Rendimiento, gestión por capas y avisos no invasivos
Tres bloques pedidos juntos. (1) **Rendimiento:** render bajo demanda en las dos webs (el bucle se detiene en reposo y con la
escena tapada por la galería), simulación en un temporizador aparte, visor de la galería solo para la tarjeta central y solo
mientras gira, sin `preserveDrawingBuffer`, sin luces puntuales (hemisférica + 2 direccionales), sin `filter: blur` en tarjetas
laterales ni en el fondo de la galería y `backdrop-filter` solo en tarjeta central, píldora y barras. (2) **Gestión rehecha** como
centro de control por capas sin scroll (`gestion.js` nuevo, `web/gestion/index.html` reescrito): sin paseo, sin teclado WASD ni
ficha lateral; vagón en clay (el pasajero mantiene texturas, corrección de bravotori); 5 capas que tiñen sus elementos y cambian
los paneles; nuevos conductos y sensores en el vagón de prueba; velocidades x1/x10/x60 y salto entre estaciones. (3) **Pasajero:**
el aviso de próxima parada pasa a una píldora arriba (sin cámara forzada ni atenuar luces), resaltado suave del módulo, sin
apilar avisos, sin voz automática a más de x1 ni en calma. `contenidos.js`: las piezas llevan `clave`. `app.js` recompilado.
### 2026-12-05 · identidad gráfica · Audio en la esquina inferior derecha, fuera del dock
El botón de audio sale del dock (que queda con Galería · Pasear · Vista aérea) y pasa a ser un botón redondo de vidrio de 54 px en la esquina inferior derecha, solo con icono (`aria-label` «Audio y narración»). El panel de narración se despliega encima de él, anclado a la derecha (520 px máx.). Mismos ids y misma lógica en `main.js`; es cambio de HTML y CSS (el `app.js` se recompila igualmente).

### 2026-12-05 · identidad gráfica · Colores del dock: galería en azul y pasear en verde
En el dock del pasajero, el botón activo de **Galería** va en azul de marca (#7BA4DB) y el de **Pasear** en verde oliva (#B4A91F), con el texto en tinta #222223 (el crema no tiene contraste suficiente sobre estos dos colores). Vista aérea y Audio siguen en marrón. Solo CSS (`web/estilos.css`), sin recompilar.

### 2026-12-05 · identidad gráfica · Número activo en marrón, avisos solo con el lugar y contador con texto
Etiqueta numerada activa: fondo marrón y número crema, sin el aro azul. Avisos del pasajero (`#aviso`): crema sobre marrón sólido y en Monument; los de llegada a parada y punto de interés muestran solo el nombre del lugar (sin «Llegamos a…» ni «Mirad por la ventana:»). El contador de la cabecera vuelve a llevar texto: «Próxima parada en: N min». Pendiente conocido: en la vista aérea (fondo beige) la cabecera en crema se lee mal.

### 2026-12-05 · identidad gráfica · Galería: sin «Pieza X de X», flechas laterales y controles en crema
Se quita el texto «Pieza X de X» de las tarjetas (el distintivo «Narrando ahora» se mantiene). Las flechas pasan de la barra inferior a los dos lados de la tarjeta central, centradas con ella (`#galeria-flechas`, mismo alto que `#galeria-pista`). Flechas y puntos pierden las burbujas de vidrio y van en crema con sombra suave, como el logo. Formato de las tarjetas sin cambios.

### 2026-12-05 · identidad gráfica · Visor 3D de la galería sin recortes y ampliación como antes
El encuadre del visor 3D solo miraba el alto, así que en tarjetas estrechas (galería, móvil) la peana se salía por los lados, sobre todo al hacer zoom. Ahora `calcularEncuadre()` en `pasajero.js` tiene en cuenta el ancho (peana incluida), se recalcula al cambiar el tamaño del visor y el zoom mínimo es el encuadre completo (nunca recorta). Se revierte el tamaño de la vista ampliada de la PR anterior: vuelve a 920 px de ancho como antes. Formato de las tarjetas sin cambios.

### 2026-12-05 · identidad gráfica · Bombilla nueva, logo e icono +50 %, visor ampliado sin recortes
Icono de modo calma = bombilla rellena (`web/marca/bombilla.png`, usada como máscara CSS `.bombilla` para heredar el color crema). Logo 84→126 px y botón de luz 36→54 px. Se elimina el aviso «Os contamos la historia de…» (la narración sigue; `siguienteNarracion` solo muestra aviso si hay texto). Vista ampliada de una tarjeta: ahora ocupa casi toda la pantalla (hasta 1500 px de ancho, debajo de la cabecera) y el visor 3D es mucho más grande. El zoom del visor (`zoomMinimo()` en `pasajero.js`) se recalcula según el tamaño del visor y llega solo hasta que la pieza llena el marco entera, para que no se recorte ni se vea el interior de la peana. Si se quiere zoom más profundo hay que bajar ese límite.

### 2026-12-05 · identidad gráfica · Cabecera del pasajero en las esquinas, sin degradado
Se quita el degradado oscuro de la cabecera (se leía como un bloque) y el ancho máximo centrado: el logo va pegado a la esquina superior izquierda y el contador + bombilla a la derecha, en escritorio y móvil. El contador muestra solo los minutos («29 min», sin «Próxima: parada»; el texto completo queda en el `title`) y se oculta cuando el tren está en estación. El botón del panel de audio pasa de «Escuchar la próxima parada» a «Escuchar narración». Pendiente: en la vista aérea (fondo beige) el crema se lee mal; solo lleva sombra suave.

### 2026-12-05 · identidad gráfica · Cabecera del pasajero sin bloque, en crema y con bombilla
La cabecera del pasajero ya no es una píldora de vidrio: solo logo (nuevo `web/marca/logo-crema.svg`), contador de próxima parada y botón de modo calma, todo en crema #F2EBE7, con un degradado oscuro muy suave arriba para que se lea sobre escenas claras. El botón pierde el texto «Modo calma» (queda `aria-label`/`title`) y su icono pasa de luna a **bombilla**. Se quitan los mensajes de «Próxima parada» (avisos de narración, aviso de «Escuchar la próxima parada» y la línea del panel de audio): el contador de la cabecera es el único, y ahora se ve también en móvil. Gestión no cambia.

### 2026-12-05 · identidad gráfica · Web del pasajero más compacta y minimalista
Pedido: menos información en pantalla y textos/cajas más pequeños. Cabecera más fina sin subtítulo y con «Modo calma» solo icono; tarjetas de la galería más pequeñas con texto recortado a 4 líneas (completo al ampliar); botones del visor solo icono (con texto al ampliar); flechas y puntos más pequeños; dock con etiqueta solo en la vista activa; panel de audio más pequeño sin la nota explicativa y sin nombres de paradas intermedias; avisos y etiquetas numeradas más discretos; textos de ayuda más cortos en `main.js`. Gestión no cambia. Probado en 1280×800 y 390×844.

### 2026-12-05 · identidad gráfica · Entradilla: logo más pequeño y la O se estira
El logo de la entradilla sale a la mitad de tamaño (`K0` en `entradilla.js`). El final ya no hace zoom a todo el logo: la «O» se estira a lo
ancho y a lo alto como un marco (los puntos de la derecha/abajo se desplazan +d y los de la izquierda/arriba −d, así que el grosor del aro y el
radio de las esquinas no cambian) y empuja «AG» hacia la izquierda y «RA» hacia la derecha hasta sacarlas de la pantalla, mientras su agujero
descubre la web. `app.js` recompilado.

### 2026-12-05 · bravotori · Web del pasajero: Liquid Glass, galería 3D y paseo con colisiones
La web del pasajero se rehace (gestión no cambia). Vista inicial: galería tipo coverflow con una tarjeta por ficha de
`contenidos.js` (visor 3D arriba con giro, zoom, Ampliar y Escuchar; título, parada asociada y texto abajo). Dock inferior
en píldora con Galería, Pasear, Vista aérea y Audio (panel con el viaje, «Escuchar la próxima parada» y narraciones sí/no).
Cabecera en píldora con el logo, la próxima parada y Modo calma. El paseo no atraviesa muebles ni paredes y tocar un
módulo abre su tarjeta en la galería. Tras 90 s sin uso se repite la entradilla y vuelve a la primera tarjeta.
Va apilada sobre la PR #7 (entradilla): se mantiene su entradilla al abrir y no hay pantalla de carga.
Recursos de marca (rectángulos redondeados en los 5 colores) copiados a `web/marca/recurso-*.svg`; el castaño es el favicon.
`app.js` recompilado.
### 2026-12-05 · identidad gráfica · Entradilla animada del logo
Al abrir la web del pasajero (y al volver al inicio por inactividad) un fondo marrón #663F34 muestra el logo 5, su «O» se transforma en la del
logo 6 y luego en la del logo 4 (dos filas) mientras la tinta beige se extiende desde la O invirtiendo los colores; después un zoom por el agujero
de la O descubre la web y entonces aparece la pantalla de bienvenida. Dura unos 5 s y se salta tocando. Para que no parpadee la web antes de que
cargue el JavaScript, `web/index.html` lleva un `<div id="entradilla">` marrón que cubre la pantalla desde el primer pintado. Los logos originales
están en `web/marca/`. `volverAlInicio` en `main.js` reinicia la web ya tapada por el fundido. `app.js` recompilado.
### 2026-12-05 · identidad gráfica · Tipografía e identidad visual en la UI
Tipografías oficiales (`web/fuentes/`): Monument Extended para títulos, números y etiquetas y Basier Square para el texto. Paleta con los hex
del manual (#663F34, #F2EBE7, #222223, #7BA4DB, #B4A91F): el azul marca la pieza activa y los puntos de interés del viaje, el oliva resalta
el aviso. Botones, selectores y paneles redondeados. El logo (`web/marca/logo-marron.svg`) sustituye al texto «ÁGORA» en la cabecera y en la
bienvenida (el texto sigue ahí para lectores de pantalla). La etiqueta activa se invierte porque el naranja ya no es de la identidad.
El color del mapa y de los gráficos en `main.js` pasa a #663F34. No cambia ninguna lógica ni id.
### 2026-12-05 · bravotori · Repositorio ordenado en carpetas
Raíz limpia (README, CLAUDE.md, NOTAS.md). La web pasa a `web/` (se publica tal cual), el código fuente
de `_fuente/` a `codigo/` y las guías a `docs/` (`LEEME.md` ahora es `docs/USO_WEB.md`). Quitado
`netlify.toml`: publicamos con GitHub Pages. Las direcciones públicas no cambian.

### 2026-12-05 · bravotori · Sin personas, vista aérea en sección y web más fluida
- Quitadas las personas (marcadores de ocupación) de las dos webs, a petición del equipo.
- Vista aérea: antes se escondían las caras según el ángulo y desaparecía el techo, y quedaba raro.
  Ahora el vagón tiene carcasa exterior de 100 mm y se corta siempre a 1,10 m (cambio madera/crema)
  con la sección pintada en oscuro, como una maqueta seccionada. Los módulos no se cortan.
  En los `.glb` la sección se pinta sola si las paredes son sólidos cerrados.
- Rendimiento: solo se dibuja cuando algo cambia, resolución máxima 1,5x, 4 luces en vez de 7,
  raíles y focos como instancias, y la cámara aérea ya no baja a ras de suelo.
- La web acepta `.glb` comprimidos con meshopt (también con doble clic). Nueva guía de modelos.

### 2026-12-05 · bravotori · Evitar que la caché del navegador rompa la web tras publicar
Tras fusionar la separación de webs, algunos navegadores usaban el `app.js` antiguo (guardado en caché
unos 10 minutos por GitHub Pages) con el `index.html` nuevo, y la web dejaba de cargar. Ahora el
despliegue añade `?v=<commit>` a `app.js`, `estilos.css` y `contenidos.js` en las páginas publicadas.
En el repositorio los HTML siguen sin `?v=` (no hace falta tocarlos a mano).

### 2026-12-05 · bravotori · Separar web del pasajero y de gestión, con controles táctiles
La web única con selector Pasajero/Gestión pasa a ser dos páginas: la raíz para el pasajero (pantalla táctil
del asiento) y `/gestion/` para el personal. Comparten `app.js`, estilos, contenidos y modelos.
En pasajero se quitan WASD, la cruceta, el control del viaje y "Cargar modelo"; se añaden toque para ir,
pellizco, pantalla de bienvenida, botón Inicio y reinicio por inactividad. Gestión puede mandar el viaje,
el ambiente y la distribución a la web del pasajero si ambas están abiertas en el mismo navegador.

### 2026-12-05 · bravotori · README explicativo del proyecto
El README ahora explica el concepto ÁGORA y el gemelo. Las instrucciones de colaboración pasan a COLABORAR.md.

### 2026-12-05 · bravotori · Versión inicial
Subido el prototipo del gemelo, README de colaboración, CLAUDE.md, esta bitácora y el despliegue automático.
