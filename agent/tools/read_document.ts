import { basename, isAbsolute, relative, resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { defineTool, toolOutput, toolOutputPart } from "eve/tools";
import { z } from "zod";
import {
  detectDocumentKind,
  extractDocxDocument,
  extractPdfDocument,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  parseEmlDocument,
  type ExtractedVisionImage,
} from "../lib/documents.js";

async function readDocumentBytes(
  filePath: string,
  getSandbox?: () => PromiseLike<{
    readBinaryFile(args: { path: string; signal?: AbortSignal }): PromiseLike<Uint8Array | null>;
  }>,
  abortSignal?: AbortSignal,
): Promise<Uint8Array> {
  if (getSandbox) {
    try {
      const sandbox = await getSandbox();
      const candidates = filePath.startsWith("/workspace/")
        ? [filePath, filePath.slice("/workspace/".length)]
        : [filePath];
      for (const candidate of candidates) {
        const bytes = await sandbox.readBinaryFile({ path: candidate, signal: abortSignal });
        if (bytes !== null) return bytes;
      }
    } catch {
      // Fall through to local project-confined read when running outside a sandbox (e.g. unit tests).
    }
  }

  const root = resolve(process.cwd());
  const normalized = filePath.startsWith("/workspace/")
    ? filePath.slice("/workspace/".length)
    : filePath;
  const resolved = isAbsolute(normalized) ? resolve(normalized) : resolve(root, normalized);
  const rel = relative(root, resolved);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`Access denied: "${filePath}" is outside the project directory.`);
  }
  const buf = await readFile(resolved);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

type ReadDocumentOutput = {
  path: string;
  filename: string;
  kind: string;
  mediaType: string;
  byteLength: number;
  text: string;
  pageCount?: number;
  extractedChars?: number;
  isLikelyScanned?: boolean;
  scannedPageNumbers?: number[];
  emailHeaders?: {
    from?: string;
    to?: string;
    subject?: string;
    date?: string;
  };
  emailAttachments?: Array<{ filename: string; mediaType: string }>;
  warnings: string[];
  guidance?: string;
  visionImages?: ExtractedVisionImage[];
  fallbackPdfBase64?: string;
};

