import { extname } from "node:path";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_VISION_PAGES = 5;
const MIN_TEXT_CHARS_PER_PAGE = 40;

export type DocumentKind = "pdf" | "docx" | "eml" | "text" | "image" | "unknown";

export type DetectedDocument = {
  kind: DocumentKind;
  mediaType: string;
};

export type ExtractedPdfPage = {
  pageNumber: number;
  text: string;
  charCount: number;
  isLikelyScanned: boolean;
};

export type ExtractedVisionImage = {
  base64: string;
  mediaType: string;
  filename: string;
  pageNumber?: number;
};

export type ExtractedPdfResult = {
  pageCount: number;
  pages: ExtractedPdfPage[];
  text: string;
  extractedChars: number;
  isLikelyScanned: boolean;
  scannedPageNumbers: number[];
  visionImages: ExtractedVisionImage[];
  warnings: string[];
};

export type ExtractedEmlResult = {
  headers: {
    from?: string;
    to?: string;
    subject?: string;
    date?: string;
  };
  bodyText: string;
  attachments: Array<{ filename: string; mediaType: string }>;
};

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.byteLength < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

export function detectDocumentKind(filePath: string, bytes: Uint8Array): DetectedDocument {
  const ext = extname(filePath).toLowerCase();

  // Check magic bytes first so misnamed uploads still resolve safely.
  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { kind: "pdf", mediaType: "application/pdf" };
  }
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: "image", mediaType: "image/png" };
  }
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { kind: "image", mediaType: "image/jpeg" };
  }
  if (
    startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    return { kind: "image", mediaType: "image/gif" };
  }
  if (
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.byteLength >= 12 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { kind: "image", mediaType: "image/webp" };
  }
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) && ext === ".docx") {
    return {
      kind: "docx",
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  switch (ext) {
    case ".pdf":
      return { kind: "pdf", mediaType: "application/pdf" };
    case ".docx":
      return {
        kind: "docx",
        mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      };
    case ".eml":
      return { kind: "eml", mediaType: "message/rfc822" };
    case ".png":
      return { kind: "image", mediaType: "image/png" };
    case ".jpg":
    case ".jpeg":
      return { kind: "image", mediaType: "image/jpeg" };
    case ".webp":
      return { kind: "image", mediaType: "image/webp" };
    case ".gif":
      return { kind: "image", mediaType: "image/gif" };
    case ".txt":
    case ".md":
    case ".csv":
    case ".json":
    case ".log":
    case ".tsv":
      return { kind: "text", mediaType: "text/plain" };
    default:
      return { kind: "unknown", mediaType: "application/octet-stream" };
  }
}

export async function extractDocxDocument(
  bytes: Uint8Array,
): Promise<{ text: string; warnings: string[] }> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return {
    text: result.value.trim(),
    warnings: result.messages.map((m) => `${m.type}: ${m.message}`),
  };
}

