import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MAX_UPLOAD_BYTES, matchPlan } from "../../../shared/memories";
import { compareItems, type ItineraryItem, type TripDetail } from "../../../shared/types";
import { api, uploadMemoryFile } from "../../lib/api";
import { derive, kindOf, takenAt, type PreparedFile } from "../../lib/media";
import { formatDayMonth, formatTime, formatWeekday, todayIso } from "../../lib/dates";
import { CloseButton, Sheet } from "../../components/Sheet";
import { FormError } from "../../components/ui";
import { TYPE_TINTS } from "../../components/ItineraryItemView";
import { memoriesKey } from "./memoriesQueries";

type Step = "menu" | "review" | "note";

interface Picked extends PreparedFile {
  key: string;
  itemId: string | null;
  status: "waiting" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
}

const dayLabel = (d: string) => `${formatWeekday(d).slice(0, 3)} ${formatDayMonth(d)}`;

/** Plans someone can attach a memory to on a day (including stays that run through it). */
function plansOn(plans: ItineraryItem[], day: string) {
  return plans.filter((p) => p.day === day || (p.endDay && p.day < day && p.endDay >= day)).sort(compareItems);
}

function PlanSelect({ plans, day, value, onChange, id }: { plans: ItineraryItem[]; day: string; value: string | null; onChange: (v: string | null) => void; id?: string }) {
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

/**
 * Adding photos, videos and notes. Photos are sorted into days and plans by
 * the time they were taken; people can change any group before uploading.
 */
export function AddMemories({
  trip,
  plans,
  day: startDay,
  itemId: startItem,
  start = "menu",
  onClose,
}: {
  trip: TripDetail;
  plans: ItineraryItem[];
  /** Day the person was looking at, used for notes and camera shots. */
  day?: string;
  /** Plan to attach everything to (from a plan's + button). */
  itemId?: string | null;
  start?: Step;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>(start);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const defaultDay = startDay ?? (trip.startDate && todayIso() >= trip.startDate && (!trip.endDate || todayIso() <= trip.endDate) ? todayIso() : trip.startDate ?? todayIso());

  // Free the previews when the sheet closes.
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  useEffect(() => () => pickedRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const fixedPlan = startItem ? plans.find((p) => p.id === startItem) : undefined;
    const out: Picked[] = [];
    const skipped: string[] = [];
    for (const file of Array.from(list)) {
      const kind = kindOf(file);
      if (!kind) {
        skipped.push(`${file.name} isn't a photo or video`);
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        skipped.push(`${file.name} is over ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB`);
        continue;
      }
      const when = await takenAt(file, trip.timeZone);
      const day = fixedPlan ? (startDay ?? fixedPlan.day) : when.day;
      out.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        kind,
        preview: URL.createObjectURL(file),
        day,
        time: when.time,
        itemId: fixedPlan ? fixedPlan.id : matchPlan(day, when.time, plans),
        status: "waiting",
        progress: 0,
      });
    }
    if (skipped.length) setError(new Error(`Skipped: ${skipped.join("; ")}`));
    if (out.length) {
      setPicked((prev) => [...prev, ...out]);
      setStep("review");
    }
  }

  // Groups of photos that share a day and plan.
  const groups = useMemo(() => {
    const map = new Map<string, Picked[]>();
    for (const p of [...picked].sort((a, b) => (a.day + (a.time ?? "")).localeCompare(b.day + (b.time ?? "")))) {
      const k = `${p.day}|${p.itemId ?? ""}`;
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return [...map.entries()].map(([k, items]) => ({ key: k, day: items[0].day, itemId: items[0].itemId, items }));
  }, [picked]);

  const patch = (keys: string[], change: Partial<Picked>) => setPicked((prev) => prev.map((p) => (keys.includes(p.key) ? { ...p, ...change } : p)));
  const remove = (key: string) =>
    setPicked((prev) => {
      const gone = prev.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((p) => p.key !== key);
    });

  async function upload() {
    setBusy(true);
    setError(null);
    let failed = 0;
    for (const p of picked) {
      if (p.status === "done") continue;
      patch([p.key], { status: "uploading", progress: 0, error: undefined });
      try {
        const d = await derive(p);
        const m = await api.addMemory(trip.id, {
          kind: p.kind,
          day: p.day,
          takenTime: p.time,
          itemId: p.itemId,
          contentType: p.file.type || (p.kind === "photo" ? "image/heic" : "video/mp4"),
          width: d.width,
          height: d.height,
          durationSec: d.durationSec,
        });
        if (d.thumb) await uploadMemoryFile(m, "thumb", d.thumb);
        await uploadMemoryFile(m, "file", p.file, (f) => patch([p.key], { progress: f }));
        patch([p.key], { status: "done", progress: 1 });
      } catch (e) {
        failed++;
        patch([p.key], { status: "error", error: e instanceof Error ? e.message : "Upload failed" });
      }
    }
    await qc.invalidateQueries({ queryKey: memoriesKey(trip.id) });
    setBusy(false);
    if (!failed) onClose();
    else setError(new Error(`${failed} didn't upload. Tap Upload to try those again.`));
  }

  const total = picked.length;
  const done = picked.filter((p) => p.status === "done").length;
  const overall = total ? picked.reduce((s, p) => s + (p.status === "done" ? 1 : p.progress), 0) / total : 0;

  const inputs = (
    <>
      <input ref={libraryRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => (onFiles(e.target.files), (e.target.value = ""))} />
      <input ref={cameraRef} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => (onFiles(e.target.files), (e.target.value = ""))} />
    </>
  );

  if (step === "note") return <NoteForm trip={trip} plans={plans} day={defaultDay} itemId={startItem ?? null} onClose={onClose} />;

  if (step === "menu") {
    const forPlan = startItem ? plans.find((p) => p.id === startItem) : undefined;
    return (
      <Sheet title="Add memories" onClose={onClose}>
        {inputs}
        <div className="mb-4 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-xl font-extrabold">Add memories</h2>
            <p className="text-sm text-muted">{forPlan ? `To ${forPlan.title}` : "Sorted into days and plans by when they were taken"}</p>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        <div className="space-y-2.5">
          <MenuOption tint="#DDEFD9" icon={ICON.library} title="Photos and videos" sub="Pick from your library, many at once" onClick={() => libraryRef.current?.click()} />
          <MenuOption tint="#FFE3CF" icon={ICON.camera} title="Take a photo or video" sub="Opens the camera" onClick={() => cameraRef.current?.click()} />
          <MenuOption tint="#FFF0B3" icon={ICON.pen} title="Write a note" sub="A thought, a quote, what happened" onClick={() => setStep("note")} />
        </div>
        <div className="mt-3">
          <FormError error={error} />
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Review and upload" onClose={busy ? () => {} : onClose} wide>
      {inputs}
      <div className="sticky -top-2.5 z-10 -mx-4 mb-3 flex items-center gap-3 bg-card px-4 pb-2 pt-1 sm:-mx-6 sm:px-6">
        <CloseButton onClick={onClose} label="Cancel" className={busy ? "pointer-events-none opacity-40" : ""} />
        <h2 className="flex-1 text-xl font-extrabold">{busy ? `Uploading ${done + 1} of ${total}` : `${total} selected`}</h2>
        <button type="button" className="btn btn-primary" disabled={busy || !total} onClick={upload}>
          {busy ? `${Math.round(overall * 100)}%` : "Upload"}
        </button>
      </div>
      {busy && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuenow={Math.round(overall * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-leaf transition-[width]" style={{ width: `${overall * 100}%` }} />
        </div>
      )}
      <FormError error={error} />
      <div className="mt-2 space-y-3">
        {groups.map((g) => {
          const plan = g.itemId ? plans.find((p) => p.id === g.itemId) : undefined;
          const keys = g.items.map((i) => i.key);
          const times = g.items.map((i) => i.time).filter(Boolean) as string[];
          return (
            <section key={g.key} className="rounded-2xl bg-paper p-3">
              <div className="mb-2 flex items-center gap-2">
                <label className="relative flex min-h-9 flex-1 items-center gap-1.5">
                  <span className="label">{dayLabel(g.day)}</span>
                  <span className="text-xs font-bold text-muted underline decoration-dotted underline-offset-2">Change day</span>
                  {/* The real date input sits invisibly over the label so the whole thing opens the picker. */}
                  <input
                    type="date"
                    aria-label="Day"
                    value={g.day}
                    disabled={busy}
                    onChange={(e) => e.target.value && patch(keys, { day: e.target.value, itemId: null })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
                {times.length > 0 && (
                  <span className="font-mono text-xs font-semibold text-muted">
                    {formatTime(times[0])}
                    {times.length > 1 && times[times.length - 1] !== times[0] ? `–${formatTime(times[times.length - 1])}` : ""}
                  </span>
                )}
              </div>
              <p className="mb-1.5 text-sm font-semibold">{plan ? "Matched to" : g.items[0].time ? "No plan at that time" : "Attach to"}</p>
              <PlanSelect plans={plans} day={g.day} value={g.itemId} onChange={(v) => patch(keys, { itemId: v })} />
              <ul className="mt-2.5 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {g.items.map((p) => (
                  <li key={p.key} className="relative aspect-square overflow-hidden rounded-lg bg-soft">
                    {p.kind === "photo" ? (
                      <img src={p.preview} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <video src={p.preview} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    )}
                    {p.status === "uploading" && (
                      <span className="absolute inset-x-1 bottom-1 h-1 overflow-hidden rounded-full bg-white/60">
                        <span className="block h-full bg-leaf" style={{ width: `${p.progress * 100}%` }} />
                      </span>
                    )}
                    {p.status === "done" && <Badge className="bg-leaf">✓</Badge>}
                    {p.status === "error" && (
                      <Badge className="bg-danger" title={p.error}>
                        !
                      </Badge>
                    )}
                    {!busy && p.status !== "done" && (
                      <button
                        type="button"
                        aria-label="Remove"
                        onClick={() => remove(p.key)}
                        className="absolute right-0 top-0 grid h-9 w-9 place-items-center"
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink/70 text-sm font-bold text-white">×</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {!busy && (
        <button type="button" className="btn mt-3 w-full" onClick={() => libraryRef.current?.click()}>
          Add more
        </button>
      )}
      <p className="mt-3 text-center text-xs text-muted">Videos up to {Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB each. Keep this open until it finishes.</p>
    </Sheet>
  );
}

function Badge({ children, className, title }: { children: string; className: string; title?: string }) {
  return (
    <span title={title} className={`absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-full text-xs font-extrabold text-white ${className}`}>
      {children}
    </span>
  );
}

const ICON = {
  library: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-9 9",
  camera: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  pen: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
};

function MenuOption({ tint, icon, title, sub, onClick }: { tint: string; icon: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 rounded-2xl bg-paper p-3 text-left transition active:scale-[0.99]">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px]" style={{ background: tint }}>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={icon} />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-muted">{sub}</span>
      </span>
    </button>
  );
}

function NoteForm({ trip, plans, day: startDay, itemId: startItem, onClose }: { trip: TripDetail; plans: ItineraryItem[]; day: string; itemId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [day, setDay] = useState(startDay);
  const [itemId, setItemId] = useState<string | null>(startItem);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const now = new Date();
      const time = day === todayIso() ? `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` : null;
      await api.addMemory(trip.id, { kind: "note", day, itemId, text, takenTime: time });
      await qc.invalidateQueries({ queryKey: memoriesKey(trip.id) });
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  return (
    <Sheet title="New note" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-3"
      >
        <div className="flex items-center gap-3">
          <CloseButton onClick={onClose} />
          <h2 className="flex-1 text-xl font-extrabold">New note</h2>
          <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        <label className="block">
          <span className="sr-only">Note</span>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            maxLength={5000}
            placeholder="What happened? A thought, a quote, the best bit of the day…"
            className="w-full resize-none rounded-2xl bg-butter p-4 text-lg leading-relaxed text-[#4A3600] placeholder:text-[#6b4f00]/70 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </label>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
          <label htmlFor="note-day" className="label">Day</label>
          <input id="note-day" type="date" value={day} onChange={(e) => e.target.value && (setDay(e.target.value), setItemId(null))} className="field font-mono" />
          <label htmlFor="note-plan" className="label">Plan</label>
          <PlanSelect id="note-plan" plans={plans} day={day} value={itemId} onChange={setItemId} />
        </div>
        <FormError error={error} />
      </form>
    </Sheet>
  );
}
