// Example loads for showing the board before real freight arrives.
// They are inserted as isSample = true with an "EX-" reference, are labelled
// "Example load" everywhere in the UI, can't be booked, never trigger alerts,
// and can be hidden at once with HIDE_EXAMPLE_LOADS=1.
// The same rows exist as reviewed SQL in scripts/seed-example-loads.sql.

type ExampleLoad = {
  reference: string;
  originCity: string; originRegion: string; originCountry: "US" | "CA";
  destinationCity: string; destinationRegion: string; destinationCountry: "US" | "CA";
  equipment: "Dry Van" | "Reefer" | "Flatbed" | "Step Deck" | "Power Only" | "Box Truck";
  loadType: "Full" | "Partial";
  weightLbs: number; rateCents: number; currency: "USD" | "CAD";
  distanceMiles: number; deadheadMiles: number;
  pickupInHours: number; transitHours: number;
  commodity: string; brokerCompany: string;
  brokerCreditScore: number | null; brokerDaysToPay: number | null; quickPay: boolean;
  borderRequirement: string | null; requirements: string | null;
};

export const EXAMPLE_LOADS: ExampleLoad[] = [
  { reference: "EX-1001", originCity: "Brampton", originRegion: "ON", originCountry: "CA", destinationCity: "Chicago", destinationRegion: "IL", destinationCountry: "US", equipment: "Dry Van", loadType: "Full", weightLbs: 38500, rateCents: 245000, currency: "USD", distanceMiles: 520, deadheadMiles: 12, pickupInHours: 20, transitHours: 14, commodity: "Packaged snack foods", brokerCompany: "Example Broker — Great Lakes", brokerCreditScore: 92, brokerDaysToPay: 28, quickPay: true, borderRequirement: "ACE e-Manifest; PAPS label from broker", requirements: "53' van, FAST card preferred" },
  { reference: "EX-1002", originCity: "Surrey", originRegion: "BC", originCountry: "CA", destinationCity: "Seattle", destinationRegion: "WA", destinationCountry: "US", equipment: "Reefer", loadType: "Full", weightLbs: 36000, rateCents: 115000, currency: "USD", distanceMiles: 135, deadheadMiles: 6, pickupInHours: 10, transitHours: 5, commodity: "Frozen berries", brokerCompany: "Example Broker — Pacific Gateway", brokerCreditScore: 88, brokerDaysToPay: 31, quickPay: false, borderRequirement: "ACE e-Manifest; FDA prior notice on file", requirements: "-10°F continuous, download required" },
  { reference: "EX-1003", originCity: "Calgary", originRegion: "AB", originCountry: "CA", destinationCity: "Dallas", destinationRegion: "TX", destinationCountry: "US", equipment: "Flatbed", loadType: "Full", weightLbs: 44000, rateCents: 610000, currency: "USD", distanceMiles: 1880, deadheadMiles: 25, pickupInHours: 30, transitHours: 60, commodity: "Steel pipe", brokerCompany: "Example Broker — Prairie Freight", brokerCreditScore: 85, brokerDaysToPay: 35, quickPay: true, borderRequirement: "ACE e-Manifest; customs broker assigned at Sweet Grass", requirements: "8 straps + chains, tarps not required" },
  { reference: "EX-1004", originCity: "Winnipeg", originRegion: "MB", originCountry: "CA", destinationCity: "Minneapolis", destinationRegion: "MN", destinationCountry: "US", equipment: "Dry Van", loadType: "Partial", weightLbs: 18000, rateCents: 150000, currency: "USD", distanceMiles: 455, deadheadMiles: 15, pickupInHours: 16, transitHours: 10, commodity: "Farm equipment parts (12 pallets)", brokerCompany: "Example Broker — Red River", brokerCreditScore: 90, brokerDaysToPay: 27, quickPay: false, borderRequirement: "ACE e-Manifest via Emerson / Pembina", requirements: "Liftgate not required" },
  { reference: "EX-1005", originCity: "Montreal", originRegion: "QC", originCountry: "CA", destinationCity: "Newark", destinationRegion: "NJ", destinationCountry: "US", equipment: "Dry Van", loadType: "Full", weightLbs: 40000, rateCents: 285000, currency: "USD", distanceMiles: 380, deadheadMiles: 10, pickupInHours: 24, transitHours: 12, commodity: "Paper products", brokerCompany: "Example Broker — St. Lawrence", brokerCreditScore: 94, brokerDaysToPay: 24, quickPay: true, borderRequirement: "ACE e-Manifest via Lacolle / Champlain", requirements: "Appointment delivery, 2 hr window" },
  { reference: "EX-1006", originCity: "Chicago", originRegion: "IL", originCountry: "US", destinationCity: "Mississauga", destinationRegion: "ON", destinationCountry: "CA", equipment: "Reefer", loadType: "Full", weightLbs: 42000, rateCents: 265000, currency: "USD", distanceMiles: 525, deadheadMiles: 20, pickupInHours: 18, transitHours: 14, commodity: "Fresh produce", brokerCompany: "Example Broker — Midwest Cross-Border", brokerCreditScore: 87, brokerDaysToPay: 30, quickPay: true, borderRequirement: "ACI e-Manifest; PARS barcode provided", requirements: "34°F continuous" },
  { reference: "EX-1007", originCity: "Toronto", originRegion: "ON", originCountry: "CA", destinationCity: "Montreal", destinationRegion: "QC", destinationCountry: "CA", equipment: "Dry Van", loadType: "Full", weightLbs: 30000, rateCents: 145000, currency: "CAD", distanceMiles: 340, deadheadMiles: 8, pickupInHours: 12, transitHours: 7, commodity: "Retail general merchandise", brokerCompany: "Example Broker — 401 Corridor", brokerCreditScore: 91, brokerDaysToPay: 29, quickPay: false, borderRequirement: null, requirements: "Floor-loaded, driver assist not required" },
  { reference: "EX-1008", originCity: "Edmonton", originRegion: "AB", originCountry: "CA", destinationCity: "Vancouver", destinationRegion: "BC", destinationCountry: "CA", equipment: "Step Deck", loadType: "Full", weightLbs: 41000, rateCents: 520000, currency: "CAD", distanceMiles: 715, deadheadMiles: 30, pickupInHours: 36, transitHours: 20, commodity: "Oilfield equipment", brokerCompany: "Example Broker — Yellowhead", brokerCreditScore: 83, brokerDaysToPay: 38, quickPay: false, borderRequirement: null, requirements: "Mountain-pass chains required Oct–Apr" },
  { reference: "EX-1009", originCity: "Laredo", originRegion: "TX", originCountry: "US", destinationCity: "Brampton", destinationRegion: "ON", destinationCountry: "CA", equipment: "Dry Van", loadType: "Full", weightLbs: 39000, rateCents: 560000, currency: "USD", distanceMiles: 1720, deadheadMiles: 14, pickupInHours: 40, transitHours: 54, commodity: "Auto parts", brokerCompany: "Example Broker — Lone Star North", brokerCreditScore: 89, brokerDaysToPay: 32, quickPay: true, borderRequirement: "ACI e-Manifest; PARS at Ambassador Bridge", requirements: "Team preferred, high value — seals required" },
  { reference: "EX-1010", originCity: "Regina", originRegion: "SK", originCountry: "CA", destinationCity: "Fargo", destinationRegion: "ND", destinationCountry: "US", equipment: "Flatbed", loadType: "Full", weightLbs: 46000, rateCents: 180000, currency: "USD", distanceMiles: 430, deadheadMiles: 22, pickupInHours: 28, transitHours: 10, commodity: "Lumber", brokerCompany: "Example Broker — Big Sky", brokerCreditScore: 86, brokerDaysToPay: 33, quickPay: false, borderRequirement: "ACE e-Manifest via Portal / North Portal", requirements: "Tarps required" },
  { reference: "EX-1011", originCity: "Detroit", originRegion: "MI", originCountry: "US", destinationCity: "Windsor", destinationRegion: "ON", destinationCountry: "CA", equipment: "Power Only", loadType: "Full", weightLbs: 30000, rateCents: 65000, currency: "USD", distanceMiles: 6, deadheadMiles: 5, pickupInHours: 6, transitHours: 3, commodity: "Pre-loaded trailer, auto parts", brokerCompany: "Example Broker — Bridge Shuttle", brokerCreditScore: 93, brokerDaysToPay: 21, quickPay: true, borderRequirement: "ACI e-Manifest; FAST lane eligible", requirements: "Drop and hook" },
  { reference: "EX-1012", originCity: "Abbotsford", originRegion: "BC", originCountry: "CA", destinationCity: "Portland", destinationRegion: "OR", destinationCountry: "US", equipment: "Reefer", loadType: "Partial", weightLbs: 14000, rateCents: 120000, currency: "USD", distanceMiles: 230, deadheadMiles: 9, pickupInHours: 14, transitHours: 7, commodity: "Dairy (10 pallets)", brokerCompany: "Example Broker — Fraser Valley", brokerCreditScore: 90, brokerDaysToPay: 26, quickPay: false, borderRequirement: "ACE e-Manifest via Sumas", requirements: "36°F, food-grade trailer" },
  { reference: "EX-1013", originCity: "Halifax", originRegion: "NS", originCountry: "CA", destinationCity: "Boston", destinationRegion: "MA", destinationCountry: "US", equipment: "Reefer", loadType: "Full", weightLbs: 38000, rateCents: 330000, currency: "USD", distanceMiles: 680, deadheadMiles: 18, pickupInHours: 32, transitHours: 18, commodity: "Live lobster (insulated)", brokerCompany: "Example Broker — Atlantic Seafood Lines", brokerCreditScore: 84, brokerDaysToPay: 34, quickPay: true, borderRequirement: "ACE e-Manifest; USDA / FDA docs with shipper", requirements: "38°F, time-critical" },
  { reference: "EX-1014", originCity: "Columbus", originRegion: "OH", originCountry: "US", destinationCity: "Calgary", destinationRegion: "AB", destinationCountry: "CA", equipment: "Dry Van", loadType: "Full", weightLbs: 35000, rateCents: 640000, currency: "USD", distanceMiles: 1780, deadheadMiles: 16, pickupInHours: 48, transitHours: 56, commodity: "Consumer electronics", brokerCompany: "Example Broker — Heartland North", brokerCreditScore: 91, brokerDaysToPay: 27, quickPay: false, borderRequirement: "ACI e-Manifest; PARS via Sweetgrass / Coutts", requirements: "High value, no stops over 2 hrs" },
];

export function exampleLoadRows(now = new Date()) {
  return EXAMPLE_LOADS.map(({ pickupInHours, transitHours, ...load }) => {
    const pickupAt = new Date(now.getTime() + pickupInHours * 3600_000);
    return {
      ...load,
      pickupAt,
      deliveryAt: new Date(pickupAt.getTime() + transitHours * 3600_000),
      brokerVerified: false,
      status: "open" as const,
      isSample: true,
      postedByUserId: null,
    };
  });
}
