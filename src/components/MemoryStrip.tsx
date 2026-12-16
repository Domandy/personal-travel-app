import { useEffect, useRef, useState } from "react";
import type { Memory } from "../../shared/memories";
import { MemoryThumb } from "./MemoryThumb";

const MAX = 5;

/** A row of small thumbnails under a plan, with a + to add more. */
export function MemoryStrip({
  memories,
  onOpen,
  onAdd,
  label,
}: {
  memories: Memory[];
  onOpen: (m: Memory) => void;
  onAdd?: () => void;
  label: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  });
  if (!memories.length && !onAdd) return null;
  const shown = memories.slice(0, memories.length > MAX ? MAX - 1 : MAX);
  const extra = memories.length - shown.length;
  return (
    <ul ref={ref} data-overflow={overflow} className="fade-x mt-2 flex gap-1.5 overflow-x-auto" aria-label={label}>
      {shown.map((m) => (
        <li key={m.id} className="w-16 shrink-0">
          <button type="button" onClick={() => onOpen(m)} className="block w-full" aria-label={m.kind === "note" ? "Open note" : `Open ${m.kind}`}>
            <MemoryThumb memory={m} rounded="rounded-[10px]" />
          </button>
        </li>
      ))}
      {extra > 0 && (
        <li className="w-16 shrink-0">
          <button
            type="button"
            onClick={() => onOpen(memories[shown.length])}
            className="grid aspect-square w-full place-items-center rounded-[10px] bg-soft font-extrabold tabular-nums"
            aria-label={`${extra} more`}
          >
            +{extra}
          </button>
        </li>
      )}
      {onAdd && (
        <li className="w-16 shrink-0">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add photos, videos or a note"
            title="Add memories"
            className="grid aspect-square w-full place-items-center rounded-[10px] border-2 border-dashed border-line-strong text-muted transition hover:border-ink hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="icon h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </li>
      )}
    </ul>
  );
}
