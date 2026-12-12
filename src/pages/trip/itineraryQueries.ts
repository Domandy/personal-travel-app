import { useQuery } from "@tanstack/react-query";
import { compareItems } from "../../../shared/types";
import { api } from "../../lib/api";

export function useItinerary(tripId: string) {
  return useQuery({
    queryKey: ["itinerary", tripId],
    queryFn: async () => (await api.itinerary(tripId)).sort(compareItems),
  });
}
