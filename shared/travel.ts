/**
 * Travel modes and the extra details each one records.
 * The same definitions drive the form, the plan card and server validation.
 */
export type TravelMode = "plane" | "train" | "car" | "bus" | "ferry" | "bike" | "walk" | "other";

export type FieldKind = "text" | "number" | "select" | "toggle" | "vehicle";

export interface DetailField {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** Shown in monospace (codes, numbers). */
  mono?: boolean;
  /** Unit suffix for numbers. */
  unit?: string;
  /** Only show when another field has a given value, e.g. hire company only when hired. */
  showIf?: { key: string; equals: string | boolean };
  /** Half width in the form grid. */
  half?: boolean;
  max?: number;
}

const POWERTRAIN = [
  { value: "ev", label: "Electric" },
  { value: "hybrid", label: "Hybrid" },
  { value: "petrol", label: "Petrol" },
  { value: "diesel", label: "Diesel" },
];

export const POWERTRAIN_LABELS: Record<string, string> = Object.fromEntries(POWERTRAIN.map((p) => [p.value, p.label]));

export const TRAVEL_MODES: Record<
  TravelMode,
  { label: string; fromLabel: string; toLabel: string; fromPlaceholder: string; toPlaceholder: string; fields: DetailField[] }
> = {
  plane: {
    label: "Plane",
    fromLabel: "From airport",
    toLabel: "To airport",
    fromPlaceholder: "SYD",
    toPlaceholder: "FCO",
    fields: [
      { key: "airline", label: "Airline", kind: "text", placeholder: "Qantas", half: true },
      { key: "flightNumber", label: "Flight", kind: "text", placeholder: "QF1", mono: true, half: true },
      { key: "departTerminal", label: "Depart terminal", kind: "text", placeholder: "T1", mono: true, half: true },
      { key: "arriveTerminal", label: "Arrive terminal", kind: "text", placeholder: "T3", mono: true, half: true },
      { key: "gate", label: "Gate", kind: "text", placeholder: "52", mono: true, half: true },
      { key: "seat", label: "Seat", kind: "text", placeholder: "34A", mono: true, half: true },
      {
        key: "cabin",
        label: "Cabin",
        kind: "select",
        half: true,
        options: [
          { value: "economy", label: "Economy" },
          { value: "premium", label: "Premium economy" },
          { value: "business", label: "Business" },
          { value: "first", label: "First" },
        ],
      },
      { key: "baggage", label: "Baggage", kind: "text", placeholder: "2 × 23kg", half: true },
    ],
  },
  train: {
    label: "Train",
    fromLabel: "From station",
    toLabel: "To station",
    fromPlaceholder: "Roma Termini",
    toPlaceholder: "Napoli Centrale",
    fields: [
      { key: "operator", label: "Operator", kind: "text", placeholder: "Trenitalia", half: true },
      { key: "service", label: "Train", kind: "text", placeholder: "FR 9511", mono: true, half: true },
      { key: "platform", label: "Platform", kind: "text", mono: true, half: true },
      { key: "carriage", label: "Carriage", kind: "text", mono: true, half: true },
      { key: "seat", label: "Seat", kind: "text", mono: true, half: true },
      {
        key: "class",
        label: "Class",
        kind: "select",
        half: true,
        options: [
          { value: "standard", label: "Standard" },
          { value: "first", label: "First" },
          { value: "sleeper", label: "Sleeper" },
        ],
      },
    ],
  },
  car: {
    label: "Car",
    fromLabel: "From",
    toLabel: "To",
    fromPlaceholder: "Palermo airport",
    toPlaceholder: "Cefalù",
    fields: [
      {
        key: "source",
        label: "Car",
        kind: "select",
        options: [
          { value: "hire", label: "Hire car" },
          { value: "own", label: "Our vehicle" },
          { value: "other", label: "Taxi / lift / other" },
        ],
      },
      { key: "vehicleId", label: "Vehicle", kind: "vehicle", showIf: { key: "source", equals: "own" } },
      { key: "hireCompany", label: "Hire company", kind: "text", placeholder: "Europcar", half: true, showIf: { key: "source", equals: "hire" } },
      { key: "model", label: "Car / class", kind: "text", placeholder: "Fiat 500 or similar", half: true, showIf: { key: "source", equals: "hire" } },
      { key: "powertrain", label: "Power", kind: "select", half: true, options: POWERTRAIN, showIf: { key: "source", equals: "hire" } },
      { key: "distanceKm", label: "Distance", kind: "number", unit: "km", half: true, max: 20000 },
      { key: "driveTime", label: "Drive time", kind: "text", placeholder: "2h 30m", mono: true, half: true },
      { key: "rego", label: "Rego", kind: "text", mono: true, half: true, showIf: { key: "source", equals: "hire" } },
      { key: "stops", label: "Charging / fuel stops", kind: "text", placeholder: "Supercharger at Enna" },
    ],
  },
  bus: {
    label: "Bus",
    fromLabel: "From stop",
    toLabel: "To stop",
    fromPlaceholder: "Bus station",
    toPlaceholder: "Town centre",
    fields: [
      { key: "operator", label: "Operator", kind: "text", half: true },
      { key: "service", label: "Route / service", kind: "text", mono: true, half: true },
      { key: "seat", label: "Seat", kind: "text", mono: true, half: true },
    ],
  },
  ferry: {
    label: "Ferry / boat",
    fromLabel: "From port",
    toLabel: "To port",
    fromPlaceholder: "Milazzo",
    toPlaceholder: "Lipari",
    fields: [
      { key: "operator", label: "Operator", kind: "text", placeholder: "Liberty Lines", half: true },
      { key: "vessel", label: "Vessel", kind: "text", half: true },
      { key: "cabin", label: "Cabin", kind: "text", placeholder: "4021", mono: true, half: true },
      {
        key: "cabinType",
        label: "Cabin type",
        kind: "select",
        half: true,
        options: [
          { value: "seat", label: "Seat only" },
          { value: "inside", label: "Inside cabin" },
          { value: "outside", label: "Outside / window" },
          { value: "suite", label: "Suite" },
        ],
      },
      { key: "deck", label: "Deck", kind: "text", mono: true, half: true },
      { key: "withVehicle", label: "Taking a vehicle", kind: "toggle", half: true },
    ],
  },
  bike: {
    label: "Bike",
    fromLabel: "Start",
    toLabel: "Finish",
    fromPlaceholder: "Trailhead",
    toPlaceholder: "Village",
    fields: [
      {
        key: "source",
        label: "Bike",
        kind: "select",
        half: true,
        options: [
          { value: "own", label: "Our bike" },
          { value: "hire", label: "Hire" },
        ],
      },
      {
        key: "bikeType",
        label: "Type",
        kind: "select",
        half: true,
        options: [
          { value: "road", label: "Road" },
          { value: "gravel", label: "Gravel" },
          { value: "mtb", label: "Mountain" },
          { value: "ebike", label: "E-bike" },
          { value: "city", label: "City" },
        ],
      },
      { key: "vehicleId", label: "Which bike", kind: "vehicle", showIf: { key: "source", equals: "own" } },
      { key: "distanceKm", label: "Distance", kind: "number", unit: "km", half: true, max: 2000 },
      { key: "elevationM", label: "Climbing", kind: "number", unit: "m", half: true, max: 20000 },
    ],
  },
  walk: {
    label: "Walk / hike",
    fromLabel: "Start",
    toLabel: "Finish",
    fromPlaceholder: "Trailhead",
    toPlaceholder: "Summit",
    fields: [
      { key: "trail", label: "Trail", kind: "text" },
      { key: "distanceKm", label: "Distance", kind: "number", unit: "km", half: true, max: 500 },
      { key: "elevationM", label: "Climbing", kind: "number", unit: "m", half: true, max: 10000 },
      {
        key: "difficulty",
        label: "Difficulty",
        kind: "select",
        half: true,
        options: [
          { value: "easy", label: "Easy" },
          { value: "moderate", label: "Moderate" },
          { value: "hard", label: "Hard" },
        ],
      },
    ],
  },
  other: {
    label: "Other",
    fromLabel: "From",
    toLabel: "To",
    fromPlaceholder: "",
    toPlaceholder: "",
    fields: [{ key: "operator", label: "Operator", kind: "text" }],
  },
};

