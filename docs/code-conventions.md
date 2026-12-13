# Code conventions

Most conventions are enforced automatically: ESLint reports them with a fix
hint, `tsc` checks module and type rules, and `npm run lint` validates the
test layout. This page only covers what those tools do not enforce.

## Placement

- Put new classes next to their collaborators under `src/<domain>/`.
- When moving a type to a new file, re-export it from its original module if
  existing importers rely on it.

## Dependency direction

- Keep imports one-way and avoid cycles; new classes should be leaves
  wherever possible. There is no automated cycle check, so verify by hand.

## Builders

- Accumulate state through `add(...)` and produce the finished object through
  `build()` (see `AreaBuilder`, `MonotonicPathBuilder`).

## Verification

- `npm run check` runs lint, type-check, tests, and the duplication policy.
- `npm test` runs the test suite.
- `npm run analyze:cohesion` re-evaluates cohesion scores.
