import { createGroq } from "@ai-sdk/groq";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { defineAgent, type EveLanguageModel } from "eve";

type LanguageModel = ReturnType<ReturnType<typeof createGroq>>;
type CallOptions = Parameters<LanguageModel["doStream"]>[0];
type GenerateResult = Awaited<ReturnType<LanguageModel["doGenerate"]>>;
type StreamResult = Awaited<ReturnType<LanguageModel["doStream"]>>;
type StreamPart = StreamResult["stream"] extends ReadableStream<infer T> ? T : never;

type ModelCandidate = {
  provider: "openrouter" | "groq";
  model: LanguageModel;
  supportsReasoning: boolean;
  images?: boolean;
  pdf?: boolean;
};

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  compatibility: "strict",
});

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

const CANDIDATES: ModelCandidate[] = [
  // OpenRouter primary and GPT fallbacks
  { provider: "openrouter", model: openrouter.chat("openai/gpt-4o"), supportsReasoning: false, images: true, pdf: true },
  { provider: "openrouter", model: openrouter.chat("openai/gpt-4.1"), supportsReasoning: false, images: true, pdf: true },
  { provider: "openrouter", model: openrouter.chat("openai/gpt-4o-mini"), supportsReasoning: false, images: true, pdf: true },
  { provider: "openrouter", model: openrouter.chat("openai/gpt-4.1-mini"), supportsReasoning: false, images: true, pdf: true },
  // Groq fallbacks (excluding llama-3.3-70b)
  { provider: "groq", model: groq("openai/gpt-oss-120b"), supportsReasoning: true },
  { provider: "groq", model: groq("openai/gpt-oss-20b"), supportsReasoning: true },
  { provider: "groq", model: groq("qwen/qwen3.8-27b"), supportsReasoning: true, images: true },
  { provider: "groq", model: groq("llama-3.1-8b-instant"), supportsReasoning: false },
];

const METADATA_ONLY_PARTS = new Set<StreamPart["type"]>([
  "stream-start",
  "response-metadata",
  "ping",
]);

// Skip models whose API key is missing or that cannot read an attached image or PDF.
function canHandle(candidate: ModelCandidate, options: CallOptions): boolean {
  if (candidate.provider === "openrouter" && !process.env.OPENROUTER_API_KEY) return false;
  if (candidate.provider === "groq" && !process.env.GROQ_API_KEY) return false;
  for (const message of options.prompt) {
    if (message.role === "system") continue;
    for (const part of message.content) {
      if (part.type !== "file") continue;
      if (part.mediaType.startsWith("image") && !candidate.images) return false;
      if (part.mediaType === "application/pdf" && !candidate.pdf) return false;
    }
  }
  return true;
}

const NO_MODEL_MESSAGE = "No model can read this input";

function optionsForCandidate(options: CallOptions, candidate: ModelCandidate): CallOptions {
  if (candidate.supportsReasoning) {
    return options;
  }
  const { reasoning: _ignored, ...rest } = options;
  return rest;
}

function createFallbackModel(candidates: ModelCandidate[]): EveLanguageModel & LanguageModel {
  const primary = candidates[0]!.model;

  const openStreamAt = async (
    startIndex: number,
    options: CallOptions,
  ): Promise<{ index: number; result: StreamResult }> => {
    let lastError: unknown = new Error(NO_MODEL_MESSAGE);
    for (let i = startIndex; i < candidates.length; i++) {
      const candidate = candidates[i]!;
      if (!canHandle(candidate, options)) continue;
      try {
        const result = await candidate.model.doStream(optionsForCandidate(options, candidate));
        return { index: i, result };
      } catch (error) {
        if (options.abortSignal?.aborted) {
          throw error;
        }
        lastError = error;
      }
    }
    throw lastError;
  };

  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,

    async doGenerate(options: CallOptions): Promise<GenerateResult> {
      let lastError: unknown = new Error(NO_MODEL_MESSAGE);
      for (const candidate of candidates) {
        if (!canHandle(candidate, options)) continue;
        try {
          return await candidate.model.doGenerate(optionsForCandidate(options, candidate));
        } catch (error) {
          if (options.abortSignal?.aborted) {
            throw error;
          }
          lastError = error;
        }
      }
      throw lastError;
    },

    async doStream(options: CallOptions): Promise<StreamResult> {
      const initial = await openStreamAt(0, options);
      let currentIndex = initial.index;
      let reader = initial.result.stream.getReader();
      let pendingMetadata: StreamPart[] = [];
      let hasEmittedContent = false;

      const stream = new ReadableStream<StreamPart>({
        async pull(controller) {
          while (true) {
            try {
              const { value, done } = await reader.read();

              if (done) {
                for (const part of pendingMetadata) {
                  controller.enqueue(part);
                }
                pendingMetadata = [];
                controller.close();
                return;
              }

              // Retry with the next fallback if a stream-level error arrives before any output.
              if (
                value.type === "error" &&
                !hasEmittedContent &&
                !options.abortSignal?.aborted &&
                currentIndex + 1 < candidates.length
              ) {
                await reader.cancel().catch(() => { });
                pendingMetadata = [];
                const next = await openStreamAt(currentIndex + 1, options);
                currentIndex = next.index;
                reader = next.result.stream.getReader();
                continue;
              }

              if (!hasEmittedContent && METADATA_ONLY_PARTS.has(value.type)) {
                pendingMetadata.push(value);
                continue;
              }

              hasEmittedContent = true;
              for (const part of pendingMetadata) {
                controller.enqueue(part);
              }
              pendingMetadata = [];
              controller.enqueue(value);
              return;
            } catch (error) {
              if (
                !hasEmittedContent &&
                !options.abortSignal?.aborted &&
                currentIndex + 1 < candidates.length
              ) {
                await reader.cancel().catch(() => { });
                pendingMetadata = [];
                const next = await openStreamAt(currentIndex + 1, options);
                currentIndex = next.index;
                reader = next.result.stream.getReader();
                continue;
              }
              controller.error(error);
              return;
            }
          }
        },
        async cancel(reason) {
          await reader.cancel(reason).catch(() => { });
        },
      });

      return {
        ...initial.result,
        stream,
      };
    },
  };
}

export default defineAgent({
  defaultTools: false,
  model: createFallbackModel(CANDIDATES),
  modelContextWindowTokens: 128_000,
  reasoning: "high",
});