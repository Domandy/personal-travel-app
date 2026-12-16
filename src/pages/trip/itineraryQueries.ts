import { useQuery } from "@tanstack/react-query";
import { compareItems } from "../../../shared/types";
import { api } from "../../lib/api";

export function useItinerary(tripId: string) {
  return useQuery({
    queryKey: ["itinerary", tripId],
    queryFn: async () => (await api.itinerary(tripId)).sort(compareItems),
  });
}

/**
 * Weather for each day. Keyed under the itinerary so changing plans (a new stay
 * somewhere else) refreshes it. Weather is extra: failures stay quiet.
 */
export function useWeather(tripId: string) {
  return useQuery({
    queryKey: ["itinerary", tripId, "weather"],
    queryFn: () => api.weather(tripId),
    staleTime: 15 * 60_000,
    retry: 1,
  });
}
