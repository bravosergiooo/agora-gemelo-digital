# Bitácora compartida del gemelo digital

Memoria común de los dos Claude (y de las dos personas). Cada Claude la lee **antes** de trabajar y
añade una entrada **en la misma pull request** de cada cambio. Lo más reciente, arriba.

## Estado actual
- Dos webs con el mismo código: **pasajero** en la raíz (`index.html`, pantalla táctil del asiento, modo kiosco)
  y **gestión** en `gestion/index.html` (escritorio, uso interno). Sin enlace de pasajero a gestión.
- Prototipo web funcionando: vista aérea, paseo, fichas de módulos, viaje y sensores simulados.
- Contenidos editables en `contenidos.js`. Modelo 3D real pendiente de exportar a `modelos/vagon.glb`.
- Publicación automática en GitHub Pages al fusionar en `main`.

## Decisiones tomadas
- Repositorio público + GitHub Pages (gratis, enlace abierto a cualquiera).
- Todo cambio va por pull request; nadie sube directo a `main`.
- `app.js` se genera desde `_fuente/` (no se edita a mano).
- Un solo `app.js` para las dos webs: cada página dice cuál es con `<body data-app="pasajero|gestion">`.
  `gestion/index.html` usa `<base href="../">` para reutilizar `app.js`, `estilos.css`, `contenidos.js`, `modelos/`.
  Si añadís un botón que solo existe en una web, enlazadlo con `on('#id', ...)` (no falla si no está).
- Web del pasajero solo táctil: sin teclado WASD ni cruceta, botones de 48 px o más, nada depende de hover.
  Tocar el suelo = ir, arrastrar = mirar, pellizcar = acercar/avanzar. Tras 90 s sin uso vuelve al inicio.
- El pasajero no controla el viaje: con gestión abierta en el mismo navegador la sigue (BroadcastChannel);
  si no, reproduce un viaje de demostración en bucle. En el tren real lo daría el servidor del vagón.

## Pendiente / ideas
- Exportar el modelo de Fusion a `.glb` y nombrar los módulos `MOD_01_...`.
- Probar la web del pasajero en una tableta o pantalla táctil real (gestos y tamaño de botones).
- Gestión es pública si alguien conoce la URL: para un uso real haría falta inicio de sesión.

## Registro de cambios
<!-- Formato: ### AAAA-MM-DD · quién · título de la PR
     Qué se cambió, por qué, y qué debe saber quien venga después. -->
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
