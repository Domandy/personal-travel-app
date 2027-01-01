import { lazy, Suspense, useState } from "react";
import { formatBytes, type PlanDocument } from "../../shared/documents";

const DocumentViewer = lazy(() => import("./DocumentViewer"));

export function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5" />
    </svg>
  );
}

/** A plan's documents on its card. Tapping one opens it inside the app. */
export function DocumentList({ documents }: { documents: PlanDocument[] }) {
  const [open, setOpen] = useState<PlanDocument | null>(null);
  if (!documents.length) return null;
  return (
    <>
      <ul className="mt-3 space-y-1.5" aria-label="Documents">
        {documents.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => setOpen(d)} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-white/75 px-3 py-2 text-left text-sm hover:bg-white/95">
              <DocumentIcon className="h-5 w-5 shrink-0 opacity-75" />
              <span className="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
              <span className="shrink-0 font-mono text-xs font-semibold opacity-80">
                {d.contentType === "application/pdf" ? "PDF" : "Picture"} · {formatBytes(d.bytes)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Suspense fallback={null}>
          <DocumentViewer document={open} onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </>
  );
}
