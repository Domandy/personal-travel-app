import type { ChargerResult, Cost, PlaceResult, PlaceSuggestion, RouteResult, ExpenseInput, Vehicle, VehicleSummary, VehicleUse, PackingCategory, PackingItem, PackingList, Job, JobInput, ItineraryInput, ItineraryItem, InviteEmailStatus, Me, Member, Role, TripDetail, TripInput, TripWithRole } from "../../shared/types";
import type { TripPart } from "../../shared/parts";
import type { Memory, MemoryKind } from "../../shared/memories";
import type { PlanDocument } from "../../shared/documents";
import type { TripWeather } from "../../shared/weather";

export type PartInput = Pick<TripPart, "name" | "startDate" | "endDate" | "color">;

/** Costs are sent as decimal amounts; the server stores minor units. */
export type ItemPayload = Partial<ItineraryInput> & { expenses?: ExpenseInput[]; partIds?: string[] };

/** An extra cost: no plan, an amount as a decimal. */
export interface CostPayload extends Partial<ExpenseInput> {
  incurredOn?: string | null;
  partIds?: string[];
}

export interface MemoryPayload {
  kind?: MemoryKind;
  day?: string;
  takenTime?: string | null;
  itemId?: string | null;
  text?: string | null;
  contentType?: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  partIds?: string[];
}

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

/** An existing category (null for none) or a new one by name. */
export type PackingCategoryChoice = { categoryId?: string | null; newCategory?: string };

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
  setSharing: (id: string, sharing: { followersSeeMemories: boolean }) =>
    request(`/trips/${id}/sharing`, { method: "PUT", body: body(sharing) }),
  deleteTrip: (id: string) => request(`/trips/${id}`, { method: "DELETE" }),

  addPart: (tripId: string, input: PartInput) => request<TripPart>(`/trips/${tripId}/parts`, { method: "POST", body: body(input) }),
  updatePart: (tripId: string, partId: string, input: Partial<PartInput>) =>
    request<TripPart>(`/trips/${tripId}/parts/${partId}`, { method: "PATCH", body: body(input) }),
  deletePart: (tripId: string, partId: string) => request(`/trips/${tripId}/parts/${partId}`, { method: "DELETE" }),

  members: (tripId: string) => request<Member[]>(`/trips/${tripId}/members`),
  invite: (tripId: string, email: string, role: Role, partIds: string[] = []) =>
    request<{ members: Member[]; email: InviteEmailStatus }>(`/trips/${tripId}/members`, { method: "POST", body: body({ email, role, partIds }) }),
  resendInvite: (tripId: string, email: string) =>
    request<{ email: InviteEmailStatus }>(`/trips/${tripId}/members/${encodeURIComponent(email)}/invite`, { method: "POST" }),
  updateMember: (tripId: string, email: string, input: { role?: Role; partIds?: string[] }) =>
    request<Member[]>(`/trips/${tripId}/members/${encodeURIComponent(email)}`, { method: "PATCH", body: body(input) }),
  removeMember: (tripId: string, email: string) =>
    request(`/trips/${tripId}/members/${encodeURIComponent(email)}`, { method: "DELETE" }),

  itinerary: (tripId: string) => request<ItineraryItem[]>(`/trips/${tripId}/itinerary`),
  weather: (tripId: string) => request<TripWeather>(`/trips/${tripId}/weather`),
  addItem: (tripId: string, input: ItemPayload) =>
    request<ItineraryItem>(`/trips/${tripId}/itinerary`, { method: "POST", body: body(input) }),
  updateItem: (tripId: string, itemId: string, input: ItemPayload) =>
    request<ItineraryItem>(`/trips/${tripId}/itinerary/${itemId}`, { method: "PATCH", body: body(input) }),
  /** `costs`: what happens to the plan's costs. "keep" (default) turns them into extras. */
  deleteItem: (tripId: string, itemId: string, costs: "keep" | "delete" = "keep") =>
    request(`/trips/${tripId}/itinerary/${itemId}?costs=${costs}`, { method: "DELETE" }),
  renameDocument: (d: PlanDocument, name: string) =>
    request<PlanDocument>(`/trips/${d.tripId}/itinerary/${d.itemId}/documents/${d.id}`, { method: "PATCH", body: body({ name }) }),
  deleteDocument: (d: PlanDocument) => request(`/trips/${d.tripId}/itinerary/${d.itemId}/documents/${d.id}`, { method: "DELETE" }),
  costs: (tripId: string) => request<Cost[]>(`/trips/${tripId}/costs`),
  addCost: (tripId: string, input: CostPayload) => request<Cost>(`/trips/${tripId}/costs`, { method: "POST", body: body(input) }),
  updateCost: (tripId: string, costId: string, input: CostPayload) => request<Cost>(`/trips/${tripId}/costs/${costId}`, { method: "PATCH", body: body(input) }),
  deleteCost: (tripId: string, costId: string) => request(`/trips/${tripId}/costs/${costId}`, { method: "DELETE" }),

  jobs: (tripId: string) => request<Job[]>(`/trips/${tripId}/jobs`),
  addJob: (tripId: string, input: Partial<JobInput> & { title: string }) => request<Job>(`/trips/${tripId}/jobs`, { method: "POST", body: body(input) }),
  updateJob: (tripId: string, jobId: string, input: Partial<JobInput>) => request<Job>(`/trips/${tripId}/jobs/${jobId}`, { method: "PATCH", body: body(input) }),
  deleteJob: (tripId: string, jobId: string) => request(`/trips/${tripId}/jobs/${jobId}`, { method: "DELETE" }),
  packing: (tripId: string) => request<PackingList[]>(`/trips/${tripId}/packing`),
  addPackingItem: (tripId: string, listId: string, input: { name: string; quantity?: number; toBuy?: boolean; partIds?: string[] } & PackingCategoryChoice) =>
    request<PackingItem>(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/items`, { method: "POST", body: body(input) }),
  updatePackingItem: (tripId: string, itemId: string, input: Partial<Pick<PackingItem, "name" | "quantity" | "packed" | "toBuy" | "partIds">> & PackingCategoryChoice) =>
    request<PackingItem>(`/trips/${tripId}/packing/items/${itemId}`, { method: "PATCH", body: body(input) }),
  deletePackingItem: (tripId: string, itemId: string) => request(`/trips/${tripId}/packing/items/${itemId}`, { method: "DELETE" }),
  orderPackingItems: (tripId: string, listId: string, categoryId: string | null, ids: string[]) =>
    request(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/items/order`, { method: "PUT", body: body({ categoryId, ids }) }),
  addPackingCategory: (tripId: string, listId: string, name: string) =>
    request<PackingCategory>(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/categories`, { method: "POST", body: body({ name }) }),
  orderPackingCategories: (tripId: string, listId: string, ids: string[]) =>
    request(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/categories/order`, { method: "PUT", body: body({ ids }) }),
  renamePackingCategory: (tripId: string, categoryId: string, name: string) =>
    request<PackingCategory & { mergedFrom?: string }>(`/trips/${tripId}/packing/categories/${categoryId}`, { method: "PATCH", body: body({ name }) }),
  deletePackingCategory: (tripId: string, categoryId: string) => request(`/trips/${tripId}/packing/categories/${categoryId}`, { method: "DELETE" }),
  unpackAll: (tripId: string, listId: string) =>
    request(`/trips/${tripId}/packing/lists/${encodeURIComponent(listId)}/unpack`, { method: "POST" }),

  memories: (tripId: string) => request<Memory[]>(`/trips/${tripId}/memories`),
  addMemory: (tripId: string, input: MemoryPayload) =>
    request<Memory>(`/trips/${tripId}/memories`, { method: "POST", body: body(input) }),
  updateMemory: (tripId: string, id: string, input: MemoryPayload) =>
    request<Memory>(`/trips/${tripId}/memories/${id}`, { method: "PATCH", body: body(input) }),
  deleteMemory: (tripId: string, id: string) => request(`/trips/${tripId}/memories/${id}`, { method: "DELETE" }),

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

