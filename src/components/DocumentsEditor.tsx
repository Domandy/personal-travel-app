import { useRef, useState } from "react";
import { DOCUMENT_ACCEPT, MAX_DOCUMENTS_PER_PLAN, MAX_DOCUMENT_BYTES, MAX_DOCUMENT_NAME, WRONG_TYPE, formatBytes, nameFromFile, sniffDocument, type PlanDocument } from "../../shared/documents";
import { DocumentIcon } from "./DocumentList";

/** A document on the form: already on the plan (`saved`), or picked and waiting for Save (`file`). */
export interface DocumentRow {
  key: string;
  name: string;
  saved?: PlanDocument;
  file?: File;
}

export const documentRows = (docs: PlanDocument[]): DocumentRow[] => docs.map((d) => ({ key: d.id, name: d.name, saved: d }));

/** Booking PDFs and tickets for a plan. Nothing is sent or removed until the plan is saved. */
export function DocumentsEditor({ rows, setRows, disabled }: { rows: DocumentRow[]; setRows: (r: DocumentRow[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<string[]>([]);

  async function add(files: File[]) {
    const next = [...rows];
    const bad: string[] = [];
    for (const file of files) {
      if (next.length >= MAX_DOCUMENTS_PER_PLAN) {
        bad.push(`A plan can have up to ${MAX_DOCUMENTS_PER_PLAN} documents.`);
        break;
      }
      if (file.size > MAX_DOCUMENT_BYTES) bad.push(`${file.name} is too big (max ${formatBytes(MAX_DOCUMENT_BYTES)}).`);
      else if (!sniffDocument(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) bad.push(`${file.name} can't be added. ${WRONG_TYPE}.`);
      else next.push({ key: crypto.randomUUID(), name: nameFromFile(file.name), file });
    }
    setProblems(bad);
    setRows(next);
  }

  return (
    <fieldset className="space-y-3 rounded-lg border border-line bg-paper/50 p-3" disabled={disabled}>
      <legend className="label px-1">Documents</legend>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 rounded-md border border-line bg-card p-2.5">
          <DocumentIcon className="h-5 w-5 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <input
              className="field min-h-11 min-w-0 py-1 text-sm"
              value={r.name}
              onChange={(e) => setRows(rows.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
              maxLength={MAX_DOCUMENT_NAME}
              required
              aria-label="Document name"
            />
            <p className="mt-1 px-1 text-xs text-muted">
              {formatBytes(r.saved?.bytes ?? r.file!.size)}
              {!r.saved && " · uploads when you save"}
            </p>
          </div>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center text-xl text-muted hover:text-danger" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`Remove ${r.name || "document"}`}>
            ×
          </button>
        </div>
      ))}
      <input
        ref={input}
        type="file"
        accept={DOCUMENT_ACCEPT}
        multiple
        hidden
        aria-label="Choose documents"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void add(files);
        }}
      />
      <button type="button" className="btn w-full" onClick={() => input.current?.click()}>
        + Add a PDF or picture
      </button>
      {problems.map((p) => (
        <p key={p} role="alert" className="text-sm font-medium text-danger">
          {p}
        </p>
      ))}
      {!rows.length && !problems.length && <p className="text-sm text-muted">Tickets, booking confirmations, vouchers.</p>}
    </fieldset>
  );
}
