import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { api } from "../../lib/api";

export function useTripId() {
  return useParams().tripId!;
}

export function useTrip() {
  const id = useTripId();
  return useQuery({ queryKey: ["trip", id], queryFn: () => api.trip(id) });
}
