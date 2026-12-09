import { randomInt } from "node:crypto";
import { and, desc, eq, like, lte, ne, or, type SQL } from "drizzle-orm";
import type { AnyMySqlColumn } from "drizzle-orm/mysql-core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { bookings, loads, savedSearches } from "@db/schema";
import { requireUser } from "./session";
import { requireActiveAccess } from "./launch";
import { processLoadMatches } from "./notificationService";
import { log } from "./lib/logger";
import { hideExampleLoads } from "./exampleLoads";

const equipment = z.enum(["Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Box Truck"]);
const filterInput = z.object({
  origin: z.string().trim().max(120).optional(),
  destination: z.string().trim().max(120).optional(),
  equipment: z.string().trim().max(40).optional(),
  market: z.enum(["all", "us", "ca", "cross-border"]).default("all"),
  quickPayOnly: z.boolean().default(false),
  maxDeadhead: z.number().int().min(0).max(2000).default(250),
  sort: z.enum(["newest", "rate", "rpm", "deadhead"]).default("newest"),
});

function routeCondition(city: AnyMySqlColumn, region: AnyMySqlColumn, country: AnyMySqlColumn, value?: string) {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.length <= 2) {
    return or(eq(city, trimmed), eq(region, trimmed.toUpperCase()), eq(country, trimmed.toUpperCase()));
  }
  const query = `%${trimmed}%`;
  return or(like(city, query), like(region, query), like(country, query));
}

