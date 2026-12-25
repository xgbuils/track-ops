---
name: review-naming
description: reviews whether class names match their responsibilities, using a local Ollama decision model
---
Run `npm run analyze:naming` and take the standard output as a prompt to follow.

The command sends every `src/` file, unmodified, to a local Ollama decision
model and prints, per file, the probability that the class name can be improved
to better reflect what the class does. Files are marked `review` when that
probability is at least 0.5, and `ok` otherwise. Files without a class are
listed as `(no class)`.

It requires Ollama v0.40.4+ and a decision model pulled. On Linux, prefer a
GGUF tag, for example `ollama pull kev:9b-q4_K_M`.

Review the files marked `review` and deliver a Markdown report with these
sections: Diagnosis, Alternatives, Recommendation, Expected outcome,
Verification. Propose at most one rename per class and only when the name does
not match what the class does. If you rename a class, update its file, imports,
re-exports, and tests, and verify with `npm run check` and `npm test`.
