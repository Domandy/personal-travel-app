import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./styles.css";
import { ApiError } from "./lib/api";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { NewTrip } from "./pages/NewTrip";
import { Profile } from "./pages/Profile";
import { Vehicles, VehicleDetail } from "./pages/Vehicles";
import { TripLayout } from "./pages/trip/TripLayout";
import { RequirePermission } from "./pages/trip/RequirePermission";
import { Packing } from "./pages/trip/Packing";
import { Costs } from "./pages/trip/Costs";
import { Jobs } from "./pages/trip/Jobs";
import { Itinerary } from "./pages/trip/Itinerary";
import { Day } from "./pages/trip/Day";
import { ItemEditor } from "./pages/trip/ItemEditor";
import { People } from "./pages/trip/People";
import { Settings } from "./pages/trip/Settings";
import { Memories } from "./pages/trip/Memories";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      staleTime: 30_000,
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: "trips/new", element: <NewTrip /> },
      { path: "profile", element: <Profile /> },
      { path: "vehicles", element: <Vehicles /> },
      { path: "vehicles/:vehicleId", element: <VehicleDetail /> },
      {
        path: "trips/:tripId",
        element: <TripLayout />,
        children: [
          { index: true, element: <Itinerary /> },
          { path: "day/:date", element: <Day /> },
          { path: "itinerary/new", element: <RequirePermission need="itinerary:edit"><ItemEditor /></RequirePermission> },
          { path: "itinerary/:itemId", element: <RequirePermission need="itinerary:edit"><ItemEditor /></RequirePermission> },
          { path: "jobs", element: <RequirePermission need="jobs:view"><Jobs /></RequirePermission> },
          { path: "costs", element: <RequirePermission need="costs:view"><Costs /></RequirePermission> },
          { path: "packing", element: <RequirePermission need="packing:view"><Packing /></RequirePermission> },
          { path: "memories", element: <RequirePermission need="memories:view"><Memories /></RequirePermission> },
          { path: "people", element: <RequirePermission need="people:view"><People /></RequirePermission> },
          { path: "settings", element: <RequirePermission need="trip:manage"><Settings /></RequirePermission> },
        ],
      },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
