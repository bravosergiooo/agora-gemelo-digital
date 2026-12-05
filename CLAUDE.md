# Instrucciones para Claude en este repositorio

Proyecto universitario ÁGORA: gemelo digital web de un vagón cultural modular (Siemens Velaro Novo).
Lo editan dos personas, cada una con su propio Claude. Responde siempre en español.

## Antes de empezar cualquier tarea (obligatorio)
1. Trae lo último de GitHub (`git fetch` y parte de `origin/main` actualizado) para tener los cambios del compañero.
2. Lee `NOTAS.md` entero: es la memoria compartida entre los dos Claude.
3. Mira las pull requests abiertas (`gh api repos/{owner}/{repo}/pulls`) por si la otra persona está
   tocando lo mismo; si es así, avísalo antes de cambiar esos archivos.

## Al terminar cada cambio (obligatorio)
- En la misma pull request, añade una entrada arriba del "Registro de cambios" de `NOTAS.md`
  (fecha, quién, qué y por qué) y actualiza "Estado actual", "Decisiones" o "Pendiente" si cambian.

## Cómo trabajar
- Nunca subas cambios directamente a `main`: crea una rama (`nombre/descripcion-corta`) y abre una pull request.
- Una pull request por tema, pequeña y con una descripción clara de qué cambia y cómo probarlo.
- Antes de empezar, actualiza tu rama con `main` para no pisar el trabajo del compañero.

## Estructura
En la raíz solo van `README.md`, `CLAUDE.md` y `NOTAS.md`. No añadas archivos sueltos a la raíz.
- `web/`: la web tal cual se publica (todo lo que haya dentro se publica).
  - `web/index.html`: web del **pasajero** (pantalla táctil del asiento). `web/gestion/index.html`: web de
    **gestión** (usa `<base href="../">`). Las dos cargan el mismo `app.js`; `<body data-app>` dice cuál es.
  - `web/estilos.css`: estilos de las dos webs (lo táctil va bajo `body.modo-pasajero`).
  - `web/contenidos.js`: textos, paradas, distribuciones y fichas de módulos (editable a mano).
  - `web/modelos/`: modelos `.glb` (ver `docs/GUIA_MODELOS.md`). Módulos `MOD_01_...` según su `id` en `contenidos.js`.
  - `web/draco/`: decodificador de terceros, no tocar. Imágenes, audios o recursos de marca: `web/media/`, `web/marca/`.
- `codigo/src/*.js`: código fuente (three.js). **No edites `web/app.js` a mano**: se genera con
  `cd codigo && npm install && npm run build`. Si cambias `codigo/`, recompila y sube también `web/app.js`
  para que siga funcionando al abrir `web/index.html` con doble clic.
- `docs/`: guías para personas (uso de la web, modelos 3D, colaboración).

## Despliegue
Al fusionar en `main`, GitHub Actions compila y publica la web (ver `.github/workflows/desplegar.yml`).
En cada pull request la misma acción comprueba que el código compila.
