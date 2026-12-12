import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PlaceSuggestion } from "../../shared/types";
import { api } from "../lib/api";

export interface PlaceValue {
  text: string;
  lat: number | null;
  lng: number | null;
  /** Town from the maps provider, for auto titles. */
  town?: string | null;
  /** Short name of the picked place, e.g. a business name. */
  name?: string;
}

export const useMapsStatus = () => useQuery({ queryKey: ["maps-status"], queryFn: api.mapsStatus, staleTime: 10 * 60_000 }).data;
export const useMapsEnabled = () => useMapsStatus()?.enabled ?? false;

/**
 * Text input with place search. Picking a suggestion stores its coordinates;
 * typing freely clears them (the text still saves).
 */
export function PlaceInput({ value, onChange, placeholder, near }: { value: PlaceValue; onChange: (v: PlaceValue) => void; placeholder?: string; near?: { lat: number; lng: number } | null }) {
  const enabled = useMapsEnabled();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [picking, setPicking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Groups one round of typing + picking into a single billing session with Google.
  const session = useRef(crypto.randomUUID());

  useEffect(() => () => clearTimeout(timer.current), []);

  const results = useQuery({
    queryKey: ["places", query, near?.lat, near?.lng],
    queryFn: () => api.places(query, session.current, near ?? undefined),
    enabled: enabled && query.length >= 3,
    staleTime: 5 * 60_000,
  });

  const type = (text: string) => {
    onChange({ text, lat: null, lng: null });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuery(text.trim()), 250);
    setOpen(true);
    setActive(0);
  };
  const pick = async (p: PlaceSuggestion) => {
    setOpen(false);
    if (p.lat != null && p.lng != null) return onChange({ text: p.label, lat: p.lat, lng: p.lng, town: p.town, name: p.name });
    if (!p.id) return onChange({ text: p.label, lat: null, lng: null });
    onChange({ text: p.label, lat: null, lng: null });
    setPicking(true);
    try {
      const place = await api.place(p.id, session.current);
      onChange({ text: p.label, lat: place.lat, lng: place.lng, town: place.town, name: p.name });
    } catch {
      // Keep the text; the place just won't have coordinates.
    } finally {
      setPicking(false);
      session.current = crypto.randomUUID();
    }
  };
  const list = open && enabled && query.length >= 3 ? (results.data ?? []) : [];

  return (
    <div className="relative">
      <input
        className="field pr-7"
        value={value.text}
        placeholder={placeholder}
        maxLength={200}
        autoComplete="off"
        onChange={(e) => type(e.target.value)}
        onFocus={() => value.text.length >= 3 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!list.length) return;
          if (e.key === "ArrowDown") (e.preventDefault(), setActive((a) => Math.min(a + 1, list.length - 1)));
          if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)));
          if (e.key === "Enter") (e.preventDefault(), void pick(list[active]));
          if (e.key === "Escape") setOpen(false);
        }}
        role="combobox"
        aria-expanded={list.length > 0}
        aria-autocomplete="list"
      />
      {picking && <span className="absolute right-2.5 top-1/2 h-2 w-2 -translate-y-1/2 animate-pulse rounded-full bg-muted" title="Finding on the map" />}
      {!picking && value.lat != null && <span className="absolute right-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-ok" title="Location found on the map" />}
      {list.length > 0 && (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-line bg-card py-1 shadow-[0_8px_24px_rgb(92_74_46/0.15)]">
          {list.map((p, i) => (
            <li key={p.id ?? `${p.lat},${p.lng},${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void pick(p)}
                className={`block w-full px-3 py-2 text-left text-sm ${i === active ? "bg-paper" : ""}`}
              >
                <span className="block font-medium">{p.name}</span>
                {p.label !== p.name && <span className="block truncate text-xs text-muted">{p.label}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
