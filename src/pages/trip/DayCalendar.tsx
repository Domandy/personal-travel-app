import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { addDays, formatDayMonth, formatWeekday, parseDay, todayIso } from "../../lib/dates";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const monthLabel = (d: string) => parseDay(d).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
/** Monday = 0 … Sunday = 6. */
const weekdayIndex = (d: string) => (parseDay(d).getUTCDay() + 6) % 7;

/** Trip days grouped by month, each month padded to whole Monday-first weeks. */
function months(days: string[]) {
  const out: { key: string; cells: (string | null)[] }[] = [];
  for (const d of days) {
    const key = d.slice(0, 7);
    let m = out[out.length - 1];
    if (!m || m.key !== key) {
      m = { key, cells: [] };
      // Lead with the month's earlier dates so the week starts on Monday.
      for (let i = weekdayIndex(d); i > 0; i--) m.cells.push(addDays(d, -i).slice(0, 7) === key ? addDays(d, -i) : null);
      out.push(m);
    }
    const last = m.cells[m.cells.length - 1];
    // Fill any gap (extra days outside the trip can leave holes).
    if (last) for (let g = addDays(last, 1); g < d && g.slice(0, 7) === key; g = addDays(g, 1)) m.cells.push(g);
    m.cells.push(d);
  }
  for (const m of out) {
    while (m.cells.length % 7) {
      const last = m.cells[m.cells.length - 1];
      const nextDay = last ? addDays(last, 1) : null;
      m.cells.push(nextDay && nextDay.slice(0, 7) === m.key ? nextDay : null);
    }
  }
  return out;
}

/** The day heading doubles as a button that drops down a calendar of the trip. */
export function DayCalendar({ day, days, base }: { day: string; days: string[]; base: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const inTrip = new Set(days);
  const today = todayIso();

  useEffect(() => setOpen(false), [day]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex min-h-11 items-center gap-2 text-left"
      >
        <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-[1.75rem]">
          {formatWeekday(day)}, {formatDayMonth(day)}
        </h2>
        <svg viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="dialog" aria-label="Pick a day" className="absolute left-0 top-full z-30 mt-2 max-h-[60vh] w-[min(22rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-2xl bg-card p-4 shadow-[0_12px_32px_rgb(63_65_78/0.16)]">
          {months(days).map((m) => (
            <div key={m.key}>
              <p className="mb-2 text-sm font-extrabold">{monthLabel(`${m.key}-01`)}</p>
              <div className="grid grid-cols-7 text-center text-[0.6875rem] font-semibold text-muted">
                {WEEKDAYS.map((w, i) => <span key={i} className="pb-1">{w}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center tabular-nums">
                {m.cells.map((d, i) => {
                  if (!d) return <span key={i} />;
                  const n = Number(d.slice(8, 10));
                  if (!inTrip.has(d)) return <span key={d} className="grid h-10 place-items-center text-sm text-muted/50">{n}</span>;
                  const on = d === day;
                  return (
                    <Link
                      key={d}
                      to={`${base}/day/${d}`}
                      aria-current={on ? "date" : undefined}
                      aria-label={`${formatWeekday(d)} ${formatDayMonth(d)}`}
                      className={`grid h-10 place-items-center rounded-xl text-sm font-semibold transition ${
                        on ? "bg-ink font-extrabold text-white" : "bg-tangerine/15 hover:bg-tangerine/30"
                      } ${d === today && !on ? "ring-2 ring-tangerine" : ""}`}
                    >
                      {n}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
