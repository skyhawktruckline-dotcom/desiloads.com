/**
 * FMCSA lookup against public, keyless sources.
 *
 * Primary: the SAFER Company Snapshot (safer.fmcsa.dot.gov), a public HTML page
 * that needs no account or key. Fallback: the data.transportation.gov "Company
 * Census" Socrata dataset (az4n-8mr2), also keyless. FMCSA's QCMobile API needs
 * a webKey tied to an account, so it is intentionally not used here.
 */

export type FmcsaSnapshot = {
  source: "safer" | "census";
  usdot: string | null;
  mcNumbers: string[];
  legalName: string | null;
  dbaName: string | null;
  entityType: string | null;
  usdotStatus: string | null;
  authorityStatus: string | null;
  outOfServiceDate: string | null;
  safetyRating: string | null;
  powerUnits: number | null;
  drivers: number | null;
  phone: string | null;
  address: string | null;
};

const SAFER_URL = "https://safer.fmcsa.dot.gov/query.asp";
const CENSUS_URL = "https://data.transportation.gov/resource/az4n-8mr2.json";

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

/** Flatten SAFER HTML into "|"-separated cells so labels and values are easy to pair. */
export function flattenSafer(html: string) {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  return decodeEntities(withoutScripts.replace(/<[^>]+>/g, "|"))
    .replace(/\s+/g, " ")
    .replace(/(\| ?)+/g, "|");
}

function cell(flat: string, label: string, { last = false } = {}) {
  const pattern = new RegExp(`${label.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}:\\s?\\|([^|]*)`, "g");
  const matches = [...flat.matchAll(pattern)].map((m) => m[1].trim()).filter((v) => v.length > 0);
  if (!matches.length) return null;
  const value = last ? matches[matches.length - 1] : matches[0];
  return value || null;
}

