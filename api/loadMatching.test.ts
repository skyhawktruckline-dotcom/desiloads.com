import { describe, expect, it } from "vitest";
import type { Load, SavedSearch } from "@db/schema";
import { loadMatchesSavedSearch } from "./loadMatching";

const createdAt = new Date("2026-12-06T12:00:00.000Z");
const baseLoad: Load = {
  id: 1,
  reference: "DL-100001",
  postedByUserId: 20,
  originCity: "Chicago",
  originRegion: "IL",
  originCountry: "US",
  destinationCity: "Toronto",
  destinationRegion: "ON",
  destinationCountry: "CA",
  equipment: "Dry Van",
  loadType: "Full",
  weightLbs: 28000,
  rateCents: 220000,
  currency: "USD",
  distanceMiles: 520,
  deadheadMiles: 45,
  pickupAt: createdAt,
  deliveryAt: new Date("2026-12-07T12:00:00.000Z"),
  commodity: "Packaged food",
  brokerCompany: "Test Broker",
  brokerVerified: false,
  brokerCreditScore: null,
  brokerDaysToPay: null,
  quickPay: true,
  borderRequirement: "ACE / ACI",
  requirements: null,
  status: "open",
  isSample: false,
  createdAt,
};
const baseSearch: SavedSearch = {
  id: 10,
  userId: 30,
  name: "Chicago to Toronto",
  origin: "chicago",
  destination: "ON",
  equipment: "Dry Van",
  market: "cross-border",
  quickPayOnly: true,
  maxDeadhead: 50,
  sort: "newest",
  alertsEnabled: true,
  createdAt,
};

function match(load: Partial<Load> = {}, search: Partial<SavedSearch> = {}) {
  return loadMatchesSavedSearch({ ...baseSearch, ...search }, { ...baseLoad, ...load });
}

describe("saved-search load matching", () => {
  it("matches route text without case sensitivity", () => expect(match()).toBe(true));
  it("rejects a different origin", () => expect(match({ originCity: "Detroit" })).toBe(false));
  it("rejects a different destination", () => expect(match({ destinationCity: "Montreal", destinationRegion: "QC", destinationCountry: "CA" })).toBe(false));
  it("treats two-letter regions as codes, not city substrings", () => expect(match({ destinationCity: "Toronto", destinationRegion: "QC" })).toBe(false));
  it("requires the selected equipment", () => expect(match({ equipment: "Reefer" })).toBe(false));
  it("applies Quick Pay and maximum deadhead", () => {
    expect(match({ quickPay: false })).toBe(false);
    expect(match({ deadheadMiles: 51 })).toBe(false);
  });
  it("distinguishes domestic and cross-border markets", () => {
    expect(match({}, { market: "us" })).toBe(false);
    expect(match({}, { market: "ca" })).toBe(false);
    expect(match({ destinationCountry: "US", destinationRegion: "MI", destinationCity: "Detroit" }, { destination: "Detroit", market: "us" })).toBe(true);
  });
  it.each(["booked", "closed"] as const)("does not alert for %s loads", (status) => expect(match({ status })).toBe(false));
  it("never alerts for sample freight", () => expect(match({ isSample: true })).toBe(false));
  it("respects per-lane alert switches", () => expect(match({}, { alertsEnabled: false })).toBe(false));
  it("does not alert the poster about their own load", () => expect(match({}, { userId: 20 })).toBe(false));
  it("allows broad saved lanes", () => expect(match({}, { origin: null, destination: null, equipment: null, market: "all", quickPayOnly: false, maxDeadhead: 250 })).toBe(true));
});
