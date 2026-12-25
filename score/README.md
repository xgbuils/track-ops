# Name evaluation dataset (ground truth)

Each source file under `src/` has a mirror JSON file here with the same
relative path and a `.json` extension.

Fields per symbol: `score` (0..1, 1 = perfect name), `verdict`
(`ok` | `rename` | `split_responsibility`), `reasons`, and, when a rename is
proposed, `suggestedName` and `suggestedNameReasons`.

Regenerate with: `node tools/name-alignment/generate-scores.ts`.

The judgments live in `tools/name-alignment/generate-scores.ts`; edit them
there and re-run to rewrite the JSON files.
