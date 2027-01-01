/**
 * Documents on a plan: booking confirmations, tickets, vouchers. The helpers
 * here are shared by the Worker and the app.
 */
export interface PlanDocument {
  id: string;
  tripId: string;
  itemId: string;
  /** What people see, e.g. "Boarding pass". Starts as the file's name without its extension. */
  name: string;
  contentType: DocumentType;
  bytes: number;
  createdAt: string;
}

/** Everything here can be shown inside the app on any phone. */
export const DOCUMENT_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export type DocumentType = keyof typeof DOCUMENT_TYPES;

/** For file pickers. Leaving HEIC out makes iPhones hand over a JPEG instead. */
export const DOCUMENT_ACCEPT = ["application/pdf", ".pdf", "image/jpeg", "image/png", "image/webp"].join(",");

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_PLAN = 20;
export const MAX_DOCUMENT_NAME = 120;

export const WRONG_TYPE = "Use a PDF or a picture (JPG, PNG or WebP)";

/**
 * Works out a file's type from its first bytes. Names and browser-supplied
 * types can't be trusted: these files are served from the app's own address.
 */
export function sniffDocument(head: Uint8Array): DocumentType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head[0] === 0x89 && ascii(1, 8) === "PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  // PDF readers accept a little junk before the header, and some booking sites send it.
  if (ascii(0, 1024).includes("%PDF-")) return "application/pdf";
  return null;
}

/** "e-ticket 123.PDF" -> "e-ticket 123" */
export const nameFromFile = (file: string) => file.replace(/\.(pdf|jpe?g|png|webp)$/i, "").trim().slice(0, MAX_DOCUMENT_NAME).trim() || "Document";

/** A safe name to save the file under, with the right extension. */
export const fileNameFor = (d: Pick<PlanDocument, "name" | "contentType">) =>
  `${d.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "Document"}.${DOCUMENT_TYPES[d.contentType]}`;

/** "240 KB", "1.4 MB" */
export const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
