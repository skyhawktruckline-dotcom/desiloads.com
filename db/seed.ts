import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { loads, type InsertLoad } from "./schema";

const at = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

const samples = [
  { reference: "DL-8241", originCity: "Chicago", originRegion: "IL", originCountry: "US", destinationCity: "Toronto", destinationRegion: "ON", destinationCountry: "CA", equipment: "Dry Van", weightLbs: 28400, rateCents: 168000, currency: "USD", distanceMiles: 520, deadheadMiles: 18, commodity: "Packaged food", brokerCompany: "Northline Freight", brokerCreditScore: 94, brokerDaysToPay: 26, quickPay: true, borderRequirement: "ACE / ACI — PARS barcode provided", requirements: "53 ft van. No touch. Driver must have a valid passport and FAST card." },
  { reference: "DL-8242", originCity: "Laredo", originRegion: "TX", originCountry: "US", destinationCity: "Dallas", destinationRegion: "TX", destinationCountry: "US", equipment: "Reefer", weightLbs: 36200, rateCents: 145000, currency: "USD", distanceMiles: 445, deadheadMiles: 9, commodity: "Fresh produce", brokerCompany: "Rio Grande Logistics", brokerCreditScore: 91, brokerDaysToPay: 24, quickPay: true, requirements: "Continuous 36°F. Pre-cool before arrival. Pulp temperature required at pickup." },
  { reference: "DL-8243", originCity: "Vancouver", originRegion: "BC", originCountry: "CA", destinationCity: "Calgary", destinationRegion: "AB", destinationCountry: "CA", equipment: "Dry Van", weightLbs: 19800, rateCents: 185000, currency: "CAD", distanceMiles: 604, deadheadMiles: 24, commodity: "Consumer packaged goods", brokerCompany: "Pacific Route Freight", brokerCreditScore: 96, brokerDaysToPay: 21, quickPay: false, requirements: "53 ft dry van. Live load and live unload. Appointment confirmation required." },
  { reference: "DL-8244", originCity: "Montreal", originRegion: "QC", originCountry: "CA", destinationCity: "Mississauga", destinationRegion: "ON", destinationCountry: "CA", equipment: "Reefer", weightLbs: 31000, rateCents: 115000, currency: "CAD", distanceMiles: 339, deadheadMiles: 12, commodity: "Dairy products", brokerCompany: "MapleGate Logistics", brokerCreditScore: 93, brokerDaysToPay: 28, quickPay: true, requirements: "Protect from freezing. Set to 2°C continuous. Bilingual delivery documents attached." },
  { reference: "DL-8245", originCity: "Fresno", originRegion: "CA", originCountry: "US", destinationCity: "Portland", destinationRegion: "OR", destinationCountry: "US", equipment: "Flatbed", weightLbs: 42100, rateCents: 225000, currency: "USD", distanceMiles: 726, deadheadMiles: 37, commodity: "Bagged landscape material", brokerCompany: "Cascade Freight Co.", brokerCreditScore: 89, brokerDaysToPay: 31, quickPay: false, requirements: "48 ft flatbed. Tarps required. Straps and edge protectors on trailer." },
  { reference: "DL-8246", originCity: "Atlanta", originRegion: "GA", originCountry: "US", destinationCity: "Jacksonville", destinationRegion: "FL", destinationCountry: "US", equipment: "Dry Van", weightLbs: 17500, rateCents: 115000, currency: "USD", distanceMiles: 346, deadheadMiles: 16, commodity: "Paper products", brokerCompany: "Peachtree Freight Partners", brokerCreditScore: 97, brokerDaysToPay: 19, quickPay: true, requirements: "Drop trailer at delivery. Clean, dry, odor-free trailer." },
  { reference: "DL-8247", originCity: "Winnipeg", originRegion: "MB", originCountry: "CA", destinationCity: "Fargo", destinationRegion: "ND", destinationCountry: "US", equipment: "Dry Van", weightLbs: 22900, rateCents: 95000, currency: "CAD", distanceMiles: 223, deadheadMiles: 28, commodity: "Agricultural equipment parts", brokerCompany: "Prairie North Freight", brokerCreditScore: 92, brokerDaysToPay: 27, quickPay: false, borderRequirement: "ACE / ACI — commercial invoice ready", requirements: "US operating authority required. Driver must carry passport and clearance documents." },
  { reference: "DL-8248", originCity: "Detroit", originRegion: "MI", originCountry: "US", destinationCity: "Columbus", destinationRegion: "OH", destinationCountry: "US", equipment: "Power Only", weightLbs: 26500, rateCents: 78000, currency: "USD", distanceMiles: 203, deadheadMiles: 7, commodity: "Automotive components", brokerCompany: "Great Lakes Capacity", brokerCreditScore: 95, brokerDaysToPay: 23, quickPay: true, requirements: "Preloaded 53 ft trailer. Power-only pickup. Return empty trailer to origin." },
  { reference: "DL-8249", originCity: "Houston", originRegion: "TX", originCountry: "US", destinationCity: "Kansas City", destinationRegion: "MO", destinationCountry: "US", equipment: "Step Deck", weightLbs: 38600, rateCents: 235000, currency: "USD", distanceMiles: 745, deadheadMiles: 44, commodity: "Industrial machinery", brokerCompany: "Lone Star Heavy Haul", brokerCreditScore: 90, brokerDaysToPay: 30, quickPay: false, requirements: "48 ft step deck. 8 ft 6 in legal height. Chains and binders required." },
  { reference: "DL-8250", originCity: "Saskatoon", originRegion: "SK", originCountry: "CA", destinationCity: "Regina", destinationRegion: "SK", destinationCountry: "CA", equipment: "Box Truck", weightLbs: 7800, rateCents: 70000, currency: "CAD", distanceMiles: 161, deadheadMiles: 5, commodity: "Pharmacy supplies", brokerCompany: "Prairie North Freight", brokerCreditScore: 92, brokerDaysToPay: 27, quickPay: true, requirements: "26 ft box truck with liftgate. Two-person delivery not required." },
  { reference: "DL-8251", originCity: "Buffalo", originRegion: "NY", originCountry: "US", destinationCity: "Albany", destinationRegion: "NY", destinationCountry: "US", equipment: "Dry Van", weightLbs: 33500, rateCents: 105000, currency: "USD", distanceMiles: 290, deadheadMiles: 21, commodity: "Building materials", brokerCompany: "Empire State Freight", brokerCreditScore: 88, brokerDaysToPay: 32, quickPay: false, requirements: "No touch. Delivery appointment is firm. Call receiver 60 minutes before arrival." },
  { reference: "DL-8252", originCity: "Seattle", originRegion: "WA", originCountry: "US", destinationCity: "Boise", destinationRegion: "ID", destinationCountry: "US", equipment: "Reefer", weightLbs: 29300, rateCents: 172500, currency: "USD", distanceMiles: 504, deadheadMiles: 14, commodity: "Frozen packaged meals", brokerCompany: "Northwest Cold Chain", brokerCreditScore: 98, brokerDaysToPay: 18, quickPay: true, requirements: "-10°F continuous. Download reefer log at delivery. Washout receipt required." },
] as const;

async function seed() {
  const db = getDb();
  const [existing] = await db.select({ id: loads.id }).from(loads).where(eq(loads.isSample, true)).limit(1);
  if (existing) {
    console.log("Sample loads already present; no changes made.");
    process.exit(0);
  }
  console.log("Seeding demonstration loads...");
  const rows: InsertLoad[] = samples.map((load, index) => ({
    ...load,
    loadType: index === 9 ? "Partial" : "Full",
    pickupAt: at(5 + index * 4),
    deliveryAt: at(24 + index * 6),
    brokerVerified: true,
    isSample: true,
  }));
  await db.insert(loads).values(rows);
  console.log(`Added ${samples.length} demonstration loads.`);
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
