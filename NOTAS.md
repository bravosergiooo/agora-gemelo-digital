# Bitácora compartida del gemelo digital

Memoria común de los dos Claude (y de las dos personas). Cada Claude la lee **antes** de trabajar y
añade una entrada **en la misma pull request** de cada cambio. Lo más reciente, arriba.

## Estado actual
- Prototipo web funcionando: vista aérea, paseo, fichas de módulos, viaje y sensores simulados.
- Contenidos editables en `contenidos.js`. Modelo 3D real pendiente de exportar a `modelos/vagon.glb`.
- Publicación automática en GitHub Pages al fusionar en `main`.

## Decisiones tomadas
- Repositorio público + GitHub Pages (gratis, enlace abierto a cualquiera).
- Todo cambio va por pull request; nadie sube directo a `main`.
- `app.js` se genera desde `_fuente/` (no se edita a mano).

## Pendiente / ideas
- Exportar el modelo de Fusion a `.glb` y nombrar los módulos `MOD_01_...`.

## Registro de cambios
<!-- Formato: ### AAAA-MM-DD · quién · título de la PR
     Qué se cambió, por qué, y qué debe saber quien venga después. -->
### 2026-12-05 · bravotori · README explicativo del proyecto
El README ahora explica el concepto ÁGORA y el gemelo. Las instrucciones de colaboración pasan a COLABORAR.md.

### 2026-12-05 · bravotori · Versión inicial
Subido el prototipo del gemelo, README de colaboración, CLAUDE.md, esta bitácora y el despliegue automático.
