# ÁGORA · Gemelo digital (prototipo web)

## Abrirlo
Todo lo de la web está en la carpeta `web/`.
- **Publicada:** https://bravosergiooo.github.io/agora-gemelo-digital/ (se actualiza sola al fusionar en `main`).
  Así sí se cargan solos los `.glb` de `web/modelos/`.
- **En vuestro ordenador:** doble clic en `web/index.html` (Chrome o Edge). Funciona todo menos la carga
  automática de los modelos de `web/modelos/`: para ver vuestro modelo, abrid `web/gestion/index.html`
  y usad el botón **Cargar modelo** o arrastrad el `.glb` encima de la página.

## Cambiar textos, paradas, distribuciones o piezas
Todo está en `web/contenidos.js`. Se abre con el Bloc de notas (o VS Code), se cambia lo que hay entre
comillas y se guarda. Recargad la página para verlo. Respetad comas, comillas y llaves.
- Audio propio para una ficha: guardad el MP3 en una carpeta `web/media/` y poned `audio: "media/horreo.mp3"`.
  Sin audio, la web lee el texto con la voz del navegador.
- Foto: `imagen: "media/horreo.jpg"`.

## Poner vuestro modelo 3D
Antes de exportar, leed [GUIA_MODELOS.md](GUIA_MODELOS.md): cómo aligerar el modelo para que vaya fluido.
1. En Fusion, nombrad cada módulo expositivo `MOD_01_...`, `MOD_02_...` (el número debe coincidir con
   el `id` de su ficha en `web/contenidos.js`).
2. Exportad a FBX, abrid en Blender, simplificad y exportad como **glTF Binary (.glb)**.
   **Sin compresión Draco** (si la activáis, el archivo solo se verá publicado, no con doble clic).
3. Guardadlo como `web/modelos/vagon.glb` (y si queréis, cada distribución en `web/modelos/modulos_estandar.glb`,
   `web/modelos/modulos_evento.glb`).
4. La web escala sola de mm o cm a metros, centra el vagón y pone el tren a lo largo.
   Si el modelo no trae módulos `MOD_`, se mantienen los módulos de prueba encima de vuestra carcasa.

## Dos webs
- **Pasajero** (`web/index.html`, la dirección principal): para la pantalla táctil del asiento.
- **Gestión** (`web/gestion/index.html`, la dirección principal + `/gestion/`): herramienta interna, para escritorio.
  Desde ahí, **Abrir pantalla pasajero ↗** abre la otra en una pestaña; esa pestaña sigue el viaje, la escena e
  intensidad de luz, la distribución y los avisos que se lancen en gestión. El testigo «● Pantalla de sala conectada»
  de la cabecera se enciende cuando la web del pasajero está abierta en el mismo navegador.

## Controles
**Pasajero (táctil, también funciona con ratón):**
- Al entrar (tras la entradilla del logo) se ve la **Galería**: una tarjeta por pieza. Desliza con el dedo, usa las
  flechas o los puntos de abajo. Arriba de cada tarjeta, la pieza en 3D: gírala con el dedo y pellizca para acercar;
  **Ampliar** la muestra a pantalla grande y **Escuchar** lee su audioguía.
- Barra inferior (dock): **Galería**, **Pasear**, **Vista aérea** (sección a 1,10 m) y **Audio** (narración de la ruta).
- Pasear: tocar el suelo para ir a ese punto, arrastrar para mirar, pellizcar para avanzar o retroceder. No se atraviesan
  los muebles ni las paredes. Tocar una pieza (en el paseo o en la vista aérea) abre su tarjeta en la galería.
- Audio: progreso del viaje, «Escuchar narración» y activar o quitar las narraciones automáticas.
- Unos 20 minutos antes de cada parada sale arriba una **píldora** «Próxima parada · Ciudad · Pieza» con **Ver pieza**,
  **Escuchar** y **×**. No tapa nada ni mueve la cámara; el módulo y su número se resaltan suavemente. Se oculta sola al
  salir de la estación. La voz solo arranca sola a velocidad x1 y fuera del modo calma (en calma tampoco late).
- Tras 90 segundos sin tocar la pantalla se repite la entradilla y vuelve a la primera tarjeta de la galería.
- El viaje avanza solo (o lo marca gestión); el pasajero no puede pararlo.

**Gestión (escritorio, centro de control sin scroll):**
- El vagón se ve en maqueta blanca (clay), en vista aérea seccionada a 1,10 m: arrastrar para girar, rueda para acercar,
  clic derecho para desplazar. No hay paseo.
- Barra de **capas** arriba (teclas 1 a 5): General · Iluminación · Módulos · Materiales · Clima. Cada capa tiñe en el 3D
  solo sus elementos (se pueden pulsar) y los paneles muestran solo sus datos y controles:
  - General: ocupación, CO₂, temperatura/humedad y consumo, mapa del viaje y registro.
  - Iluminación (ámbar): raíles de 48 V y focos; escenas Día/Noche/Calma TEA, intensidad y consumo lumínico.
  - Módulos (castaño): distribución, lista e inspector de módulos y «Lanzar aviso de próxima estación» al pasajero.
  - Materiales (verde → naranja): cada pieza coloreada según su desgaste; pulsar una fila la enfoca en el 3D.
  - Clima (azul): conductos y sensores; gráficas de CO₂, temperatura y consumo e interruptor de ventilación reforzada.
- Barra inferior: iniciar/pausar, velocidad x1 (tiempo real), x10 o x60, estación anterior/siguiente y clic en una
  estación o en la línea para saltar.

## Qué es real y qué es simulado
El modelo 3D, las fichas y la interacción son reales. El viaje, la posición GPS, los sensores
(ocupación, CO2, temperatura, humedad, consumo) y el mantenimiento son **datos simulados** con reglas
sencillas. En la versión real llegarían de la red IoT del vagón sin cambiar la interfaz.

## Para quien programe (opcional)
El código fuente está en `codigo/`. Para recompilar `web/app.js`:
`cd codigo`, `npm install` y luego `npm run build`.
