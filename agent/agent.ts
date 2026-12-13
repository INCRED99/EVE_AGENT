import { createGroq } from "@ai-sdk/groq";
import { defineAgent, type EveLanguageModel } from "eve";

type LanguageModel = ReturnType<ReturnType<typeof createGroq>>;
type CallOptions = Parameters<LanguageModel["doStream"]>[0];
type PromptMessage = CallOptions["prompt"][number];
type UserMessage = Extract<PromptMessage, { role: "user" }>;
type UserFilePart = Extract<UserMessage["content"][number], { type: "file" }>;
type GenerateResult = Awaited<ReturnType<LanguageModel["doGenerate"]>>;
type StreamResult = Awaited<ReturnType<LanguageModel["doStream"]>>;
type StreamPart = StreamResult["stream"] extends ReadableStream<infer T> ? T : never;

type ModelCandidate = {
  model: LanguageModel;
  supportsReasoning: boolean;
  images: boolean;
};

function getGroqApiKeys(): string[] {
  const raw: string[] = [];
  if (process.env.GROQ_API_KEY) {
    raw.push(process.env.GROQ_API_KEY);
  }
  if (process.env.GROQ_API_KEYS) {
    raw.push(...process.env.GROQ_API_KEYS.split(/[\s,;]+/));
  }
  for (let i = 1; i <= 10; i++) {
    const val = process.env[`GROQ_API_KEY_${i}`];
    if (val) raw.push(val);
  }
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const item of raw) {
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      keys.push(trimmed);
    }
  }
  return keys;
}

let cachedEnvSignature: string | undefined;
let cachedCandidates: ModelCandidate[] | undefined;

function getCandidates(): ModelCandidate[] {
  const sig = `${process.env.GROQ_API_KEY ?? ""}|${process.env.GROQ_API_KEYS ?? ""}|${process.env.GROQ_API_KEY_1 ?? ""}`;
  if (cachedCandidates && cachedEnvSignature === sig) {
    return cachedCandidates;
  }
  const keys = getGroqApiKeys();
  const clients =
    keys.length > 0
      ? keys.map((apiKey) => createGroq({ apiKey }))
      : [createGroq({ apiKey: process.env.GROQ_API_KEY })];

  // Try strongest model across all configured Groq keys first, then vision/reasoning fallback, then 20B fallback (no llama-3.3-70b).
  cachedCandidates = [
    ...clients.map((client) => ({
      model: client("openai/gpt-oss-120b"),
      supportsReasoning: true,
      images: false,
    })),
    ...clients.map((client) => ({
      model: client("qwen/qwen3.8-27b"),
      supportsReasoning: true,
      images: true,
    })),
    ...clients.map((client) => ({
      model: client("openai/gpt-oss-20b"),
      supportsReasoning: true,
      images: false,
    })),
  ];
  cachedEnvSignature = sig;
  return cachedCandidates;
}

const METADATA_ONLY_PARTS = new Set<StreamPart["type"]>([
  "stream-start",
  "response-metadata",
  "ping",
  "reasoning-start",
  "reasoning-delta",
  "reasoning-end",
]);

function isImageMediaType(mediaType: string): boolean {
  return mediaType === "image" || mediaType.startsWith("image/");
}

