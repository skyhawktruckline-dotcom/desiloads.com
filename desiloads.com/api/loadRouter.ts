import { and, desc, eq, like, ne, or } from "drizzle-orm";
import { z } from "zod";
import { bookings, loads, savedSearches } from "@db/schema";
import { createRouter, authedQuery, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";

const equipment = z.enum(["Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Box Truck"]);
const country = z.enum(["US", "CA"]);

const searchInput = z.object({
  origin: z.string().trim().max(120).optional(),
  destination: z.string().trim().max(120).optional(),
  equipment: equipment.optional(),
  market: z.enum(["all", "US", "CA", "cross-border"]).default("all"),
  quickPayOnly: z.boolean().default(false),
  maxDeadhead: z.number().int().min(0).max(500).default(250),
  sort: z.enum(["newest", "rate", "ratePerMile", "deadhead"]).default("newest"),
});

const createInput = z.object({
  originCity: z.string().trim().min(2).max(100),
  originRegion: z.string().trim().length(2),
  originCountry: country,
  destinationCity: z.string().trim().min(2).max(100),
  destinationRegion: z.string().trim().length(2),
  destinationCountry: country,
  equipment,
  loadType: z.enum(["Full", "Partial"]),
  weightLbs: z.number().int().min(1).max(100000),
  rate: z.number().positive().max(1000000),
  currency: z.enum(["USD", "CAD"]),
  distanceMiles: z.number().int().min(1).max(10000),
  deadheadMiles: z.number().int().min(0).max(1000),
  pickupAt: z.date(),
  deliveryAt: z.date(),
  commodity: z.string().trim().min(2).max(160),
  brokerCompany: z.string().trim().min(2).max(160),
  quickPay: z.boolean(),
  requirements: z.string().trim().max(2000).optional(),
}).refine((value) => value.deliveryAt > value.pickupAt, {
  message: "Delivery must be after pickup",
  path: ["deliveryAt"],
});

export const loadRouter = createRouter({
  list: publicQuery.input(searchInput).query(async ({ input }) => {
    const conditions = [eq(loads.status, "open")];
    if (input.origin) {
      const term = `%${input.origin}%`;
      conditions.push(or(like(loads.originCity, term), like(loads.originRegion, term))!);
    }
    if (input.destination) {
      const term = `%${input.destination}%`;
      conditions.push(or(like(loads.destinationCity, term), like(loads.destinationRegion, term))!);
    }
    if (input.equipment) conditions.push(eq(loads.equipment, input.equipment));
    if (input.market === "US" || input.market === "CA") {
      conditions.push(eq(loads.originCountry, input.market), eq(loads.destinationCountry, input.market));
    }
    if (input.market === "cross-border") conditions.push(ne(loads.originCountry, loads.destinationCountry));
    if (input.quickPayOnly) conditions.push(eq(loads.quickPay, true));

    const rows = await getDb().select().from(loads).where(and(...conditions)).orderBy(desc(loads.createdAt));
    const filtered = rows.filter((load) => load.deadheadMiles <= input.maxDeadhead);
    if (input.sort === "rate") filtered.sort((a, b) => b.rateCents - a.rateCents);
    if (input.sort === "ratePerMile") filtered.sort((a, b) => b.rateCents / b.distanceMiles - a.rateCents / a.distanceMiles);
    if (input.sort === "deadhead") filtered.sort((a, b) => a.deadheadMiles - b.deadheadMiles);
    return filtered;
  }),

  get: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const [load] = await getDb().select().from(loads).where(eq(loads.id, input.id)).limit(1);
    return load ?? null;
  }),

  create: authedQuery.input(createInput).mutation(async ({ ctx, input }) => {
    const reference = `DL-${Date.now().toString().slice(-7)}`;
    const [{ id }] = await getDb().insert(loads).values({
      ...input,
      reference,
      postedByUserId: ctx.user.id,
      rateCents: Math.round(input.rate * 100),
      brokerVerified: true,
      isSample: false,
      borderRequirement: input.originCountry !== input.destinationCountry ? "ACE / ACI documents required" : null,
    }).$returningId();
    return { id, reference };
  }),

  book: authedQuery.input(z.object({ loadId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    return getDb().transaction(async (tx) => {
      const [load] = await tx.select().from(loads).where(eq(loads.id, input.loadId)).limit(1);
      if (!load || load.status !== "open") throw new Error("This load is no longer available");
      if (load.postedByUserId === ctx.user.id) throw new Error("You cannot book your own load");
      const [{ id }] = await tx.insert(bookings).values({ loadId: input.loadId, carrierUserId: ctx.user.id }).$returningId();
      await tx.update(loads).set({ status: "booked" }).where(eq(loads.id, input.loadId));
      return { bookingId: id, reference: load.reference };
    });
  }),

  saveSearch: authedQuery.input(z.object({
    name: z.string().trim().min(2).max(120),
    origin: z.string().trim().max(120).optional(),
    destination: z.string().trim().max(120).optional(),
    equipment: equipment.optional(),
  })).mutation(async ({ ctx, input }) => {
    const [{ id }] = await getDb().insert(savedSearches).values({ ...input, userId: ctx.user.id }).$returningId();
    return { id };
  }),

  myActivity: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const posted = await db.select().from(loads).where(eq(loads.postedByUserId, ctx.user.id)).orderBy(desc(loads.createdAt));
    const booked = await db.select({ booking: bookings, load: loads }).from(bookings)
      .innerJoin(loads, eq(bookings.loadId, loads.id))
      .where(eq(bookings.carrierUserId, ctx.user.id)).orderBy(desc(bookings.createdAt));
    const saved = await db.select().from(savedSearches).where(eq(savedSearches.userId, ctx.user.id)).orderBy(desc(savedSearches.createdAt));
    return { posted, booked, saved };
  }),
});