export default defineTool({
  description:
    "Read and extract text from an uploaded or workspace contract file (.pdf, .docx, .eml, .txt/.md) or inspect an attached photo/scan. ONLY call this when an `Attached file <path>` notice or an explicit file path is provided—never invent a filename or call this on pasted text.",
  inputSchema: z.object({
    path: z
      .string()
      .min(1)
      .describe(
        "File path from the user attachment (e.g. /workspace/.eve/attachments/.../contract.pdf) or relative workspace path.",
      ),
  }),
  async execute({ path }, ctx): Promise<ReadDocumentOutput> {
    const bytes = await readDocumentBytes(
      path,
      typeof ctx?.getSandbox === "function" ? () => ctx.getSandbox() : undefined,
      ctx?.abortSignal,
    );
    const filename = basename(path);
    const detected = detectDocumentKind(path, bytes);

    if (detected.kind === "pdf") {
      const pdf = await extractPdfDocument(bytes, filename);
      const warnings = [...pdf.warnings];
      let fallbackPdfBase64: string | undefined;

      if (pdf.isLikelyScanned && pdf.visionImages.length === 0) {
        if (bytes.byteLength <= MAX_PDF_BYTES) {
          fallbackPdfBase64 = Buffer.from(bytes).toString("base64");
        } else {
          warnings.push(
            `PDF exceeds ${MAX_PDF_BYTES} bytes (${bytes.byteLength} bytes); cannot pass raw PDF to vision.`,
          );
        }
      }

      return {
        path,
        filename,
        kind: "pdf",
        mediaType: detected.mediaType,
        byteLength: bytes.byteLength,
        text: pdf.text,
        pageCount: pdf.pageCount,
        extractedChars: pdf.extractedChars,
        isLikelyScanned: pdf.isLikelyScanned,
        scannedPageNumbers: pdf.scannedPageNumbers,
        warnings,
        ...(pdf.isLikelyScanned && {
          guidance:
            pdf.visionImages.length > 0
              ? "This PDF appears scanned or contains low-text image pages. Read the attached page images with vision, flag any blurry or unreadable parts without guessing, and ask the user directly in 2nd person ('Please confirm...') for any handwritten or Hindi text."
              : "This PDF has almost no extractable text and no embedded raster page images could be extracted for vision. Do NOT guess its contents — clearly state what could not be read and ask the user directly to upload photos/screenshots (PNG or JPG) of the scanned pages or a selectable-text PDF/DOCX.",
        }),
        ...(pdf.visionImages.length > 0 && { visionImages: pdf.visionImages }),
        ...(fallbackPdfBase64 && { fallbackPdfBase64 }),
      };
    }

    if (detected.kind === "docx") {
      const docx = await extractDocxDocument(bytes);
      return {
        path,
        filename,
        kind: "docx",
        mediaType: detected.mediaType,
        byteLength: bytes.byteLength,
        text: docx.text,
        extractedChars: docx.text.replace(/\s+/g, "").length,
        warnings: docx.warnings,
      };
    }

    if (detected.kind === "eml") {
      const raw = Buffer.from(bytes).toString("utf8");
      const eml = parseEmlDocument(raw);
      return {
        path,
        filename,
        kind: "eml",
        mediaType: detected.mediaType,
        byteLength: bytes.byteLength,
        text: eml.bodyText,
        extractedChars: eml.bodyText.replace(/\s+/g, "").length,
        emailHeaders: eml.headers,
        emailAttachments: eml.attachments,
        warnings:
          eml.attachments.length > 0
            ? [
                `Email references ${eml.attachments.length} attachment(s) (${eml.attachments.map((a) => a.filename).join(", ")}) that are not separately extracted unless uploaded directly.`,
              ]
            : [],
      };
    }

    if (detected.kind === "image") {
      if (bytes.byteLength > MAX_IMAGE_BYTES) {
        return {
          path,
          filename,
          kind: "image",
          mediaType: detected.mediaType,
          byteLength: bytes.byteLength,
          text: "",
          warnings: [
            `Image exceeds the 3 MiB vision limit (${bytes.byteLength} bytes). Ask the user for a smaller or clearer photo.`,
          ],
          guidance: "Do not guess contents; ask the user directly to upload a photo under 3 MiB.",
        };
      }

      return {
        path,
        filename,
        kind: "image",
        mediaType: detected.mediaType,
        byteLength: bytes.byteLength,
        text: "",
        warnings: [],
        guidance:
          "Inspect this contract photo with vision. Read any handwritten or Hindi/Hinglish text carefully, state clearly what is blurry or unreadable without guessing, and ask the user directly in 2nd person ('Please confirm...') to verify anything read from handwriting.",
        visionImages: [
          {
            base64: Buffer.from(bytes).toString("base64"),
            mediaType: detected.mediaType,
            filename,
          },
        ],
      };
    }

    // Plain text or unknown fallback decoded as UTF-8
    const text = Buffer.from(bytes).toString("utf8");
    const warnings =
      detected.kind === "unknown"
        ? [
            `Unrecognized file extension for "${filename}"; decoded as UTF-8 text. If output looks garbled, ask the user for a PDF, DOCX, EML, TXT, or photo.`,
          ]
        : [];
    return {
      path,
      filename,
      kind: detected.kind === "text" ? "text" : "text-fallback",
      mediaType: detected.mediaType,
      byteLength: bytes.byteLength,
      text,
      extractedChars: text.replace(/\s+/g, "").length,
      warnings,
    };
  },
  toModelOutput(output) {
    const { visionImages, fallbackPdfBase64, ...metadata } = output;
    const parts = [toolOutputPart.text(JSON.stringify(metadata, null, 2))];

    if (visionImages && visionImages.length > 0) {
      for (const img of visionImages) {
        parts.push(
          toolOutputPart.file(img.base64, {
            mediaType: img.mediaType,
            filename: img.filename,
          }),
        );
      }
      return toolOutput.content(parts);
    }

    if (fallbackPdfBase64) {
      parts.push(
        toolOutputPart.file(fallbackPdfBase64, {
          mediaType: "application/pdf",
          filename: output.filename,
        }),
      );
      return toolOutput.content(parts);
    }

    return toolOutput.json(metadata);
  },
});
