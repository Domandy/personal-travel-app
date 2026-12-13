import { memoryUrl } from "../lib/api";
import { formatDuration } from "../lib/media";
import type { Memory } from "../../shared/memories";
import type { ItineraryType } from "../../shared/types";
import { TYPE_TINTS } from "./ItineraryItemView";

const TYPE_SHORT: Record<ItineraryType, string> = { activity: "Activity", food: "Food", stay: "Stay", travel: "Travel", note: "Note" };

/** Square preview of a memory: its picture, or the start of a note. */
export function MemoryThumb({
  memory: m,
  planType,
  showType = false,
  rounded = "rounded-xl",
  className = "",
}: {
  memory: Memory;
  planType?: ItineraryType | null;
  showType?: boolean;
  rounded?: string;
  className?: string;
}) {
  if (m.kind === "note") {
    return (
      <span className={`relative block aspect-square overflow-hidden bg-butter p-2 text-left text-[0.8125rem] leading-snug text-[#4A3600] ${rounded} ${className}`}>
        <span className="line-clamp-5">{m.text}</span>
      </span>
    );
  }
  const showImg = m.hasThumb || m.kind === "photo";
  return (
    <span className={`relative block aspect-square overflow-hidden bg-soft ${rounded} ${className}`}>
      {showImg ? (
        <img src={memoryUrl(m, "thumb")} alt={m.text ?? ""} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-muted">
          <PlayIcon className="h-6 w-6" />
        </span>
      )}
      {showType && planType && (
        <span
          className="absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[0.625rem] font-extrabold uppercase tracking-wide"
          style={{ background: TYPE_TINTS[planType].bg, color: TYPE_TINTS[planType].ink }}
        >
          {TYPE_SHORT[planType]}
        </span>
      )}
      {m.kind === "video" && (
        <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-ink/75 px-1.5 py-0.5 font-mono text-[0.6875rem] font-bold text-white">
          <PlayIcon className="h-2.5 w-2.5" />
          {formatDuration(m.durationSec) || "Video"}
        </span>
      )}
    </span>
  );
}

export function PlayIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
    </svg>
  );
}