function hasImageAttachment(options: CallOptions): boolean {
  for (const message of options.prompt) {
    if (message.role === "user") {
      for (const part of message.content) {
        if (
          part.type === "file" &&
          isImageMediaType(part.mediaType) &&
          (part.data.type === "data" || part.data.type === "url")
        ) {
          return true;
        }
      }
      continue;
    }

    if (message.role === "tool") {
      for (const part of message.content) {
        if (part.type !== "tool-result" || part.output.type !== "content") continue;
        for (const sub of part.output.value) {
          if (
            sub.type === "file" &&
            isImageMediaType(sub.mediaType) &&
            (sub.data.type === "data" || sub.data.type === "url")
          ) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function countImagesInPrompt(options: CallOptions): number {
  let count = 0;
  for (const message of options.prompt) {
    if (message.role === "user") {
      for (const part of message.content) {
        if (
          part.type === "file" &&
          isImageMediaType(part.mediaType) &&
          (part.data.type === "data" || part.data.type === "url")
        ) {
          count++;
        }
      }
      continue;
    }
    if (message.role === "tool") {
      for (const part of message.content) {
        if (part.type !== "tool-result" || part.output.type !== "content") continue;
        for (const sub of part.output.value) {
          if (
            sub.type === "file" &&
            isImageMediaType(sub.mediaType) &&
            (sub.data.type === "data" || sub.data.type === "url")
          ) {
            count++;
          }
        }
      }
    }
  }
  return count;
}

function stripSchemaDescriptions(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(stripSchemaDescriptions);
  }
  if (schema !== null && typeof schema === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(schema as Record<string, unknown>)) {
      if (key === "description") continue;
      out[key] = stripSchemaDescriptions(val);
    }
    return out;
  }
  return schema;
}

function compactToolsForVision(tools: CallOptions["tools"]): CallOptions["tools"] {
  if (!tools || tools.length === 0) return tools;
  return tools.map((tool) => {
    if (tool.type !== "function") return tool;
    const shortDesc = tool.description ? tool.description.slice(0, 80) : undefined;
    return {
      ...tool,
      ...(shortDesc ? { description: shortDesc } : {}),
      inputSchema: stripSchemaDescriptions(tool.inputSchema) as typeof tool.inputSchema,
    };
  });
}

function isRequestTooLargeError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  const status = (error as { statusCode?: number; upstreamStatusCode?: number } | null)?.statusCode ??
    (error as { upstreamStatusCode?: number } | null)?.upstreamStatusCode;
  return status === 413 || /request too large|ITPM|reduce your message size/i.test(msg);
}

const visionTranscriptCache = new Map<string, string>();

function imageCacheKey(mediaType: string, data: UserFilePart["data"], filename?: string): string {
  if (data.type === "url") {
    return `${filename ?? ""}|${mediaType}|url:${data.url.toString()}`;
  }
  if (data.type === "data") {
    const raw =
      typeof data.data === "string"
        ? data.data
        : Buffer.from(data.data).toString("base64");
    return `${filename ?? ""}|${mediaType}|len:${raw.length}|${raw.slice(0, 48)}|${raw.slice(-48)}`;
  }
  return `${filename ?? ""}|${mediaType}|other`;
}

async function transcribeSingleImage(
  filePart: { data: UserFilePart["data"]; mediaType: string; filename?: string },
  abortSignal?: AbortSignal,
): Promise<string> {
  const key = imageCacheKey(filePart.mediaType, filePart.data, filePart.filename);
  const cached = visionTranscriptCache.get(key);
  if (cached) return cached;

  const keys = getGroqApiKeys();
  const clients =
    keys.length > 0
      ? keys.map((apiKey) => createGroq({ apiKey }))
      : [createGroq({ apiKey: process.env.GROQ_API_KEY })];

  let lastError: unknown = new Error("No vision model available to read image.");
  for (const client of clients) {
    try {
      const visionModel = client("qwen/qwen3.8-27b");
      const res = await visionModel.doGenerate({
        reasoning: "low",
        abortSignal,
        prompt: [
          {
            role: "system",
            content:
              "Transcribe every printed/handwritten/Hindi word, clause, page number, date, INR/Rs fee, notice period, and signature visible in this image verbatim. If any area is blurry or unreadable, write [UNREADABLE: ...] without guessing.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: `Transcribe ${filePart.filename ?? "this contract image"}:` },
              {
                type: "file",
                data: filePart.data,
                mediaType: filePart.mediaType,
                ...(filePart.filename ? { filename: filePart.filename } : {}),
              },
            ],
          },
        ],
      });
      const text = res.content
        .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
        .map((part) => part.text)
        .join("\n")
        .trim();
      if (text.length > 0) {
        visionTranscriptCache.set(key, text);
        return text;
      }
    } catch (err) {
      if (abortSignal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError;
}

async function transcribeImagesAndRewriteOptions(options: CallOptions): Promise<CallOptions> {
  const nextPrompt: PromptMessage[] = [];
  for (const message of options.prompt) {
    if (message.role === "user") {
      const nextContent: UserMessage["content"] = [];
      for (const part of message.content) {
        if (
          part.type === "file" &&
          isImageMediaType(part.mediaType) &&
          (part.data.type === "data" || part.data.type === "url")
        ) {
          const transcript = await transcribeSingleImage(
            { data: part.data, mediaType: part.mediaType, filename: part.filename },
            options.abortSignal,
          );
          nextContent.push({
            type: "text",
            text: `[Vision transcription of ${part.filename ?? "attached image"} (${part.mediaType})]:\n${transcript}`,
          });
        } else {
          nextContent.push(part);
        }
      }
      nextPrompt.push({ ...message, content: nextContent });
      continue;
    }

    if (message.role === "tool") {
      const nextToolContent = [];
      for (const part of message.content) {
        if (part.type !== "tool-result" || part.output.type !== "content") {
          nextToolContent.push(part);
          continue;
        }
        const nextValues = [];
        for (const sub of part.output.value) {
          if (
            sub.type === "file" &&
            isImageMediaType(sub.mediaType) &&
            (sub.data.type === "data" || sub.data.type === "url")
          ) {
            const transcript = await transcribeSingleImage(
              { data: sub.data, mediaType: sub.mediaType, filename: sub.filename },
              options.abortSignal,
            );
            nextValues.push({
              type: "text" as const,
              text: `[Vision transcription of ${sub.filename ?? "page image"}]:\n${transcript}`,
            });
          } else {
            nextValues.push(sub);
          }
        }
        nextToolContent.push({
          ...part,
          output: { ...part.output, value: nextValues },
        });
      }
      nextPrompt.push({ ...message, content: nextToolContent });
      continue;
    }

    nextPrompt.push(message);
  }
  return { ...options, prompt: nextPrompt };
}

// Route image turns (user photos or scanned PDF PNGs from read_document) to vision-capable Groq models.
function canHandle(candidate: ModelCandidate, options: CallOptions): boolean {
  if (hasImageAttachment(options) && !candidate.images) {
    return false;
  }
  return true;
}

const NO_MODEL_MESSAGE = "No Groq model can read this input";

function sanitizePromptForGroq(
  prompt: CallOptions["prompt"],
  candidate: ModelCandidate,
): CallOptions["prompt"] {
  const sanitized: PromptMessage[] = [];
  const seenImageFilenames = new Set<string>();

  for (const message of prompt) {
    if (message.role === "user") {
      const nextContent = message.content.map((part): UserMessage["content"][number] => {
        if (part.type !== "file") return part;
        if (
          isImageMediaType(part.mediaType) &&
          candidate.images &&
          (part.data.type === "data" || part.data.type === "url")
        ) {
          if (part.filename) seenImageFilenames.add(part.filename);
          return part;
        }
        if (part.data.type === "text") {
          return { type: "text", text: part.data.text };
        }
        const label = part.filename ?? "document";
        return {
          type: "text",
          text: `[Attached file: ${label} (${part.mediaType}). Read its extracted contents via read_document using the workspace attachment path.]`,
        };
      });
      sanitized.push({ ...message, content: nextContent });
      continue;
    }

    if (message.role === "assistant") {
      const nextAssistantContent = message.content.filter((part) => part.type !== "reasoning");
      sanitized.push({
        ...message,
        content: nextAssistantContent,
      });
      continue;
    }

    if (message.role === "tool") {
      const promotedImages: UserFilePart[] = [];
      const nextToolContent = message.content.map((part) => {
        if (part.type !== "tool-result" || part.output.type !== "content") {
          return part;
        }
        const nextValues = part.output.value.map((sub) => {
          if (sub.type !== "file") return sub;
          if (
            isImageMediaType(sub.mediaType) &&
            candidate.images &&
            (sub.data.type === "data" || sub.data.type === "url")
          ) {
            if (sub.filename && seenImageFilenames.has(sub.filename)) {
              return {
                type: "text" as const,
                text: `[Image ${sub.filename} is already attached above for visual inspection]`,
              };
            }
            if (sub.filename) seenImageFilenames.add(sub.filename);
            promotedImages.push({
              type: "file",
              data: sub.data,
              mediaType: sub.mediaType,
              ...(sub.filename ? { filename: sub.filename } : {}),
            });
            return {
              type: "text" as const,
              text: `[Image page attached in the user message below for visual inspection: ${sub.filename ?? sub.mediaType}]`,
            };
          }
          return {
            type: "text" as const,
            text: `[Non-image binary attachment omitted for Groq: ${sub.filename ?? sub.mediaType}]`,
          };
        });
        return {
          ...part,
          output: {
            ...part.output,
            value: nextValues,
          },
        };
      });

      sanitized.push({ ...message, content: nextToolContent });
      if (promotedImages.length > 0) {
        sanitized.push({
          role: "user",
          content: [
            {
              type: "text",
              text: "Inspect these contract page/photo image(s) extracted by read_document:",
            },
            ...promotedImages,
          ],
        });
      }
      continue;
    }

    sanitized.push(message);
  }

  return sanitized;
}

function optionsForCandidate(options: CallOptions, candidate: ModelCandidate): CallOptions {
  const prompt = sanitizePromptForGroq(options.prompt, candidate);
  const tools =
    candidate.images && hasImageAttachment(options)
      ? compactToolsForVision(options.tools)
      : options.tools;
  if (candidate.supportsReasoning) {
    return { ...options, prompt, tools };
  }
  const { reasoning: _ignored, ...rest } = options;
  return { ...rest, prompt, tools };
}

function parseRateLimitDelayMs(error: unknown): number | null {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  const status = (error as { statusCode?: number; upstreamStatusCode?: number } | null)?.statusCode ??
    (error as { upstreamStatusCode?: number } | null)?.upstreamStatusCode;
  if (status !== 429 && !/rate limit reached/i.test(msg)) {
    return null;
  }
  const m = msg.match(/try again in\s+(\d+(?:\.\d+)?)\s*(ms|s)/i);
  if (!m) return 4000;
  const raw = Number(m[1]);
  const ms = m[2]?.toLowerCase() === "ms" ? raw : raw * 1000;
  return Math.min(Math.max(Math.ceil(ms) + 400, 1000), 18_000);
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new Error("Aborted"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function createFallbackModel(): EveLanguageModel & LanguageModel {
  const primary = getCandidates()[0]!.model;

  const openStreamAt = async (
    startIndex: number,
    options: CallOptions,
    allowRateLimitRetry = true,
    allowVisionTranscribe = true,
  ): Promise<{ index: number; result: StreamResult; effectiveOptions: CallOptions }> => {
    const initialOptions =
      allowVisionTranscribe && startIndex === 0 && countImagesInPrompt(options) > 1
        ? await transcribeImagesAndRewriteOptions(options)
        : options;

    const candidates = getCandidates();
    let lastError: unknown = new Error(NO_MODEL_MESSAGE);
    let minWaitMs: number | null = null;
    let sawTooLarge = false;

    for (let i = startIndex; i < candidates.length; i++) {
      const candidate = candidates[i]!;
      if (!canHandle(candidate, initialOptions)) continue;
      try {
        const result = await candidate.model.doStream(optionsForCandidate(initialOptions, candidate));
        return { index: i, result, effectiveOptions: initialOptions };
      } catch (error) {
        if (options.abortSignal?.aborted) {
          throw error;
        }
        lastError = error;
        if (isRequestTooLargeError(error)) {
          sawTooLarge = true;
        }
        const waitMs = parseRateLimitDelayMs(error);
        if (waitMs !== null) {
          minWaitMs = minWaitMs === null ? waitMs : Math.min(minWaitMs, waitMs);
        }
      }
    }

    if (
      allowVisionTranscribe &&
      sawTooLarge &&
      hasImageAttachment(initialOptions) &&
      !options.abortSignal?.aborted
    ) {
      const rewritten = await transcribeImagesAndRewriteOptions(initialOptions);
      return openStreamAt(0, rewritten, allowRateLimitRetry, false);
    }

    if (allowRateLimitRetry && startIndex === 0 && minWaitMs !== null && !options.abortSignal?.aborted) {
      await sleepWithAbort(minWaitMs, options.abortSignal);
      return openStreamAt(0, initialOptions, false, allowVisionTranscribe);
    }
    throw lastError;
  };

  function normalizeTypography(text: string): string {
    return text.replace(/[\u00A0\u202F]/g, " ").replace(/\u2011/g, "-");
  }

  function normalizeGenerateResult(result: GenerateResult): GenerateResult {
    return {
      ...result,
      content: result.content.map((part) =>
        part.type === "text" ? { ...part, text: normalizeTypography(part.text) } : part,
      ),
    };
  }

  function normalizeStreamPart(part: StreamPart): StreamPart {
    if (part.type === "text-delta") {
      return { ...part, delta: normalizeTypography(part.delta) };
    }
    return part;
  }

  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,

    async doGenerate(options: CallOptions): Promise<GenerateResult> {
      const candidates = getCandidates();
      let currentOptions =
        countImagesInPrompt(options) > 1
          ? await transcribeImagesAndRewriteOptions(options)
          : options;
      let hasTranscribed = currentOptions !== options;

      for (let attempt = 0; attempt < 2; attempt++) {
        let lastError: unknown = new Error(NO_MODEL_MESSAGE);
        let minWaitMs: number | null = null;
        let sawTooLarge = false;
        for (const candidate of candidates) {
          if (!canHandle(candidate, currentOptions)) continue;
          try {
            return normalizeGenerateResult(
              await (async () => {
                const res = await candidate.model.doGenerate(optionsForCandidate(currentOptions, candidate));
                const hasActionable = res.content.some(
                  (part) =>
                    part.type === "tool-call" ||
                    (part.type === "text" && part.text.trim().length > 0),
                );
                if (!hasActionable) {
                  throw new Error("Empty model output");
                }
                return res;
              })(),
            );
          } catch (error) {
            if (options.abortSignal?.aborted) {
              throw error;
            }
            lastError = error;
            if (isRequestTooLargeError(error)) {
              sawTooLarge = true;
            }
            const waitMs = parseRateLimitDelayMs(error);
            if (waitMs !== null) {
              minWaitMs = minWaitMs === null ? waitMs : Math.min(minWaitMs, waitMs);
            }
          }
        }
        if (!hasTranscribed && sawTooLarge && hasImageAttachment(currentOptions) && !options.abortSignal?.aborted) {
          hasTranscribed = true;
          currentOptions = await transcribeImagesAndRewriteOptions(currentOptions);
          continue;
        }
        if (attempt === 0 && minWaitMs !== null && !options.abortSignal?.aborted) {
          await sleepWithAbort(minWaitMs, options.abortSignal);
          continue;
        }
        throw lastError;
      }
      throw new Error(NO_MODEL_MESSAGE);
    },

    async doStream(options: CallOptions): Promise<StreamResult> {
      const initial = await openStreamAt(0, options);
      let currentOptions = initial.effectiveOptions;
      let currentIndex = initial.index;
      let reader = initial.result.stream.getReader();
      let pendingMetadata: StreamPart[] = [];
      let hasEmittedContent = false;
      let hasRetriedAfterWait = false;
      let hasTranscribed = currentOptions !== options;
      let minStreamWaitMs: number | null = null;

      const tryNextOrWait = async (err: unknown): Promise<boolean> => {
        if (hasEmittedContent || options.abortSignal?.aborted) return false;
        const waitMs = parseRateLimitDelayMs(err);
        if (waitMs !== null) {
          minStreamWaitMs = minStreamWaitMs === null ? waitMs : Math.min(minStreamWaitMs, waitMs);
        }
        await reader.cancel().catch(() => { });
        pendingMetadata = [];
        try {
          if (currentIndex + 1 < getCandidates().length) {
            const next = await openStreamAt(currentIndex + 1, currentOptions, false, !hasTranscribed);
            currentIndex = next.index;
            currentOptions = next.effectiveOptions;
            reader = next.result.stream.getReader();
            return true;
          }
        } catch (nextErr) {
          if (isRequestTooLargeError(nextErr) && !hasTranscribed && hasImageAttachment(currentOptions)) {
            hasTranscribed = true;
            currentOptions = await transcribeImagesAndRewriteOptions(currentOptions);
            const restart = await openStreamAt(0, currentOptions, false, false);
            currentIndex = restart.index;
            currentOptions = restart.effectiveOptions;
            reader = restart.result.stream.getReader();
            return true;
          }
          const nextWait = parseRateLimitDelayMs(nextErr);
          if (nextWait !== null) {
            minStreamWaitMs = minStreamWaitMs === null ? nextWait : Math.min(minStreamWaitMs, nextWait);
          }
        }
        if (isRequestTooLargeError(err) && !hasTranscribed && hasImageAttachment(currentOptions)) {
          hasTranscribed = true;
          currentOptions = await transcribeImagesAndRewriteOptions(currentOptions);
          const restart = await openStreamAt(0, currentOptions, false, false);
          currentIndex = restart.index;
          currentOptions = restart.effectiveOptions;
          reader = restart.result.stream.getReader();
          return true;
        }
        if (!hasRetriedAfterWait && minStreamWaitMs !== null) {
          hasRetriedAfterWait = true;
          const delay = minStreamWaitMs;
          minStreamWaitMs = null;
          await sleepWithAbort(delay, options.abortSignal);
          const restart = await openStreamAt(0, currentOptions, false, !hasTranscribed);
          currentIndex = restart.index;
          currentOptions = restart.effectiveOptions;
          reader = restart.result.stream.getReader();
          return true;
        }
        return false;
      };

      const stream = new ReadableStream<StreamPart>({
        async pull(controller) {
          while (true) {
            try {
              const { value, done } = await reader.read();

              if (done) {
                if (!hasEmittedContent && (await tryNextOrWait(new Error("Empty model stream")))) {
                  continue;
                }
                for (const part of pendingMetadata) {
                  controller.enqueue(part);
                }
                pendingMetadata = [];
                controller.close();
                return;
              }

              // Retry with the next fallback (or wait briefly on 429) if a stream-level error or empty finish arrives before output.
              if (
                (value.type === "error" || (value.type === "finish" && !hasEmittedContent)) &&
                (await tryNextOrWait(
                  value.type === "error"
                    ? ((value as { error?: unknown }).error ?? value)
                    : new Error("Empty model output"),
                ))
              ) {
                continue;
              }

              if (
                !hasEmittedContent &&
                (METADATA_ONLY_PARTS.has(value.type) ||
                  (value.type === "text-delta" && value.delta.length === 0))
              ) {
                pendingMetadata.push(value);
                continue;
              }

              hasEmittedContent = true;
              for (const part of pendingMetadata) {
                controller.enqueue(part);
              }
              pendingMetadata = [];
              controller.enqueue(normalizeStreamPart(value));
              return;
            } catch (error) {
              if (await tryNextOrWait(error)) {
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
  model: createFallbackModel(),
  modelContextWindowTokens: 131_072,
  reasoning: "low",
});