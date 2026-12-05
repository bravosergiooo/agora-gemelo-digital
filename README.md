# ÁGORA · Vagón cultural modular y su gemelo digital

**Web del pasajero:** https://bravosergiooo.github.io/agora-gemelo-digital/  
**Web de gestión (interna):** https://bravosergiooo.github.io/agora-gemelo-digital/gestion/

ÁGORA es un proyecto universitario de diseño de producto: el diseño interior de un **vagón
cultural y museístico** que viaja integrado en trenes regulares de alta velocidad, y la réplica
digital interactiva que lo acompaña.

## La idea

Los trayectos largos en tren son tiempo muerto. ÁGORA propone convertir uno de cada tres coches
en un pequeño museo itinerante que cuenta el territorio que se está atravesando: sus pueblos, su
patrimonio, su paisaje y su gente.

- **Plataforma:** coche de pasajeros del **Siemens Velaro Novo**, vaciado y reconfigurado.
  Interior útil de unos 23,8 m de largo y 2,8 m de ancho a la altura del suelo.
- **Proporción 1:2:** un vagón temático por cada dos convencionales, para no reducir la capacidad
  ni la frecuencia del servicio.
- **Sistema genérico:** no está atado a una ruta. La exposición es modular y se reconfigura para
  cada trayecto. El **Eje Atlántico gallego** (A Coruña · Santiago · Vigo) se usa solo como caso
  de ejemplo.

## El vagón-museo (físico)

### Flujo de "válvula de Tesla"
El mobiliario expositivo se dispone **en zigzag**, imitando la geometría de una válvula de Tesla.
Se crean **remansos laterales** donde el visitante se detiene a observar maquetas, objetos o
pantallas, mientras el **pasillo central queda siempre libre** para quien solo cruza el coche y
para la evacuación. Los vestíbulos de entrada de cada extremo (1,5 m) quedan despejados.

### Rejilla a 45°
Todo el suelo se organiza sobre un **bastidor metálico** con una cuadrícula de celdas de
495 × 495 mm **girada 45°** respecto al eje del tren (paso de 350 mm entre centros). Cada celda
admite un módulo expositivo o una baldosa de suelo. Contra las paredes se rematan con medios
módulos triangulares. Así la misma estructura permite muchas distribuciones distintas
(estándar, evento, vacía...).

### Techo técnico
En la bóveda se integran un **tamiz de techo** y una **retícula de raíles electrificados de
48 V** que repite la rejilla a 45° del suelo, con focos orientables y superficies acústicas y de
proyección. Se garantiza una altura libre mínima de 1,95 m en todo el recorrido.

### Dos estratos de material
El espacio se divide horizontalmente a **1.050 mm**, la cota inferior de las ventanas:
- **Por debajo, madera de castaño:** estrato cálido, táctil y expositivo, donde se toca y se mira de cerca.
- **Por encima, blanco roto y crema:** estrato luminoso que amplía visualmente un espacio estrecho.

## El gemelo digital

Una réplica web en 3D del vagón, accesible desde cualquier navegador. Son dos webs que comparten el
mismo modelo y los mismos contenidos:

### Web del pasajero
Pensada para las pantallas táctiles de los asientos convencionales: personas con movilidad reducida o
que prefieren no levantarse. Se maneja solo con el dedo (tocar, arrastrar y pellizcar) y funciona
como un kiosco: si nadie la usa durante un rato, vuelve sola al inicio.
- **Vista aérea** del vagón y **paseo** en primera persona.
- **Fichas de cada pieza** con texto, imagen y audio (o lectura en voz alta).
- **Narración geolocalizada:** unos 20 minutos antes de cada parada se ilumina y se narra la pieza
  relacionada con esa ciudad.
- **Modo calma**, para una experiencia con menos estímulos.

### Web de gestión
Herramienta interna para el personal del tren:
- Estado del viaje: velocidad, posición y puertas.
- **Sensores ambientales:** ocupación, CO₂, temperatura, humedad y consumo.
- **Control** de la distribución de módulos y de escenas de iluminación (Día, Noche, Calma para
  personas con TEA), ventilación reforzada y aviso a la próxima estación.
- **Mantenimiento predictivo** de las piezas y registro de eventos.

> El modelo, las fichas y la interacción son reales. El viaje, el GPS y los sensores son **datos
> simulados**. En un servicio real llegarían de la red IoT del vagón sin cambiar la interfaz.

## Estado del proyecto
- Prototipo web del gemelo funcionando, con un vagón generado a partir de las medidas del proyecto.
- Textos y piezas de ejemplo en `web/contenidos.js`, pendientes de revisar.
- Pendiente: sustituir el vagón generado por el modelo de Autodesk Fusion exportado a `.glb`.

El día a día del proyecto se apunta en [NOTAS.md](NOTAS.md).

## Contenido del repositorio
```
README.md · CLAUDE.md · NOTAS.md    lo primero que hay que leer
web/                                 la web tal cual se publica
  index.html                         web del pasajero (doble clic para abrirla)
  gestion/index.html                 web de gestión
  contenidos.js                      textos, paradas, distribuciones y fichas (se edita a mano)
  estilos.css                        estilos
  modelos/                           modelos .glb del vagón
  app.js                             código compilado (no editar a mano)
  draco/                             decodificador 3D de terceros (no tocar)
codigo/                              código fuente (three.js); genera web/app.js con npm run build
docs/                                guías: uso de la web, modelos 3D, colaboración
```

Cómo abrirlo en local, cambiar textos o cargar el modelo 3D: [docs/USO_WEB.md](docs/USO_WEB.md).
Cómo preparar el modelo 3D: [docs/GUIA_MODELOS.md](docs/GUIA_MODELOS.md).

## Colaborar
Trabajamos dos personas, cada una con su Claude, mediante pull requests. Al fusionar en `main`,
la web se actualiza sola. Los pasos están en [docs/COLABORAR.md](docs/COLABORAR.md), y las reglas que sigue
Claude en [CLAUDE.md](CLAUDE.md).
