import { Link } from "react-router";
import { ITINERARY_TYPE_META, type ItineraryItem } from "../../shared/types";
import { formatDay, formatTime } from "../lib/dates";

const TYPE_COLORS: Record<ItineraryItem["type"], string> = {
  travel: "text-[#2F6F8F]",
  activity: "text-accent-ink",
  food: "text-[#6E7F3A]",
  stay: "text-[#7A4B6E]",
  note: "text-muted",
};

export function TypeStamp({ type }: { type: ItineraryItem["type"] }) {
  return (
    <span className={`stamp ${TYPE_COLORS[type]}`} title={ITINERARY_TYPE_META[type].label}>
      {ITINERARY_TYPE_META[type].code}
    </span>
  );
}

function timeLabel(item: ItineraryItem, onDay?: string) {
  if (!item.startTime) return item.endDay && onDay && onDay !== item.day ? `Continues from ${formatDay(item.day)}` : "Any time";
  if (onDay && onDay !== item.day) {
    const from = `${formatDay(item.day)} ${formatTime(item.startTime)}`;
    return item.endTime && item.endDay === onDay ? `${from} – ${formatTime(item.endTime)} today` : `${from} (continues)`;
  }
  const end = item.endTime ? formatTime(item.endTime) : null;
  const endDay = item.endDay && item.endDay !== item.day ? ` ${formatDay(item.endDay)}` : "";
  return end ? `${formatTime(item.startTime)} – ${end}${endDay}` : formatTime(item.startTime);
}

/** Compact row for the whole-trip list. */
export function ItemRow({ item, to }: { item: ItineraryItem; to: string }) {
  return (
    <Link to={to} className="grid grid-cols-[4.75rem_1fr] gap-3 py-2.5 hover:bg-paper/60">
      <span className={`pt-0.5 font-mono text-xs ${item.startTime ? "" : "text-muted"}`}>
        {item.startTime ? formatTime(item.startTime) : "—"}
      </span>
      <span className="min-w-0">
        <span className="flex items-start justify-between gap-2">
          <span className="font-medium leading-snug">{item.title}</span>
          <TypeStamp type={item.type} />
        </span>
        {item.location && <span className="block truncate text-sm text-muted">{item.location}</span>}
      </span>
    </Link>
  );
}

/** Full card for the single-day view. */
export function ItemCard({ item, editTo, onDay }: { item: ItineraryItem; editTo?: string; onDay?: string }) {
  const maps = item.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location)}` : null;
  return (
    <article className="card relative p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-sm">{timeLabel(item, onDay)}</p>
        <TypeStamp type={item.type} />
      </div>
      <h3 className="mt-1 font-display text-xl leading-snug">{item.title}</h3>
      {item.location && (
        <a href={maps!} target="_blank" rel="noreferrer" className="mt-1 block text-sm text-muted underline decoration-rule underline-offset-4">
          {item.location}
        </a>
      )}
      {item.notes && <p className="mt-3 whitespace-pre-wrap text-[0.95rem]">{item.notes}</p>}
      {(item.confirmation || item.url || editTo) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t-[1.5px] border-dashed border-rule pt-3">
          {item.confirmation && (
            <span className="font-mono text-xs">
              <span className="label">Ref</span> {item.confirmation}
            </span>
          )}
          {item.url && (
            <a href={item.url} target="_blank" rel="noreferrer" className="label underline underline-offset-4">
              Open link ↗
            </a>
          )}
          {editTo && (
            <Link to={editTo} className="label ml-auto hover:text-ink">
              Edit
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
