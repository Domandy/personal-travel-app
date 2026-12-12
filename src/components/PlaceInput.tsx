import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PlaceResult } from "../../shared/types";
import { api } from "../lib/api";

export interface PlaceValue {
  text: string;
  lat: number | null;
  lng: number | null;
}

export const useMapsEnabled = () =>
  useQuery({ queryKey: ["maps-status"], queryFn: api.mapsStatus, staleTime: 10 * 60_000 }).data?.enabled ?? false;

/**
 * Text input with place search. Picking a suggestion stores its coordinates;
 * typing freely clears them (the text still saves).
 */
export function PlaceInput({ value, onChange, placeholder, near }: { value: PlaceValue; onChange: (v: PlaceValue) => void; placeholder?: string; near?: { lat: number; lng: number } | null }) {
  const enabled = useMapsEnabled();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const results = useQuery({
    queryKey: ["places", query, near?.lat, near?.lng],
    queryFn: () => api.places(query, near ?? undefined),
    enabled: enabled && query.length >= 3,
    staleTime: 5 * 60_000,
  });

  const type = (text: string) => {
    onChange({ text, lat: null, lng: null });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuery(text.trim()), 300);
    setOpen(true);
    setActive(0);
  };
  const pick = (p: PlaceResult) => {
    onChange({ text: p.name.length > 2 ? p.label : p.label, lat: p.lat, lng: p.lng });
    setOpen(false);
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
          if (e.key === "Enter") (e.preventDefault(), pick(list[active]));
          if (e.key === "Escape") setOpen(false);
        }}
        role="combobox"
        aria-expanded={list.length > 0}
        aria-autocomplete="list"
      />
      {value.lat != null && <span className="absolute right-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-ok" title="Location found on the map" />}
      {list.length > 0 && (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-line bg-card py-1 shadow-[0_8px_24px_rgb(92_74_46/0.15)]">
          {list.map((p, i) => (
            <li key={`${p.lat},${p.lng},${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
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
