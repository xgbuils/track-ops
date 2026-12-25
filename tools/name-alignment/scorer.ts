import type { CodeSymbol } from "./types.ts";
import type { Embedder } from "./embedder.ts";

// TODO(naming): add the noun↔type mismatch signal (rule 8) — check that the
// head noun of a name appears in the return or parameter types.

export interface AlignmentResult {
  symbolId: string;
  alignmentScore: number;
  bestRival: { symbolId: string; score: number } | null;
  rivalGap: number;
  scopeZScore: number | null;
  suspicion: number;
}

function cosine(first: number[], second: number[]): number {
  let dot = 0;
  for (let index = 0; index < first.length; index++) {
    dot += first[index] * second[index];
  }
  return dot;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function meanStd(values: number[]): { mean: number; std: number } {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce(
    (sum, value) => sum + (value - mean) ** 2,
    0,
  ) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

function sharesContract(first: CodeSymbol, second: CodeSymbol): boolean {
  const names = new Set(first.contracts.map((contract) => contract.name));
  return second.contracts.some((contract) => names.has(contract.name));
}

function suspicionDampener(symbol: CodeSymbol): number {
  let factor = 1;
  if (symbol.hints.includes("delegation")) factor *= 0.25;
  if (symbol.hints.includes("polymorphic")) factor *= 0.5;
  if (symbol.hints.includes("orchestrator")) factor *= 0.5;
  if (symbol.hints.includes("recursive")) factor *= 0.6;
  if (
    symbol.kind === "class"
    && symbol.name.endsWith("Factory")
    && symbol.behavior.includes("create")
  ) {
    factor *= 0.25;
  }
  return factor;
}

export async function scoreSymbols(
  symbols: CodeSymbol[],
  embedder: Embedder,
): Promise<AlignmentResult[]> {
  const identities = new Map<string, number[]>();
  const behaviors = new Map<string, number[]>();

  for (const symbol of symbols) {
    const identityText = symbol.kind === "method"
      ? `${symbol.ownerName}.${symbol.signature}`
      : symbol.signature;
    identities.set(symbol.id, await embedder.embed(identityText));
    behaviors.set(symbol.id, await embedder.embed(symbol.behavior));
  }

  const groups = new Map<string, CodeSymbol[]>();
  for (const symbol of symbols) {
    const key = `${symbol.scope}:${symbol.kind}`;
    const group = groups.get(key) ?? [];
    group.push(symbol);
    groups.set(key, group);
  }

  const groupStats = new Map<string, { mean: number; std: number }>();
  for (const [key, group] of groups) {
    const scores = group.map((symbol) =>
      cosine(
        behaviors.get(symbol.id) ?? [],
        identities.get(symbol.id) ?? [],
      ),
    );
    groupStats.set(key, meanStd(scores));
  }

  const results: AlignmentResult[] = [];
  for (const symbol of symbols) {
    const behavior = behaviors.get(symbol.id) ?? [];
    const identity = identities.get(symbol.id) ?? [];
    const alignmentScore = cosine(behavior, identity);

    const key = `${symbol.scope}:${symbol.kind}`;
    const group = groups.get(key) ?? [];
    let bestRival: { symbolId: string; score: number } | null = null;
    for (const other of group) {
      if (other.id === symbol.id || sharesContract(symbol, other)) continue;
      const score = cosine(behavior, identities.get(other.id) ?? []);
      if (bestRival === null || score > bestRival.score) {
        bestRival = { symbolId: other.id, score };
      }
    }

    const rivalGap = alignmentScore - (bestRival?.score ?? alignmentScore);
    const stats = groupStats.get(key);
    const scopeZScore = stats !== undefined && stats.std > 0
      ? (alignmentScore - stats.mean) / stats.std
      : null;
    const rawSuspicion = clamp01(
      0.6 * (1 - alignmentScore) + 0.4 * clamp01(-rivalGap),
    );
    const suspicion = clamp01(rawSuspicion * suspicionDampener(symbol));

    results.push({
      symbolId: symbol.id,
      alignmentScore,
      bestRival,
      rivalGap,
      scopeZScore,
      suspicion,
    });
  }

  return results.sort((first, second) =>
    second.suspicion - first.suspicion
    || first.symbolId.localeCompare(second.symbolId),
  );
}
