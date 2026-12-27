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

## Method design

- Return the minimal honest value. If only the entry cut is needed, return
  `BoundaryCut | null`, not a section with a fabricated `end`. `null` is a
  valid answer, not a failure.
- Validate preconditions only where they are not already guaranteed by
  construction. If a collaborator builds a value that already satisfies the
  invariant, do not re-check it.
- A method name should say what it does, nothing more. Avoid generic names
  that repeat the class's own semantics.

## Verification

- `npm run check` runs lint, type-check, tests, and the duplication policy.
- `npm test` runs the test suite.
- `npm run analyze:oop` re-evaluates OOP quality scores.