export async function extractPdfDocument(
  bytes: Uint8Array,
  filename: string,
): Promise<ExtractedPdfResult> {
  const { getDocumentProxy, extractText, inspectPages, extractImages } = await import("unpdf");

  // Pass a copy because PDF.js can transfer/detach the underlying buffer.
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const warnings: string[] = [];

  try {
    const { totalPages, text: pageTexts } = await extractText(pdf, { mergePages: false });
    let inspections: Array<{
      textLength: number;
      imageCount: number;
      imageCoverage: number;
    }> = [];
    try {
      const inspected = await inspectPages(pdf);
      inspections = inspected.pages;
    } catch (error) {
      warnings.push(
        `Page inspection failed (${error instanceof Error ? error.message : String(error)}).`,
      );
    }

    const pages: ExtractedPdfPage[] = [];
    const scannedPageNumbers: number[] = [];

    for (let i = 0; i < totalPages; i++) {
      const pageNumber = i + 1;
      const raw = (pageTexts[i] ?? "").trim();
      const nonWhitespaceChars = raw.replace(/\s+/g, "").length;
      const pageInfo = inspections[i];
      const hasSignificantImage =
        pageInfo !== undefined && (pageInfo.imageCoverage >= 0.25 || pageInfo.imageCount > 0);
      const isLikelyScanned =
        nonWhitespaceChars === 0 ||
        (nonWhitespaceChars < MIN_TEXT_CHARS_PER_PAGE && hasSignificantImage);

      if (isLikelyScanned) {
        scannedPageNumbers.push(pageNumber);
      }
      pages.push({
        pageNumber,
        text: raw,
        charCount: nonWhitespaceChars,
        isLikelyScanned,
      });
    }

    const extractedChars = pages.reduce((sum, p) => sum + p.charCount, 0);
    const isLikelyScanned =
      extractedChars < MIN_TEXT_CHARS_PER_PAGE || scannedPageNumbers.length > 0;

    const visionImages: ExtractedVisionImage[] = [];
    if (isLikelyScanned) {
      const targetPages =
        scannedPageNumbers.length > 0
          ? scannedPageNumbers.slice(0, MAX_VISION_PAGES)
          : pages.slice(0, MAX_VISION_PAGES).map((p) => p.pageNumber);

      for (const pageNumber of targetPages) {
        try {
          const images = await extractImages(pdf, pageNumber, { format: "png" });
          for (const img of images) {
            if (visionImages.length >= MAX_VISION_PAGES) break;
            if (img.width <= 64 || img.height <= 64) continue;
            if (img.data.byteLength > MAX_IMAGE_BYTES) {
              warnings.push(
                `Page ${pageNumber} image skipped because it exceeds the 3 MiB vision limit (${img.data.byteLength} bytes).`,
              );
              continue;
            }
            visionImages.push({
              base64: Buffer.from(img.data).toString("base64"),
              mediaType: "image/png",
              filename: `${filename}-page-${pageNumber}.png`,
              pageNumber,
            });
          }
        } catch (error) {
          warnings.push(
            `Could not extract image from page ${pageNumber}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }

    const formattedText = pages
      .map((p) =>
        p.text.length > 0
          ? `--- Page ${p.pageNumber} ---\n${p.text}`
          : `--- Page ${p.pageNumber} ---\n[No extractable text; likely scanned page]`,
      )
      .join("\n\n");

    return {
      pageCount: totalPages,
      pages,
      text: formattedText,
      extractedChars,
      isLikelyScanned,
      scannedPageNumbers,
      visionImages,
      warnings,
    };
  } finally {
    const disposable = pdf as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    await disposable.destroy?.().catch(() => {});
    await disposable.cleanup?.().catch(() => {});
  }
}

function parseHeadersBlock(rawHeaderBlock: string): Record<string, string> {
  const unfolded = rawHeaderBlock.replace(/\r?\n[ \t]+/g, " ");
  const headers: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const colonIndex = line.indexOf(":");
    if (colonIndex <= 0) continue;
    const key = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();
    if (!headers[key]) {
      headers[key] = value;
    }
  }
  return headers;
}

function decodeTransferBody(body: string, encoding: string | undefined): string {
  const normalized = (encoding ?? "").trim().toLowerCase();
  if (normalized === "base64") {
    const cleaned = body.replace(/\s+/g, "");
    return Buffer.from(cleaned, "base64").toString("utf8");
  }
  if (normalized === "quoted-printable") {
    const withoutSoftBreaks = body.replace(/=\r?\n/g, "");
    const bytes: number[] = [];
    for (let i = 0; i < withoutSoftBreaks.length; i++) {
      if (
        withoutSoftBreaks[i] === "=" &&
        i + 2 < withoutSoftBreaks.length &&
        /^[0-9a-fA-F]{2}$/.test(withoutSoftBreaks.slice(i + 1, i + 3))
      ) {
        bytes.push(Number.parseInt(withoutSoftBreaks.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        const encoded = Buffer.from(withoutSoftBreaks[i]!, "utf8");
        for (const b of encoded) bytes.push(b);
      }
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return body;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBoundary(contentType: string | undefined): string | undefined {
  if (!contentType) return undefined;
  const match = /boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  return match?.[1] ?? match?.[2];
}

function extractFilenameParam(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = /(?:file)?name\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(value);
  return match?.[1] ?? match?.[2];
}

function walkMimeEntity(
  rawEntity: string,
  plainBodies: string[],
  htmlBodies: string[],
  attachments: Array<{ filename: string; mediaType: string }>,
): void {
  const sepMatch = /\r?\n\r?\n/.exec(rawEntity);
  const rawHeaders = sepMatch ? rawEntity.slice(0, sepMatch.index) : "";
  const body = sepMatch ? rawEntity.slice(sepMatch.index + sepMatch[0].length) : rawEntity;
  const headers = parseHeadersBlock(rawHeaders);

  const contentType = headers["content-type"] ?? "text/plain";
  const mediaType = contentType.split(";")[0]!.trim().toLowerCase() || "text/plain";
  const disposition = (headers["content-disposition"] ?? "").toLowerCase();
  const boundary = extractBoundary(contentType);

  if (mediaType.startsWith("multipart/") && boundary) {
    const marker = `--${boundary}`;
    const chunks = body.split(marker);
    for (let i = 1; i < chunks.length; i++) {
      const part = chunks[i]!;
      if (part.startsWith("--")) break;
      const trimmed = part.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
      if (trimmed.length > 0) {
        walkMimeEntity(trimmed, plainBodies, htmlBodies, attachments);
      }
    }
    return;
  }

  const filename =
    extractFilenameParam(headers["content-disposition"]) ??
    extractFilenameParam(contentType);
  if (disposition.startsWith("attachment") || (filename && !mediaType.startsWith("text/"))) {
    attachments.push({ filename: filename ?? "unnamed-attachment", mediaType });
    return;
  }

  const decoded = decodeTransferBody(body, headers["content-transfer-encoding"]).trim();
  if (!decoded) return;

  if (mediaType === "text/plain") {
    plainBodies.push(decoded);
  } else if (mediaType === "text/html") {
    htmlBodies.push(stripHtmlToText(decoded));
  }
}

export function parseEmlDocument(rawText: string): ExtractedEmlResult {
  const sepMatch = /\r?\n\r?\n/.exec(rawText);
  const topHeaders = parseHeadersBlock(sepMatch ? rawText.slice(0, sepMatch.index) : rawText);

  const plainBodies: string[] = [];
  const htmlBodies: string[] = [];
  const attachments: Array<{ filename: string; mediaType: string }> = [];

  walkMimeEntity(rawText, plainBodies, htmlBodies, attachments);

  const bodyText =
    plainBodies.length > 0
      ? plainBodies.join("\n\n").trim()
      : htmlBodies.join("\n\n").trim();

  return {
    headers: {
      from: topHeaders["from"],
      to: topHeaders["to"],
      subject: topHeaders["subject"],
      date: topHeaders["date"],
    },
    bodyText,
    attachments,
  };
}
