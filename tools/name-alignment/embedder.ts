import type { FeatureExtractionPipeline } from "@huggingface/transformers";

export interface Embedder {
  embed(text: string): Promise<number[]>;
}

export function createEmbedder(modelName: string): Embedder {
  let pipelinePromise: Promise<FeatureExtractionPipeline> | null = null;

  return {
    async embed(text: string): Promise<number[]> {
      pipelinePromise ??= (async () => {
        const { pipeline } = await import("@huggingface/transformers");
        return pipeline("feature-extraction", modelName, {
          dtype: "fp32",
        }) as Promise<FeatureExtractionPipeline>;
      })();

      const pipe = await pipelinePromise;
      const output = await pipe(text, { pooling: "mean", normalize: true });
      return Array.from(output.data as ArrayLike<number>);
    },
  };
}

export function createMockEmbedder(dimensions = 128): Embedder {
  return {
    async embed(text: string): Promise<number[]> {
      const vector = new Array<number>(dimensions).fill(0);
      for (let index = 0; index < text.length; index++) {
        vector[text.charCodeAt(index) % dimensions] += 1;
      }
      for (let index = 0; index < text.length - 1; index++) {
        const code = (
          text.charCodeAt(index) * 31
          + text.charCodeAt(index + 1)
        ) % dimensions;
        vector[code] += 0.5;
      }
      const norm = Math.sqrt(
        vector.reduce((sum, value) => sum + value * value, 0),
      ) || 1;
      return vector.map((value) => value / norm);
    },
  };
}