export const loadsRouter = createRouter({
  list: publicQuery.input(filterInput.optional()).query(async ({ input }) => {
    const filters = filterInput.parse(input ?? {});
    const conditions: SQL[] = [ne(loads.status, "closed")];
    if (hideExampleLoads()) conditions.push(eq(loads.isSample, false));
    const origin = routeCondition(loads.originCity, loads.originRegion, loads.originCountry, filters.origin);
    const destination = routeCondition(loads.destinationCity, loads.destinationRegion, loads.destinationCountry, filters.destination);
    if (origin) conditions.push(origin);
    if (destination) conditions.push(destination);
    if (filters.equipment) conditions.push(eq(loads.equipment, filters.equipment as typeof loads.equipment.enumValues[number]));
    if (filters.quickPayOnly) conditions.push(eq(loads.quickPay, true));
    conditions.push(lte(loads.deadheadMiles, filters.maxDeadhead));
    if (filters.market === "us") conditions.push(eq(loads.originCountry, "US"), eq(loads.destinationCountry, "US"));
    if (filters.market === "ca") conditions.push(eq(loads.originCountry, "CA"), eq(loads.destinationCountry, "CA"));
    if (filters.market === "cross-border") conditions.push(ne(loads.originCountry, loads.destinationCountry));
    const rows = await getDb().select().from(loads).where(and(...conditions)).orderBy(desc(loads.createdAt)).limit(250);
    return rows
      .sort((a, b) => {
        if (filters.sort === "rate") return b.rateCents - a.rateCents;
        if (filters.sort === "rpm") return b.rateCents / Math.max(1, b.distanceMiles) - a.rateCents / Math.max(1, a.distanceMiles);
        if (filters.sort === "deadhead") return a.deadheadMiles - b.deadheadMiles;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
  }),

  get: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const load = await getDb().query.loads.findFirst({ where: eq(loads.id, input.id) });
    if (!load) throw new TRPCError({ code: "NOT_FOUND", message: "This load is no longer available." });
    return load;
  }),

  create: publicQuery.input(z.object({
    originCity: z.string().trim().min(2).max(120),
    originRegion: z.string().trim().min(2).max(40),
    originCountry: z.enum(["US", "CA"]),
    destinationCity: z.string().trim().min(2).max(120),
    destinationRegion: z.string().trim().min(2).max(40),
    destinationCountry: z.enum(["US", "CA"]),
    equipment,
    loadType: z.enum(["Full", "Partial"]),
    weightLbs: z.number().int().positive().max(100000),
    rateCents: z.number().int().positive().max(100000000),
    currency: z.enum(["USD", "CAD"]),
    distanceMiles: z.number().int().positive().max(10000),
    deadheadMiles: z.number().int().min(0).max(2000),
    pickupAt: z.date(),
    deliveryAt: z.date(),
    commodity: z.string().trim().min(2).max(220),
    brokerCompany: z.string().trim().min(2).max(180),
    quickPay: z.boolean(),
    requirements: z.string().trim().max(4000).optional(),
    borderRequirement: z.string().trim().max(2000).optional(),
  }).refine((value) => value.deliveryAt > value.pickupAt, { message: "Delivery must be after pickup.", path: ["deliveryAt"] }))
    .mutation(async ({ ctx, input }) => {
      const { user } = await requireActiveAccess(ctx);
      const db = getDb();
      let reference = "";
      for (let attempt = 0; attempt < 5; attempt += 1) {
        reference = `DL-${randomInt(100000, 1000000)}`;
        const existing = await db.select({ id: loads.id }).from(loads).where(eq(loads.reference, reference)).limit(1);
        if (!existing.length) break;
      }
      const [{ id }] = await db.insert(loads).values({
        ...input,
        reference,
        postedByUserId: user.id,
        requirements: input.requirements || null,
        borderRequirement: input.borderRequirement || null,
        brokerVerified: false,
        status: "open",
        isSample: false,
      }).$returningId();
      const created = await db.query.loads.findFirst({ where: eq(loads.id, id) });
      if (created) {
        void processLoadMatches(created.id).catch((error) => {
          log.error("Load-match processing failed", {
            loadId: created.id,
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }
      return created;
    }),

  book: publicQuery.input(z.object({ loadId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const { user } = await requireActiveAccess(ctx);
    const db = getDb();
    return db.transaction(async (tx) => {
      const load = await tx.query.loads.findFirst({ where: eq(loads.id, input.loadId) });
      if (!load || load.status !== "open") throw new TRPCError({ code: "CONFLICT", message: "This load has already been booked or closed." });
      if (load.isSample) throw new TRPCError({ code: "FORBIDDEN", message: "This is an example load. It can't be booked or paid for." });
      if (load.postedByUserId === user.id) throw new TRPCError({ code: "FORBIDDEN", message: "You cannot book your own posting." });
      await tx.insert(bookings).values({ loadId: load.id, userId: user.id, status: "confirmed" });
      await tx.update(loads).set({ status: "booked" }).where(and(eq(loads.id, load.id), eq(loads.status, "open")));
      return { ...load, status: "booked" as const };
    });
  }),

  cancelBooking: publicQuery.input(z.object({ loadId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    // Cancellation remains available after launch access expires: a carrier must
    // always be able to release freight they accepted by mistake.
    const user = await requireUser(ctx);
    const db = getDb();
    const reopened = await db.transaction(async (tx) => {
      const booking = await tx.query.bookings.findFirst({
        where: and(eq(bookings.loadId, input.loadId), eq(bookings.userId, user.id)),
      });
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found." });
      if (booking.status !== "confirmed") throw new TRPCError({ code: "CONFLICT", message: "This booking is already cancelled." });
      const load = await tx.query.loads.findFirst({ where: eq(loads.id, booking.loadId) });
      if (!load || load.status !== "booked") throw new TRPCError({ code: "CONFLICT", message: "This load is not currently booked." });

      const [cancelled] = await tx.update(bookings).set({ status: "cancelled" }).where(and(
        eq(bookings.id, booking.id),
        eq(bookings.userId, user.id),
        eq(bookings.status, "confirmed"),
      ));
      if (cancelled.affectedRows !== 1) throw new TRPCError({ code: "CONFLICT", message: "This booking has already changed." });
      const [loadReopened] = await tx.update(loads).set({ status: "open" }).where(and(eq(loads.id, load.id), eq(loads.status, "booked")));
      if (loadReopened.affectedRows !== 1) throw new TRPCError({ code: "CONFLICT", message: "This load has already changed." });
      return { ...load, status: "open" as const };
    });
    void processLoadMatches(reopened.id).catch(() => {
      log.error("Load-match processing failed after booking cancellation", { loadId: reopened.id });
    });
    return reopened;
  }),

  saveSearch: publicQuery.input(filterInput.extend({ name: z.string().trim().min(1).max(160).optional() })).mutation(async ({ ctx, input }) => {
    const { user } = await requireActiveAccess(ctx);
    const name = input.name || [input.origin, input.destination].filter(Boolean).join(" → ") || "All open lanes";
    const [{ id }] = await getDb().insert(savedSearches).values({
      userId: user.id,
      name,
      origin: input.origin || null,
      destination: input.destination || null,
      equipment: input.equipment || null,
      market: input.market,
      quickPayOnly: input.quickPayOnly,
      maxDeadhead: input.maxDeadhead,
      sort: input.sort,
    }).$returningId();
    return getDb().query.savedSearches.findFirst({ where: eq(savedSearches.id, id) });
  }),

  setSearchAlerts: publicQuery.input(z.object({
    id: z.number().int().positive(),
    enabled: z.boolean(),
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const search = await db.query.savedSearches.findFirst({
      where: and(eq(savedSearches.id, input.id), eq(savedSearches.userId, user.id)),
    });
    if (!search) throw new TRPCError({ code: "NOT_FOUND", message: "Saved search not found." });
    await db.update(savedSearches).set({ alertsEnabled: input.enabled }).where(eq(savedSearches.id, search.id));
    return { ...search, alertsEnabled: input.enabled };
  }),

  myActivity: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const [posted, bookedRows, saved] = await Promise.all([
      db.select().from(loads).where(eq(loads.postedByUserId, user.id)).orderBy(desc(loads.createdAt)),
      db.select({ booking: bookings, load: loads }).from(bookings).innerJoin(loads, eq(bookings.loadId, loads.id)).where(eq(bookings.userId, user.id)).orderBy(desc(bookings.createdAt)),
      db.select().from(savedSearches).where(eq(savedSearches.userId, user.id)).orderBy(desc(savedSearches.createdAt)),
    ]);
    return {
      posted,
      booked: bookedRows,
      saved,
    };
  }),
});
