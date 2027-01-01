import { useEffect, useRef, useState } from "react";
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type PDFPageProxy, type RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { fileNameFor, type PlanDocument } from "../../shared/documents";
import { documentUrl } from "../lib/api";
import { CloseButton } from "./Sheet";
import { Loading } from "./ui";

GlobalWorkerOptions.workerSrc = workerSrc;
/** Fonts and decoders some PDFs need; copied into the build by vite.config.ts. */
const PDF_ASSETS = {
  cMapUrl: "/pdfjs/cmaps/",
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
  iccUrl: "/pdfjs/iccs/",
};

/**
 * Shows a document full screen, inside the app. Opening the file as its own
 * page would trap people on iPhones: from the home screen there is no back
 * button on a PDF.
 */
export default function DocumentViewer({ document: doc, onClose }: { document: PlanDocument; onClose: () => void }) {
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    let url: string | undefined;
    fetch(documentUrl(doc), { credentials: "same-origin", signal: stop.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const blob = new Blob([await res.arrayBuffer()], { type: doc.contentType });
        if (stop.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setFile({ blob, url });
      })
      .catch(() => {
        if (!stop.signal.aborted) setError("This document couldn't be loaded. Check your connection and try again.");
      });
    return () => {
      stop.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-paper text-ink" role="dialog" aria-modal="true" aria-label={doc.name}>
      <header className="flex items-center gap-2 border-b border-line bg-card px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h2 className="min-w-0 flex-1 truncate font-extrabold">{doc.name}</h2>
        {file && <SaveButton doc={doc} blob={file.blob} url={file.url} />}
        <CloseButton onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {error ? (
          <Problem text={error} />
        ) : !file ? (
          <Loading label="Opening" />
        ) : doc.contentType === "application/pdf" ? (
          <PdfPages blob={file.blob} />
        ) : (
          <img src={file.url} alt={doc.name} className="mx-auto h-auto max-w-full rounded-md" />
        )}
      </div>
    </div>
  );
}

const Problem = ({ text }: { text: string }) => (
  <p role="alert" className="mx-auto max-w-sm py-16 text-center">
    {text}
  </p>
);

/** Phones get the share sheet (save to Files, AirDrop, print); computers download. */
function SaveButton({ doc, blob, url }: { doc: PlanDocument; blob: Blob; url: string }) {
  const name = fileNameFor(doc);
  const [files] = useState(() => [new File([blob], name, { type: blob.type })]);
  const share = matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files });
  if (!share) {
    return (
      <a href={url} download={name} className="btn shrink-0">
        Download
      </a>
    );
  }
  return (
    // Closing the share sheet rejects the promise; nothing to do.
    <button type="button" className="btn shrink-0" onClick={() => navigator.share({ files }).catch(() => {})}>
      Share
    </button>
  );
}

function PdfPages({ blob }: { blob: Blob }) {
  const [pages, setPages] = useState<PDFPageProxy[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    let task: ReturnType<typeof getDocument> | undefined;
    (async () => {
      const data = new Uint8Array(await blob.arrayBuffer());
      if (gone) return;
      task = getDocument({ data, ...PDF_ASSETS });
      const pdf: PDFDocumentProxy = await task.promise;
      const all = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
      if (!gone) setPages(all);
    })().catch((e: unknown) => {
      if (gone) return;
      const locked = (e as { name?: string } | null)?.name === "PasswordException";
      setError(locked ? "This PDF has a password. Save it with the button above, then open it in another app." : "This PDF can't be shown here. Save it with the button above, then open it in another app.");
    });
    return () => {
      gone = true;
      void task?.destroy();
    };
  }, [blob]);

  if (error) return <Problem text={error} />;
  if (!pages) return <Loading label="Opening" />;
  return (
    <ol className="mx-auto max-w-3xl space-y-3">
      {pages.map((p) => (
        <li key={p.pageNumber}>
          <PdfPage page={p} count={pages.length} />
        </li>
      ))}
    </ol>
  );
}

/** Draws a page when it comes near the screen and frees it after, as phones limit canvas memory. */
function PdfPage({ page, count }: { page: PDFPageProxy; count: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = page.getViewport({ scale: 1 });

  useEffect(() => {
    const el = canvas.current!;
    let task: RenderTask | undefined;
    const clear = () => {
      task?.cancel();
      task = undefined;
      el.width = el.height = 0;
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return clear();
        if (task) return;
        // At least double, so barcodes stay sharp when someone zooms in.
        const scale = (el.clientWidth * Math.min(3, Math.max(2, devicePixelRatio))) / size.width;
        const viewport = page.getViewport({ scale });
        el.width = Math.floor(viewport.width);
        el.height = Math.floor(viewport.height);
        task = page.render({ canvas: el, viewport });
        task.promise.catch(() => {});
      },
      { rootMargin: "800px 0px" },
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      clear();
    };
  }, [page, size.width]);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={`Page ${page.pageNumber} of ${count}`}
      className="block w-full rounded-md bg-white shadow-[var(--shadow-soft)]"
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    />
  );
}
