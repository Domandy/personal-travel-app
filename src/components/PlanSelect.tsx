import { planOnDay } from "../../shared/memories";
import { compareItems, type ItineraryItem } from "../../shared/types";
import { formatTime } from "../lib/dates";
import { TYPE_TINTS } from "./ItineraryItemView";

/** Plans someone can attach a memory to on a day (including stays that run through it). */
function plansOn(plans: ItineraryItem[], day: string) {
  return plans.filter((p) => planOnDay(p, day)).sort(compareItems);
}

export function PlanSelect({ plans, day, value, onChange, id }: { plans: ItineraryItem[]; day: string; value: string | null; onChange: (v: string | null) => void; id?: string }) {
  const list = plansOn(plans, day);
  const chosen = list.find((p) => p.id === value);
  const tint = chosen ? TYPE_TINTS[chosen.type] : { bg: "var(--color-soft)", ink: "var(--color-ink)" };
  return (
    <select
      id={id}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="field font-bold"
      style={{ background: tint.bg, color: tint.ink }}
      aria-label="Attach to"
    >
      <option value="">Just the day</option>
      {list.map((p) => (
        <option key={p.id} value={p.id}>
          {p.startTime && p.day === day ? `${formatTime(p.startTime)} · ` : ""}
          {p.title}
        </option>
      ))}
    </select>
  );
}
