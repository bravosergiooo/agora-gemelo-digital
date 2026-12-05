# Bitácora compartida del gemelo digital

Memoria común de los dos Claude (y de las dos personas). Cada Claude la lee **antes** de trabajar y
añade una entrada **en la misma pull request** de cada cambio. Lo más reciente, arriba.

## Estado actual
- Dos webs con el mismo código: **pasajero** en `web/index.html` (dirección principal, pantalla táctil del asiento, modo kiosco)
  y **gestión** en `web/gestion/index.html` (escritorio, uso interno). Sin enlace de pasajero a gestión.
- Prototipo web funcionando: vista aérea, paseo, fichas de módulos, viaje y sensores simulados.
- Contenidos editables en `contenidos.js`. Modelo 3D real pendiente de exportar a `modelos/vagon.glb`.
- Publicación automática en GitHub Pages al fusionar en `main`.
- Identidad visual aplicada a la UI: marrón #663F34 + beige, **Hanken Grotesk** (texto) y **Unbounded** (títulos), botones en píldora.

## Decisiones tomadas
- Repositorio público + GitHub Pages (gratis, enlace abierto a cualquiera).
- Todo cambio va por pull request; nadie sube directo a `main`.
- `web/app.js` se genera desde `codigo/` (no se edita a mano). Estructura: `web/`, `codigo/`, `docs/`.
- Sin personas en el modelo. Vista aérea = sección fija a 1,10 m (`CORTE` en `vagon.js`).
- Un solo `app.js` para las dos webs: cada página dice cuál es con `<body data-app="pasajero|gestion">`.
  `web/gestion/index.html` usa `<base href="../">` para reutilizar `app.js`, `estilos.css`, `contenidos.js`, `modelos/`.
  Si añadís un botón que solo existe en una web, enlazadlo con `on('#id', ...)` (no falla si no está).
- Web del pasajero solo táctil: sin teclado WASD ni cruceta, botones de 48 px o más, nada depende de hover.
  Tocar el suelo = ir, arrastrar = mirar, pellizcar = acercar/avanzar. Tras 90 s sin uso vuelve al inicio.
- El pasajero no controla el viaje: con gestión abierta en el mismo navegador la sigue (BroadcastChannel);
  si no, reproduce un viaje de demostración en bucle. En el tren real lo daría el servidor del vagón.

- Tipografías autoalojadas en `web/fuentes/` (licencia OFL, sin depender de Google Fonts). Los colores y las fuentes están como
  variables al inicio de `estilos.css` (`--castano`, `--crema`, `--fuente-texto`, `--fuente-titulo`...): se cambian en un solo sitio.
- **Monument Extended** no se sube al repositorio (es de pago y el repo es público): `Unbounded` hace de sustituta en los títulos.
  Si hay licencia web, añadir su `@font-face` y cambiar `--fuente-titulo`.

## Pendiente / ideas
- Entradilla animada del logo (fondo #663F34: recurso 5 → su "O" se transforma en el 6 → en el 4 → la "O" crece y deja ver la web
  por el agujero). Falta recibir los SVG del logo; irá en `web/marca/` y en una PR aparte.
- Sustituir los tonos aproximados por los hex exactos del `.ase` de Pantone (4105 C, 9285 C, 659 C, 7766 C, Neutral Black C):
  hoy solo el marrón (#663F34) es oficial; beige, línea y gris están ajustados a ojo.
- Exportar el modelo de Fusion a `web/modelos/vagon.glb` y nombrar los módulos `MOD_01_...`.
- Probar la web del pasajero en una tableta o pantalla táctil real (gestos y tamaño de botones).
- Gestión es pública si alguien conoce la URL: para un uso real haría falta inicio de sesión.

## Registro de cambios
<!-- Formato: ### AAAA-MM-DD · quién · título de la PR
     Qué se cambió, por qué, y qué debe saber quien venga después. -->
### 2026-12-05 · identidad gráfica · Tipografía e identidad visual en la UI
Nuevas tipografías autoalojadas (`web/fuentes/`): Hanken Grotesk para el texto y Unbounded para el nombre, títulos, números y
etiquetas. Paleta basada en el marrón #663F34 con beige cálido; botones, selectores y paneles redondeados; la etiqueta activa de
una pieza se invierte (beige con aro marrón) porque el naranja ya no forma parte de la identidad. Pantalla de bienvenida sobre
marrón. El color del mapa y de los gráficos en `main.js` pasa a #663F34 (y `app.js` recompilado). No cambia ninguna lógica ni id.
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