function toInt(value: string | null) {
  if (!value) return null;
  const n = Number.parseInt(value.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

export function parseSaferSnapshot(html: string): FmcsaSnapshot | null {
  const flat = flattenSafer(html);
  if (/Record Not Found|No records matching/i.test(flat)) return null;
  const legalName = cell(flat, "Legal Name");
  const usdot = cell(flat, "USDOT Number");
  if (!legalName && !usdot) return null;
  const mcRaw = cell(flat, "MC/MX/FF Number(s)");
  const mcNumbers = mcRaw ? [...mcRaw.matchAll(/(MC|MX|FF)-?\s?(\d+)/g)].map((m) => `${m[1]}-${m[2]}`) : [];
  // The address spans two cells (street, then city/state/zip).
  const addressMatch = flat.match(/Physical Address:\s?\|([^|]*)\|([^|]*)\|/);
  const address = addressMatch ? `${addressMatch[1].trim()}, ${addressMatch[2].trim()}` : null;
  // "Rating:" appears first as a heading ("The rating below is current as of"), then as the value.
  const ratingCells = [...flat.matchAll(/\|Rating:\s?\|([^|]*)/g)].map((m) => m[1].trim())
    .filter((v) => v && !/rating below is current/i.test(v));
  const rating = ratingCells.length ? ratingCells[ratingCells.length - 1] : null;
  const dba = cell(flat, "DBA Name");
  // Authority spans cells: "AUTHORIZED FOR:" | "Motor Carrier of Property ..." | "For Licensing..." or "NOT AUTHORIZED" | "*Please Note:".
  const authorityMatch = flat.match(/Operating Authority Status:\s?\|([^|]*)\|([^|]*)\|/);
  let authorityStatus = authorityMatch ? authorityMatch[1].trim() : null;
  if (authorityMatch && /AUTHORIZED FOR:?$/i.test(authorityStatus ?? "") && !/^(For Licensing|\*Please Note)/i.test(authorityMatch[2].trim())) {
    authorityStatus = `${authorityStatus!.replace(/:$/, "")} ${authorityMatch[2].trim()}`;
  }
  return {
    source: "safer",
    usdot: usdot ? usdot.replace(/[^0-9]/g, "") || null : null,
    mcNumbers,
    legalName,
    dbaName: dba && !/^Physical Address:?$/i.test(dba) && !/:$/.test(dba) ? dba : null,
    entityType: cell(flat, "Entity Type"),
    usdotStatus: cell(flat, "USDOT Status"),
    authorityStatus,
    outOfServiceDate: cell(flat, "Out of Service Date"),
    safetyRating: rating && rating !== "None" ? rating : "Not rated",
    powerUnits: toInt(cell(flat, "Power Units")),
    drivers: toInt(cell(flat, "Drivers")),
    phone: cell(flat, "Phone"),
    address,
  };
}

async function fetchWithTimeout(url: string, ms = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DesiLoadsVerification/1.0)", Accept: "text/html,application/json" },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function lookupSafer(by: "USDOT" | "MC_MX", value: string) {
  const params = new URLSearchParams({
    searchtype: "ANY",
    query_type: "queryCarrierSnapshot",
    query_param: by,
    query_string: value,
  });
  const response = await fetchWithTimeout(`${SAFER_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`SAFER responded ${response.status}`);
  const html = await response.text();
  return parseSaferSnapshot(html);
}

async function lookupCensus(dot: string): Promise<FmcsaSnapshot | null> {
  const response = await fetchWithTimeout(`${CENSUS_URL}?dot_number=${encodeURIComponent(dot)}`);
  if (!response.ok) throw new Error(`Census dataset responded ${response.status}`);
  const rows = await response.json() as Record<string, string>[];
  const row = rows[0];
  if (!row) return null;
  return {
    source: "census",
    usdot: row.dot_number ?? dot,
    mcNumbers: [],
    legalName: row.legal_name ?? null,
    dbaName: row.dba_name ?? null,
    entityType: row.carrier_operation ?? null,
    usdotStatus: row.status_code ?? null,
    authorityStatus: null,
    outOfServiceDate: null,
    safetyRating: row.safety_rating ?? null,
    powerUnits: toInt(row.nbr_power_unit ?? row.power_units ?? null),
    drivers: toInt(row.driver_total ?? row.total_drivers ?? null),
    phone: row.telephone ?? row.phone ?? null,
    address: [row.phy_street, row.phy_city, row.phy_state, row.phy_zip].filter(Boolean).join(", ") || null,
  };
}

export function normalizeDot(value: string | null | undefined) {
  const digits = (value ?? "").replace(/[^0-9]/g, "");
  return digits.length >= 1 && digits.length <= 8 ? digits : null;
}

export function normalizeMc(value: string | null | undefined) {
  const digits = (value ?? "").replace(/^\s*(MC|MX|FF)[-\s]*/i, "").replace(/[^0-9]/g, "");
  return digits.length >= 1 && digits.length <= 8 ? digits : null;
}

export async function lookupFmcsa(input: { dot?: string | null; mc?: string | null }) {
  const dot = normalizeDot(input.dot);
  const mc = normalizeMc(input.mc);
  if (!dot && !mc) throw new Error("Enter a USDOT or MC number.");
  let saferError: unknown = null;
  try {
    const result = dot ? await lookupSafer("USDOT", dot) : await lookupSafer("MC_MX", mc!);
    if (result) return result;
    if (!dot) return null;
  } catch (error) {
    saferError = error;
  }
  if (dot) {
    try {
      return await lookupCensus(dot);
    } catch (error) {
      throw new Error(`FMCSA lookup is unavailable right now (${saferError instanceof Error ? saferError.message : "SAFER"}; ${error instanceof Error ? error.message : "census"}).`);
    }
  }
  throw new Error(`FMCSA lookup is unavailable right now (${saferError instanceof Error ? saferError.message : "SAFER"}).`);
}

/** Simple, explainable checks shown to the user and the reviewer. */
export function fmcsaFlags(snapshot: FmcsaSnapshot, claimed: { legalName?: string | null; partyType: "carrier" | "broker"; mc?: string | null }) {
  const flags: string[] = [];
  const usdot = (snapshot.usdotStatus ?? "").toUpperCase();
  const authority = (snapshot.authorityStatus ?? "").toUpperCase();
  if (usdot && !usdot.startsWith("ACTIVE")) flags.push(`USDOT status is ${snapshot.usdotStatus}.`);
  if (authority.includes("NOT AUTHORIZED")) flags.push("Operating authority shows NOT AUTHORIZED for interstate for-hire work.");
  if (authority.includes("OUT-OF-SERVICE") || (snapshot.outOfServiceDate && !/none/i.test(snapshot.outOfServiceDate))) flags.push("An out-of-service order is on record.");
  if (snapshot.safetyRating && /unsatisfactory|conditional/i.test(snapshot.safetyRating)) flags.push(`Safety rating is ${snapshot.safetyRating}.`);
  const entity = (snapshot.entityType ?? "").toUpperCase();
  if (claimed.partyType === "broker" && entity && !entity.includes("BROKER")) flags.push(`FMCSA lists this entity as ${snapshot.entityType}, not a broker.`);
  if (claimed.partyType === "carrier" && entity && !entity.includes("CARRIER")) flags.push(`FMCSA lists this entity as ${snapshot.entityType}, not a carrier.`);
  const simplify = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(INC|LLC|LTD|CORP|CO|COMPANY|LIMITED)$/g, "");
  if (claimed.legalName && snapshot.legalName && simplify(claimed.legalName) !== simplify(snapshot.legalName)
    && (!snapshot.dbaName || simplify(claimed.legalName) !== simplify(snapshot.dbaName))) {
    flags.push(`Legal name on file is "${snapshot.legalName}", which differs from the name entered.`);
  }
  const mc = normalizeMc(claimed.mc);
  if (mc && snapshot.mcNumbers.length && !snapshot.mcNumbers.some((n) => n.endsWith(`-${mc}`))) {
    flags.push(`MC number entered does not match FMCSA (${snapshot.mcNumbers.join(", ")}).`);
  }
  return flags;
}