/** Where a memory's picture is served from. */
export const memoryUrl = (m: Pick<Memory, "tripId" | "id">, which: "full" | "thumb") => `/api/trips/${m.tripId}/memories/${m.id}/${which}`;

/** Where a plan's document is served from. */
export const documentUrl = (d: Pick<PlanDocument, "tripId" | "itemId" | "id">) => `/api/trips/${d.tripId}/itinerary/${d.itemId}/documents/${d.id}/file`;

/** Adds a document to a plan. */
export const uploadDocument = (tripId: string, itemId: string, name: string, file: File, onProgress?: (fraction: number) => void) =>
  sendFile<PlanDocument>("POST", `/api/trips/${tripId}/itinerary/${itemId}/documents?name=${encodeURIComponent(name)}`, file, onProgress);

/** Sends a memory's file. */
export const uploadMemoryFile = (m: Pick<Memory, "tripId" | "id">, which: "file" | "thumb", blob: Blob, onProgress?: (fraction: number) => void) =>
  sendFile<{ ok: true }>("PUT", `/api/trips/${m.tripId}/memories/${m.id}/${which}`, blob, onProgress);

/** Uses XHR because fetch can't report upload progress. */
function sendFile<T>(method: "POST" | "PUT", url: string, blob: Blob, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.setRequestHeader("content-type", blob.type || "application/octet-stream");
    xhr.withCredentials = true;
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status < 300 && data) return resolve(data as T);
      reject(new ApiError(xhr.status, (data as { error?: string } | null)?.error ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new ApiError(0, "Upload failed. Check your connection and try again."));
    xhr.send(blob);
  });
}
