import type { Load, SavedSearch } from "@db/schema";

function normalize(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase().replace(/\s+/g, " ") ?? "";
}

function routeMatches(search: string | null, city: string, region: string, country: string) {
  const expected = normalize(search);
  if (!expected) return true;
  if (expected.length <= 2) {
    return [city, region, country].some((part) => normalize(part) === expected);
  }
  return [city, region, country].some((part) => normalize(part).includes(expected));
}

export function loadMatchesSavedSearch(search: SavedSearch, load: Load) {
  if (load.isSample || load.status !== "open" || !search.alertsEnabled) return false;
  if (load.postedByUserId !== null && load.postedByUserId === search.userId) return false;
  if (!routeMatches(search.origin, load.originCity, load.originRegion, load.originCountry)) return false;
  if (!routeMatches(search.destination, load.destinationCity, load.destinationRegion, load.destinationCountry)) return false;
  if (search.equipment && normalize(search.equipment) !== normalize(load.equipment)) return false;
  if (search.quickPayOnly && !load.quickPay) return false;
  if (load.deadheadMiles > search.maxDeadhead) return false;

  if (search.market === "us") {
    return load.originCountry === "US" && load.destinationCountry === "US";
  }
  if (search.market === "ca") {
    return load.originCountry === "CA" && load.destinationCountry === "CA";
  }
  if (search.market === "cross-border") {
    return load.originCountry !== load.destinationCountry;
  }
  return true;
}
