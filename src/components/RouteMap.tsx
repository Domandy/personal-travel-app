import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { decodePolyline } from "../../shared/polyline";
import type { ChargerResult } from "../../shared/types";
import { api } from "../lib/api";
import { useMapsStatus } from "./PlaceInput";

export interface RouteMapProps {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  mode: string;
  /** Offer the charger search (electric vehicle and a Google key). */
  ev?: boolean;
}

const GOOGLE_TILES = "/api/maps/tiles/{z}/{x}/{y}";
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const ROUTE = "#2F6F8F";

const gmaps = (c: ChargerResult) =>
  `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}&query_place_id=${encodeURIComponent(c.id)}`;

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Route line on a map, with optional EV chargers along it. Loaded lazily (Leaflet is ~40 KB). */
export default function RouteMap({ from, to, mode, ev }: RouteMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const chargerLayer = useRef<L.LayerGroup | null>(null);
  const [showChargers, setShowChargers] = useState(false);
  const google = useMapsStatus()?.tiles === "google";

  const route = useQuery({
    queryKey: ["route-line", from.lat, from.lng, to.lat, to.lng, mode],
    queryFn: () => api.route({ fromLat: from.lat, fromLng: from.lng, toLat: to.lat, toLng: to.lng, mode, polyline: 1 }),
    staleTime: Infinity,
    retry: false,
  });
  const line = useMemo(() => (route.data?.polyline ? decodePolyline(route.data.polyline) : null), [route.data?.polyline]);

  const chargers = useQuery({
    queryKey: ["chargers", route.data?.polyline],
    queryFn: () => api.chargers(route.data!.polyline!),
    enabled: showChargers && !!route.data?.polyline,
    staleTime: Infinity,
    retry: false,
  });

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
    m.attributionControl.setPrefix(false);
    m.fitBounds(L.latLngBounds([from.lat, from.lng], [to.lat, to.lng]), { padding: [24, 24] });
    map.current = m;
    chargerLayer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Base map: Google tiles through our Worker when the key is set, else OpenStreetMap.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const layer = google
      ? L.tileLayer(GOOGLE_TILES, { maxZoom: 20 })
      : L.tileLayer(OSM_TILES, { maxZoom: 19, attribution: OSM_ATTRIBUTION });
    layer.addTo(m);
    if (!google) return () => void layer.remove();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const b = m.getBounds();
        const { copyright } = await api
          .tilesAttribution({ zoom: m.getZoom(), north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() })
          .catch(() => ({ copyright: "" }));
        m.attributionControl.removeAttribution(current);
        current = `Google${copyright ? ` · ${esc(copyright)}` : ""}`;
        m.attributionControl.addAttribution(current);
      }, 400);
    };
    let current = "Google";
    m.on("moveend", refresh);
    refresh();
    return () => {
      clearTimeout(timer);
      m.off("moveend", refresh);
      m.attributionControl.removeAttribution(current);
      layer.remove();
    };
  }, [google]);

  // Route line and end points.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const group = L.layerGroup().addTo(m);
    const dot = (lat: number, lng: number, fill: string, title: string) =>
      L.circleMarker([lat, lng], { radius: 7, color: "#fbf7ee", weight: 2, fillColor: fill, fillOpacity: 1 }).bindTooltip(title).addTo(group);
    if (line && line.length > 1) {
      const pl = L.polyline(line, { color: ROUTE, weight: 4, opacity: 0.85 }).addTo(group);
      m.fitBounds(pl.getBounds(), { padding: [24, 24] });
    }
    dot(from.lat, from.lng, "#1f1b16", "Start");
    dot(to.lat, to.lng, "#e0623a", "Finish");
    return () => void group.remove();
  }, [line, from.lat, from.lng, to.lat, to.lng]);

  // Chargers.
  useEffect(() => {
    const layer = chargerLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showChargers) return;
    for (const c of chargers.data ?? []) {
      const kw = c.maxKw ? `${Math.round(c.maxKw)} kW` : "";
      const plugs = c.connectors.map((x) => `${x.count}× ${x.type}${x.maxKw ? ` ${Math.round(x.maxKw)} kW` : ""}`).join("<br>");
      L.circleMarker([c.lat, c.lng], { radius: 6, color: "#fbf7ee", weight: 2, fillColor: "#4f7a3a", fillOpacity: 1 })
        .bindPopup(
          `<strong>${esc(c.name)}</strong>${kw ? ` · ${kw}` : ""}<br><span style="color:#6b6356">${esc(c.address)}</span>` +
            (plugs ? `<br>${plugs}` : "") +
            `<br><a href="${gmaps(c)}" target="_blank" rel="noreferrer">Open in Google Maps ↗</a>`,
        )
        .addTo(layer);
    }
  }, [chargers.data, showChargers]);

  const sorted = [...(chargers.data ?? [])].sort((a, b) => (b.maxKw ?? 0) - (a.maxKw ?? 0));

  return (
    <div className="mt-3">
      <div ref={el} className="h-56 w-full overflow-hidden rounded-lg border border-line bg-paper sm:h-72" aria-label="Route map" />
      {route.isError && <p className="mt-2 text-sm text-muted">Couldn't draw the route.</p>}
      {ev && route.data?.polyline && (
        <div className="mt-2">
          <button type="button" className="btn min-h-11 text-sm" aria-pressed={showChargers} onClick={() => setShowChargers((v) => !v)}>
            {showChargers ? "Hide chargers" : "Show chargers on route"}
          </button>
          {showChargers && chargers.isLoading && <p className="mt-2 font-mono text-xs text-muted">Finding chargers…</p>}
          {showChargers && chargers.isError && <p className="mt-2 text-sm text-danger">{(chargers.error as Error).message}</p>}
          {showChargers && chargers.data && (
            <>
              <p className="label mt-3">
                {chargers.data.length ? `${chargers.data.length} chargers along the way` : "No chargers found along this route"}
              </p>
              {sorted.length > 0 && (
                <ul className="mt-1 divide-y divide-line">
                  {sorted.map((c) => (
                    <li key={c.id}>
                      <a href={gmaps(c)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{c.name}</span>
                          <span className="block truncate text-xs text-muted">{c.connectors.map((x) => x.type).join(" · ") || c.address}</span>
                        </span>
                        {c.maxKw != null && <span className="shrink-0 font-mono text-xs">{Math.round(c.maxKw)} kW</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