export const TRAVEL_MODE_KEYS = Object.keys(TRAVEL_MODES) as TravelMode[];
export const isTravelMode = (v: unknown): v is TravelMode => typeof v === "string" && v in TRAVEL_MODES;

export type TravelDetails = Record<string, string | number | boolean>;

/** Fields that apply given the current values (respects showIf). */
export function activeFields(mode: TravelMode, details: TravelDetails): DetailField[] {
  return TRAVEL_MODES[mode].fields.filter((f) => !f.showIf || details[f.showIf.key] === f.showIf.equals);
}

/** Accommodation details for "stay" plans. */
export const STAY_FIELDS: DetailField[] = [
  {
    key: "kind",
    label: "Type",
    kind: "select",
    half: true,
    options: [
      { value: "hotel", label: "Hotel" },
      { value: "motel", label: "Motel" },
      { value: "holiday_park", label: "Holiday park" },
      { value: "campsite", label: "Campsite" },
      { value: "rental", label: "Rental / Airbnb" },
      { value: "hostel", label: "Hostel" },
      { value: "friends", label: "Friends & family" },
      { value: "other", label: "Other" },
    ],
  },
  { key: "room", label: "Room / site", kind: "text", half: true, placeholder: "Cabin 4, powered site…" },
  { key: "guests", label: "Guests", kind: "number", half: true, max: 50 },
  { key: "phone", label: "Phone", kind: "text", half: true, placeholder: "03 5756 2000", mono: true },
];

