export type Role = "owner" | "participant" | "follower";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  participant: "Participant",
  follower: "Follower",
};

export const ROLE_HINTS: Record<Role, string> = {
  owner: "Full control, including inviting people",
  participant: "Can edit the trip and gets a personal packing list",
  follower: "Can view the trip, but not change it",
};

export interface Me {
  email: string;
  name: string | null;
  canCreateTrips: boolean;
}

export interface Trip {
  id: string;
  name: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  timeZone: string | null;
  color: string;
  notes: string | null;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripWithRole extends Trip {
  role: Role;
}

export interface Member {
  email: string;
  name: string | null;
  role: Role;
  invitedBy: string | null;
  invitedAt: string;
  joinedAt: string | null;
}

export type TripInput = Pick<Trip, "name" | "destination" | "startDate" | "endDate" | "timeZone" | "color" | "notes">;

export const canEdit = (role: Role) => role === "owner" || role === "participant";
export const canManage = (role: Role) => role === "owner";
