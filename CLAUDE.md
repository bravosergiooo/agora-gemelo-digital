# Instrucciones para Claude en este repositorio

Proyecto universitario ÁGORA: gemelo digital web de un vagón cultural modular (Siemens Velaro Novo).
Lo editan dos personas, cada una con su propio Claude. Responde siempre en español.

## Cómo trabajar
- Nunca subas cambios directamente a `main`: crea una rama (`nombre/descripcion-corta`) y abre una pull request.
- Una pull request por tema, pequeña y con una descripción clara de qué cambia y cómo probarlo.
- Antes de empezar, actualiza tu rama con `main` para no pisar el trabajo del compañero.

## Estructura
- `index.html`, `estilos.css`: página y estilos.
- `contenidos.js`: textos, paradas, distribuciones y fichas de módulos (editable a mano).
- `_fuente/src/*.js`: código fuente (three.js). **No edites `app.js` a mano**: se genera con
  `cd _fuente && npm install && npm run build`. Si cambias `_fuente/`, recompila y sube también `app.js`
  para que siga funcionando al abrir `index.html` con doble clic.
- `modelos/`: modelos `.glb` (sin compresión Draco). Módulos nombrados `MOD_01_...` según su `id` en `contenidos.js`.
- `draco/`: decodificador de terceros, no tocar.

## Despliegue
Al fusionar en `main`, GitHub Actions compila y publica la web (ver `.github/workflows/desplegar.yml`).
En cada pull request la misma acción comprueba que el código compila.
