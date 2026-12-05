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
  Desde ahí, **Ver web del pasajero** abre la otra en una pestaña; esa pestaña sigue el viaje,
  el perfil de ambiente y la distribución que se elijan en gestión.

## Controles
**Pasajero (táctil, también funciona con ratón):**
- Al entrar (tras la entradilla del logo) se ve la **Galería**: una tarjeta por pieza. Desliza con el dedo, usa las
  flechas o los puntos de abajo. Arriba de cada tarjeta, la pieza en 3D: gírala con el dedo y pellizca para acercar;
  **Ampliar** la muestra a pantalla grande y **Escuchar** lee su audioguía.
- Barra inferior (dock): **Galería**, **Pasear**, **Vista aérea** (sección a 1,10 m) y **Audio** (narración de la ruta).
- Pasear: tocar el suelo para ir a ese punto, arrastrar para mirar, pellizcar para avanzar o retroceder. No se atraviesan
  los muebles ni las paredes. Tocar una pieza (en el paseo o en la vista aérea) abre su tarjeta en la galería.
- Audio: progreso del viaje, «Escuchar la próxima parada» y activar o quitar las narraciones automáticas.
- Tras 90 segundos sin tocar la pantalla se repite la entradilla y vuelve a la primera tarjeta de la galería.
- El viaje avanza solo (o lo marca gestión); el pasajero no puede pararlo.

**Gestión (escritorio):**
- Vista aérea: arrastrar para girar, rueda para acercar, clic derecho para desplazar.
- Paseo: arrastrar para mirar, flechas o WASD (o los botones de pantalla) para andar,
  rueda para avanzar, clic en el suelo para ir a ese punto.
- Barra inferior: iniciar/pausar el viaje, velocidad de simulación y clic en la barra para saltar a un momento.

## Qué es real y qué es simulado
El modelo 3D, las fichas y la interacción son reales. El viaje, la posición GPS, los sensores
(ocupación, CO2, temperatura, humedad, consumo) y el mantenimiento son **datos simulados** con reglas
sencillas. En la versión real llegarían de la red IoT del vagón sin cambiar la interfaz.

## Para quien programe (opcional)
El código fuente está en `codigo/`. Para recompilar `web/app.js`:
`cd codigo`, `npm install` y luego `npm run build`.
