# Plan: descomposición de tracks en paths

## Objetivo

Dado un conjunto de tracks ya almacenados y un track nuevo, preparar las
estructuras de datos necesarias para que la capa de base de datos pueda:

- trocear los tramos que se solapan y los que no,
- insertar los paths nuevos,
- eliminar los paths existentes que han quedado partidos,
- reconstruir cualquier track como una secuencia ordenada de paths con
  dirección.

La librería no persiste nada ni consulta la base de datos. Solo construye
estructuras que facilitan implementar esa operación de forma eficiente.

## Modelo acordado

- `Path` es la unidad atómica e indirigida. Dos paths con la misma geometría
  recorrida en sentidos opuestos son el mismo path.
- `Track` es una secuencia ordenada de `PathReference` (un path y una
  dirección). La dirección pertenece al track, no al path.
- Un `Path` puede contener varios `MonotonicPath`; los cambios de dirección no
  cortan el path.
- Un path solo se corta en los puntos donde deja de haber solape con el track
  nuevo. Como consecuencia, un `MonotonicPath` puede quedar partido en dos.
- Un cruce sin solape no corta ningún path.
- Los paths existentes son disjuntos entre sí salvo, a lo sumo, por el vértice
  inicial o final.
- "Solape" es lo que obtiene `MonotonicPath.findOverlappedPaths`, con
  tolerancias configurables de distancia y ángulo.
- El primer track se guarda entero como un único path. La descomposición en
  paths aparece a medida que se insertan más tracks.

## Operación principal

```ts
decompose(track: Track, candidates: Iterable<Path>): PathDecomposition
```

El `track` de entrada es un track formado por un único path y su dirección. Los
`candidates` son los paths existentes cercanos que la aplicación ya ha
extraído de la base de datos.

## Tipos propuestos

```ts
type Direction = "forward" | "reverse";

type PathReference = {
  path: Path;
  direction: Direction;
};

type Track = {
  references: PathReference[];
};

type PathCut = {
  subpathIndex: number;
  boundaryCut: BoundaryCut;
};

class PathPiece {
  readonly path: Path;
  readonly start: PathCut;
  readonly end: PathCut;
  readonly sharedWith: PathPiece | null;

  isShared(): boolean {
    return this.sharedWith !== null;
  }

  materialize(): Path {
    return this.path.slice(this.start, this.end);
  }
}
```

`PathCut` localiza un punto sobre un `Path` completo: en qué `MonotonicPath`
está y qué `BoundaryCut` lo identifica dentro de él. `PathPiece` es el tramo
contiguo entre dos `PathCut`; no copia geometría, solo referencia el path
original y sus dos extremos. Para materializar una pieza se usa
`PathPiece.materialize()`, que delega en un nuevo método previsto en `Path`:

```ts
Path.slice(start: PathCut, end: PathCut): Path
```

`Path` es quien sabe recortar su propia geometría entre dos cortes.

## Resultado

`PathDecomposition` implementa `Iterable<PathPiece>` y además expone las vistas
necesarias como métodos perezosos, sin crear copias hasta que la app decide
materializar una pieza:

```ts
class PathDecomposition implements Iterable<PathPiece> {
  *[Symbol.iterator](): Generator<PathPiece> { /* ... */ }

  newTrack(): Iterable<PathReference>;
  deletedPaths(): Iterable<Path>;
  insertedPaths(): Iterable<Path>; // materializa con PathPiece.materialize()
  replacements(): Iterable<{ existing: Path; pieces: Path[] }>;
}
```

- El iterador principal recorre todas las `PathPiece` implicadas.
- `insertedPaths` devuelve `Path` materializados de forma perezosa.
- `replacements` relaciona un path partido con sus piezas materializadas, para
  reescribir los tracks que lo referenciaban.

## Algoritmo previsto

1. Para cada path candidato, calcular los cortes sobre el track nuevo y sobre
   el candidato usando los solapes de `Path.findOverlappingSubpaths`.
2. Acumular y ordenar los cortes a lo largo de cada path.
3. Derivar las piezas entre cortes consecutivos.
4. Aparejar las piezas compartidas mediante `sharedWith`.
5. Clasificar piezas: tramos solo del track nuevo, tramos compartidos y tramos
   solo de un path existente.
6. Construir `newTrack`, `deletedPaths`, `insertedPaths` y `replacements`.

## Restricciones

- No modificar `MonotonicPath` ni sus colaboradores sin permiso.
- El código nuevo vive en `src/path/`.
- `PathCut` referencia `BoundaryCut` sin modificarlo.

## Decisiones cerradas

- `PathPiece` es una clase con lógica: `materialize()` recorta el path original
  mediante `Path.slice(start, end)`.
- `PathDecomposition` implementa `Iterable<PathPiece>` y expone las vistas
  nombradas como métodos perezosos.
- Falta confirmar únicamente la incorporación de `Path.slice(start, end)`.
