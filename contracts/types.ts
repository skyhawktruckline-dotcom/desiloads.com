export * from "./errors";
import type { Booking, Load, SavedSearch, Subscription, User } from "@db/schema";

export type { Booking, Load, SavedSearch, Subscription };
export type SafeUser = Omit<User, "passwordHash">;
export type Activity = {
  posted: Load[];
  booked: { booking: Booking; load: Load }[];
  saved: SavedSearch[];
};
export type LoadFilters = {
  origin?: string;
  destination?: string;
  equipment?: string;
  market: "all" | "us" | "ca" | "cross-border";
  quickPayOnly: boolean;
  maxDeadhead: number;
  sort: "newest" | "rate" | "rpm" | "deadhead";
};
