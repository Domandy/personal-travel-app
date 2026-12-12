import type { TravelMode } from "../../shared/travel";

/** Simple line icons, drawn to match the retro-minimal style. */
const PATHS: Record<TravelMode, string> = {
  plane: "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z",
  train: "M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 11h16M8 15h.01M16 15h.01M7 18l-2 3M17 18l2 3",
  car: "M3 16v-4l2-5a2 2 0 0 1 2-1.3h10A2 2 0 0 1 19 7l2 5v4a1 1 0 0 1-1 1h-1M3 16a1 1 0 0 0 1 1h1M4 12h16M7.5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM16.5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM9.5 17h5",
  bus: "M6 3h12a2 2 0 0 1 2 2v12H4V5a2 2 0 0 1 2-2zM4 11h16M4 7h16M7 17v3M17 17v3M7.5 14h.01M16.5 14h.01",
  ferry: "M3 17c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0 3-1.2 4.5 0M5 14l-1-4h16l-1 4M7 10V6h10v4M12 3v3",
  bike: "M5.5 18a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zM18.5 18a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zM5.5 14.5 9 8h6l3.5 6.5M9 8l3 6.5h-6.5M12 14.5 15 8M13.5 5.5H16",
  walk: "M13 4.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM9 21l2.5-6.5L14 17v4M11.5 14.5 12.5 9l-3 1.5L8 13.5M12.5 9l2 3 3 1",
  other: "M4 12h14M13 6l6 6-6 6",
};

export function TravelIcon({ mode, className = "h-5 w-5" }: { mode: TravelMode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[mode]} />
    </svg>
  );
}
