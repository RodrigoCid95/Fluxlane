# Fluxlane — instrucciones para Claude Code

## Exploración del código
- Antes de buscar con grep o leer archivos para ubicar algo, consulta `graphify-out/GRAPH_REPORT.md` y usa
  `graphify query "<pregunta>"` o `graphify path "<A>" "<B>"`. Lee solo lo que el grafo señale.
- `package/injects/` se inyecta con esbuild (ver `package/lib/generate.js`): el grafo no siempre une un global con
  quien lo define.
- Al terminar cambios de código: `graphify update .` (no usa ningún modelo).

## Pruebas
- `npm test` en la raíz.

## Planes
- Los documentos `fluxlanefase*.md` y `fluxlanetests.md` de la raíz son los planes; `fluxlanefase4madurez.md` es el
  vigente.