export const cleanStayDetails = (raw: unknown) => cleanFields(STAY_FIELDS, raw);

/** Drops unknown keys, coerces types and enforces limits. Throws Error with a readable message. */
export function cleanDetails(mode: TravelMode, raw: unknown): TravelDetails {
  return cleanFields(TRAVEL_MODES[mode].fields, raw);
}

function cleanFields(fields: DetailField[], raw: unknown): TravelDetails {
  if (raw == null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Details must be an object");
  const input = raw as Record<string, unknown>;
  const out: TravelDetails = {};
  for (const f of fields) {
    const v = input[f.key];
    if (v === undefined || v === null || v === "") continue;
    switch (f.kind) {
      case "toggle":
        if (v) out[f.key] = true;
        break;
      case "number": {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > (f.max ?? 1e6)) throw new Error(`${f.label} must be a number between 0 and ${f.max}`);
        out[f.key] = Math.round(n * 10) / 10;
        break;
      }
      case "select":
        if (!f.options!.some((o) => o.value === v)) throw new Error(`Unknown ${f.label.toLowerCase()}`);
        out[f.key] = v as string;
        break;
      default: {
        if (typeof v !== "string") throw new Error(`${f.label} must be text`);
        const s = v.trim().slice(0, 200);
        if (s) out[f.key] = s;
      }
    }
  }
  // Drop fields hidden by showIf so stale values don't linger.
  for (const f of fields) {
    if (f.showIf && out[f.showIf.key] !== f.showIf.equals) delete out[f.key];
  }
  return out;
}

/** A Google Maps directions link between two places. */
export function routeUrl(from: string, to: string, mode: TravelMode, coords?: { fromLat: number | null; fromLng: number | null; toLat: number | null; toLng: number | null }): string {
  if (coords?.fromLat != null && coords.toLat != null) {
    from = `${coords.fromLat},${coords.fromLng}`;
    to = `${coords.toLat},${coords.toLng}`;
  }
  const travelmode = mode === "bike" ? "bicycling" : mode === "walk" ? "walking" : mode === "train" || mode === "bus" ? "transit" : "driving";
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=${travelmode}`;
}
