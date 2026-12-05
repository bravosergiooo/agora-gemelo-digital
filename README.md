# ÁGORA · Gemelo digital

Prototipo web del gemelo digital del vagón cultural ÁGORA. Cómo abrirlo, editar contenidos y poner
vuestro modelo 3D: ver [LEEME.md](LEEME.md).

**Web publicada:** _(el enlace aparece en la pestaña Actions o en Settings > Pages tras el primer despliegue)_

## Cómo colaborar (dos personas, cada una con su Claude)

### 1. Dar acceso al compañero (lo hace quien creó el repositorio, una sola vez)
1. En GitHub, abrid este repositorio > **Settings** > **Collaborators** > **Add people**.
2. Escribid el usuario de GitHub del compañero y enviad la invitación.
3. El compañero acepta la invitación desde el correo o desde https://github.com/notifications.

### 2. Conectar GitHub en Claude (cada uno en su cuenta)
1. Entrad en https://claude.ai/connect-github e iniciad sesión con vuestra cuenta de GitHub.
2. Si os lo pide, instalad la app de Claude en GitHub y dadle acceso a este repositorio.
3. En vuestro proyecto de Claude, añadid este repositorio y pedidle los cambios con normalidad
   ("cambia el texto de la parada de Vigo", "añade un sensor de ruido"...).

### 3. Trabajar mediante pull requests
- Nadie sube directamente a `main`. Cada cambio va en una **rama** y se propone con una **pull request (PR)**.
- Claude crea la rama y la PR por vosotros; las instrucciones que sigue están en [CLAUDE.md](CLAUDE.md).
- **Contexto compartido:** antes de trabajar, cada Claude descarga lo último de `main` y lee [NOTAS.md](NOTAS.md); al terminar, anota ahí lo que hizo. Así el Claude de cada uno sabe lo que hizo el otro.
- En cada PR, GitHub comprueba automáticamente que el código compila (marca verde ✓).
- El otro compañero revisa la PR (pestaña **Files changed**) y, si está bien, pulsa **Merge**.
- Al fusionar en `main`, la web pública se actualiza sola en uno o dos minutos.
- Para no pisaros: una PR por tema, y si los dos vais a tocar el mismo archivo, avisaos antes.

## Estructura
| Ruta | Qué es |
|---|---|
| `index.html`, `estilos.css` | Página y estilos |
| `contenidos.js` | Textos, paradas, distribuciones y fichas (editable a mano) |
| `_fuente/src/` | Código fuente; genera `app.js` con `npm run build` |
| `app.js` | Código compilado (no editar a mano) |
| `modelos/` | Modelos `.glb` del vagón |
| `draco/` | Decodificador 3D de terceros |
