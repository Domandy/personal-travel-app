import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CloseButton, Sheet } from "./Sheet";

/**
 * Filters tucked behind one funnel button so lists stay uncluttered.
 * The button shows a count when any filter is on; the popover holds the
 * controls (usually FilterChips grouped with FilterGroup). Phones get a
 * bottom sheet so the bottom nav can't cover it; wider screens a popover.
 */
export function FilterMenu({
  active,
  onClear,
  label = "Filter",
  children,
}: {
  /** How many filters are on. Shown on the button. */
  active: number;
  onClear: () => void;
  label?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const wide = useWide();

  useEffect(() => {
    if (!open || !wide) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, wide]);

  const on = active > 0;
  const panel = (
    <>
      {children}
      <div className="flex items-center justify-between border-t border-rule pt-3">
        <button type="button" className="label min-h-11 hover:text-ink disabled:opacity-40" disabled={!on} onClick={onClear}>
          Clear filters
        </button>
        <button type="button" className="btn btn-primary min-h-11 px-4" onClick={() => setOpen(false)}>
          Done
        </button>
      </div>
    </>
  );
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-label={on ? `${label} (${active} on)` : label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`relative grid h-11 min-w-11 place-items-center rounded-full px-3 ${
          on ? "bg-ink text-white" : open ? "bg-soft text-ink" : "text-muted hover:bg-soft hover:text-ink"
        }`}
      >
        <span className="flex items-center gap-1.5">
          <FunnelIcon />
          {on && <span className="font-mono text-sm font-extrabold">{active}</span>}
        </span>
      </button>
      {open &&
        (wide ? (
          <div
            id={panelId}
            role="group"
            aria-label={label}
            className="absolute right-0 top-full z-40 mt-2 w-72 space-y-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-line"
          >
            {panel}
          </div>
        ) : (
          <Sheet title={label} onClose={() => setOpen(false)}>
            <div id={panelId} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">{label}</h2>
                <CloseButton onClick={() => setOpen(false)} />
              </div>
              {panel}
            </div>
          </Sheet>
        ))}
    </div>
  );
}

function useWide() {
  const query = "(min-width: 640px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** A titled set of chips inside a FilterMenu. */
export function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="label mb-2">{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** Toggle pill for one filter option. */
export function FilterChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${
        pressed ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft"
      }`}
    >
      {children}
    </button>
  );
}

function FunnelIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" />
    </svg>
  );
}
