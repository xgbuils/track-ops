# Naming patterns for single-method classes

For a class with exactly one public method, the method name comes from a small
closed set based on the return type:

- returns `void` (or `Promise<void>`) -> `execute()`
- returns `boolean` (or `Promise<boolean>`) -> `test()`
- returns any other value (or `Promise<T>`) -> `resolve()`

The class name carries the semantics, so the method must not repeat it:
`Clipper.resolve()`, not `Clipper.clip()`; `Parser.resolve()`, not
`Parser.parse()`. `Promise` does not change the name.

Exceptions (protocol or established idioms, not single generic methods):

- `Iterator` -> `next()`
- `Iterable` -> `[Symbol.iterator]()`
- `Factory` -> `create()`
- `Builder` -> `build()` (multi-method)
- Data accessors on collections keep `get(index)` / `first()` / `last()`
