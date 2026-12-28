# TODO

## Regla determinista de API pública (pendiente)

**Objetivo.** Detectar métodos `public` de `src/` cuyo único consumidor sea su
propia clase o los tests, para convertirlos en privados o eliminarlos.

**Definición acordada de API pública.**

- Lo exportado mediante `exports` en `package.json`.
- Lo alcanzable de forma transitiva desde los scripts no-test de `package.json`.

**Por qué no se implementa ahora.**

- El package es `private` y no tiene `exports` ni paso de build (`dist`).
- No está decidido qué se expone: si un facade que oculte las factories o
  exportar las factories necesarias.
- Los scripts actuales analizan `src` como datos (TypeScript compiler API), no
  lo importan en runtime.

Revisar cuando se defina la superficie pública de `src/`.

**Pistas ya detectadas para cuando se retome.**

- `MonotonicPathSequence` no se usa en ningún sitio (fichero con typo:
  `MonoliticPathSequence.ts`).
- Métodos solo ejercitados por tests: `CoordinateStep.isParallel`,
  `CoordinateStep.isFirstQuadrantStep`, `CoordinateStep.toReversed`,
  `CoordinateDiff.isFirstQuadrant`, `Area.isVertex`.

**Borrador de implementación.**

- Parsear `package.json` y resolver los ficheros de entrada (`exports` +
  scripts no-test).
- Construir el grafo de imports transitivo.
- Buscar call sites de los métodos públicos con el AST.
- Colocarlo en `analyze-oop` o en un `scripts/check-public-api.mjs`; no en
  ESLint, porque necesita el grafo de imports y el `package.json`.

## Smells para `analyze-oop` (no deterministas)

- Lógica de pasos de un `while` que podría moverse a `next()` o
  `[Symbol.iterator]()`.
- Estado de iteración guardado en campos de la instancia en lugar de dentro
  del generador (rompe la re-iterabilidad).

Ya están aplicados en el código (`MonotonicPath.findOverlappedPaths` drena
`PathCutsIterable` y el estado de iteración vive dentro del generador). Queda
solo decidir si construir un detector en `analyze-oop` y con qué heurística.
