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
- `index.html`: web del **pasajero** (pantalla táctil del asiento). `gestion/index.html`: web de **gestión**
  (usa `<base href="../">`). Las dos cargan el mismo `app.js`; `<body data-app>` dice cuál es.
- `estilos.css`: estilos de las dos webs (lo táctil va bajo `body.modo-pasajero`).
- `contenidos.js`: textos, paradas, distribuciones y fichas de módulos (editable a mano).
- `_fuente/src/*.js`: código fuente (three.js). **No edites `app.js` a mano**: se genera con
  `cd _fuente && npm install && npm run build`. Si cambias `_fuente/`, recompila y sube también `app.js`
  para que siga funcionando al abrir `index.html` con doble clic.
- `modelos/`: modelos `.glb` (sin compresión Draco). Módulos nombrados `MOD_01_...` según su `id` en `contenidos.js`.
- `draco/`: decodificador de terceros, no tocar.

## Despliegue
Al fusionar en `main`, GitHub Actions compila y publica la web (ver `.github/workflows/desplegar.yml`).
En cada pull request la misma acción comprueba que el código compila.
