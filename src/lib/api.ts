import type { ChargerResult, PlaceResult, PlaceSuggestion, RouteResult, ExpenseInput, Vehicle, VehicleSummary, VehicleUse, PackingItem, PackingList, ItineraryInput, ItineraryItem, Me, Member, Role, TripDetail, TripInput, TripWithRole } from "../../shared/types";
import type { TripPart } from "../../shared/parts";

export type PartInput = Pick<TripPart, "name" | "startDate" | "endDate" | "color">;

/** Costs are sent as decimal amounts; the server stores minor units. */
export type ItemPayload = Partial<ItineraryInput> & { expenses?: ExpenseInput[]; partIds?: string[] };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  return data as T;
}

const body = (v: unknown) => JSON.stringify(v);

export const api = {
  me: () => request<Me>("/me"),
  updateMe: (name: string) => request<Me>("/me", { method: "PATCH", body: body({ name }) }),

  trips: () => request<TripWithRole[]>("/trips"),
  trip: (id: string) => request<TripDetail>(`/trips/${id}`),
  createTrip: (input: Partial<TripInput>) => request<TripWithRole>("/trips", { method: "POST", body: body(input) }),
  updateTrip: (id: string, input: Partial<TripInput>) =>
    request<TripWithRole>(`/trips/${id}`, { method: "PATCH", body: body(input) }),
  archiveTrip: (id: string, archived: boolean) =>
    request(`/trips/${id}/archive`, { method: "POST", body: body({ archived }) }),
  deleteTrip: (id: string) => request(`/trips/${id}`, { method: "DELETE" }),

  addPart: (tripId: string, input: PartInput) => request<TripPart>(`/trips/${tripId}/parts`, { method: "POST", body: body(input) }),
  updatePart: (tripId: string, partId: string, input: Partial<PartInput>) =>
    request<TripPart>(`/trips/${tripId}/parts/${partId}`, { method: "PATCH", body: body(input) }),
  deletePart: (tripId: string, partId: string) => request(`/trips/${tripId}/parts/${partId}`, { method: "DELETE" }),

  members: (tripId: string) => request<Member[]>(`/trips/${tripId}/members`),
  invite: (tripId: string, email: string, role: Role, partIds: string[] = []) =>
    request<Member[]>(`/trips/${tripId}/members`, { method: "POST", body: body({ email, role, partIds }) }),
  updateMember: (tripId: string, email: string, input: { role?: Role; partIds?: string[] }) =>
    request<Member[]>(`/trips/${tripId}/members/${encodeURIComponent(email)}`, { method: "PATCH", body: body(input) }),
  removeMember: (tripId: string, email: string) =>
    request(`/trips/${tripId}/members/${encodeURIComponent(email)}`, { method: "DELETE" }),

  itinerary: (tripId: string) => request<ItineraryItem[]>(`/trips/${tripId}/itinerary`),
  addItem: (tripId: string, input: ItemPayload) =>
    request<ItineraryItem>(`/trips/${tripId}/itinerary`, { method: "POST", body: body(input) }),
  updateItem: (tripId: string, itemId: string, input: ItemPayload) =>
    request<ItineraryItem>(`/trips/${tripId}/itinerary/${itemId}`, { method: "PATCH", body: body(input) }),
  deleteItem: (tripId: string, itemId: string) => request(`/trips/${tripId}/itinerary/${itemId}`, { method: "DELETE" }),

  packing: (tripId: string) => request<PackingList[]>(`/trips/${tripId}/packing`),
  addPackingItem: (tripId: string, listId: string, input: { name: string; category: string; quantity?: number; partIds?: string[] }) =>
    request<PackingItem>(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/items`, { method: "POST", body: body(input) }),
  updatePackingItem: (tripId: string, itemId: string, input: Partial<Pick<PackingItem, "name" | "category" | "quantity" | "packed" | "partIds">>) =>
    request<PackingItem>(`/trips/${tripId}/packing/items/${itemId}`, { method: "PATCH", body: body(input) }),
  deletePackingItem: (tripId: string, itemId: string) => request(`/trips/${tripId}/packing/items/${itemId}`, { method: "DELETE" }),
  unpackAll: (tripId: string, listId: string) =>
    request(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/unpack`, { method: "POST" }),

  vehicles: () => request<Vehicle[]>("/vehicles"),
  vehiclesForTrip: (tripId: string) => request<VehicleSummary[]>(`/vehicles/for-trip/${tripId}`),
  vehicle: (id: string) => request<{ vehicle: Vehicle; uses: VehicleUse[] }>(`/vehicles/${id}`),
  createVehicle: (input: Partial<Vehicle>) => request<Vehicle>("/vehicles", { method: "POST", body: body(input) }),
  updateVehicle: (id: string, input: Partial<Vehicle>) => request<Vehicle>(`/vehicles/${id}`, { method: "PATCH", body: body(input) }),

  mapsStatus: () => request<{ enabled: boolean; chargers?: boolean; tiles?: "google" | "osm" }>("/maps/status"),
  places: (q: string, session: string, near?: { lat: number; lng: number }) =>
    request<PlaceSuggestion[]>(`/maps/places?q=${encodeURIComponent(q)}&session=${session}${near ? `&near=${near.lat},${near.lng}` : ""}`),
  place: (id: string, session: string) => request<PlaceResult>(`/maps/place/${encodeURIComponent(id)}?session=${session}`),
  tilesAttribution: (v: { zoom: number; north: number; south: number; east: number; west: number }) =>
    request<{ copyright: string }>(`/maps/tiles-attribution?${new URLSearchParams(Object.entries(v).map(([k, n]) => [k, n.toFixed(4)]))}`),
  chargers: (polyline: string) => request<ChargerResult[]>("/maps/chargers", { method: "POST", body: JSON.stringify({ polyline }) }),
  route: (p: { fromLat: number; fromLng: number; toLat: number; toLng: number; mode: string; polyline?: 1 }) =>
    request<RouteResult>(`/maps/route?${new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]))}`),
};
