import { useQuery } from "@tanstack/react-query";
import { memoryInParts, type Memory } from "../../../shared/memories";
import type { ItineraryItem } from "../../../shared/types";
import { api } from "../../lib/api";
import { can } from "../../../shared/permissions";
import { useItinerary } from "./itineraryQueries";
import { usePartView } from "./parts";

export const memoriesKey = (tripId: string) => ["memories", tripId] as const;

export function useMemories(tripId: string, enabled = true) {
  return useQuery({ queryKey: memoriesKey(tripId), queryFn: () => api.memories(tripId), enabled });
}

/** Memories and plans for the part in focus, with a lookup from plan id to plan. */
export function useMemoriesInView() {
  const { trip, part, plansInView } = usePartView();
  const allowed = can(trip, "memories:view");
  const memories = useMemories(trip.id, allowed);
  const items = useItinerary(trip.id);
  const allPlans = items.data ?? [];
  const planById = new Map<string, ItineraryItem>(allPlans.map((p) => [p.id, p]));
  const list: Memory[] = (memories.data ?? []).filter((m) => !part || memoryInParts(m, m.itemId ? planById.get(m.itemId) : null, [part]));
  return {
    isPending: (allowed && memories.isPending) || items.isPending,
    error: memories.error ?? items.error,
    memories: list,
    plans: plansInView(allPlans),
    planById,
  };
}
