import { and, asc, avg, count, desc, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  bookings,
  disputeMessages,
  disputes,
  insuranceDocuments,
  loadMessages,
  loadMilestones,
  loadReviews,
  loads,
  users,
  verificationProfiles,
} from "@db/schema";
import { requireUser, type SessionUser } from "./session";
import { fmcsaFlags, lookupFmcsa, normalizeDot, normalizeMc } from "./trust/fmcsa";
import { enforceAuthRateLimit } from "./lib/authRateLimit";
import { log } from "./lib/logger";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const MILESTONE_ORDER = ["booked", "picked_up", "in_transit", "delivered", "pod_uploaded", "payment_received"] as const;
type MilestoneStatus = typeof MILESTONE_ORDER[number];

const fileInput = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().refine((v) => ALLOWED_MIME.includes(v), "Upload a PDF, PNG, JPG or WEBP file."),
  dataBase64: z.string().min(4).max(Math.ceil(MAX_FILE_BYTES * 4 / 3) + 8),
});

function decodedSize(base64: string) {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor(base64.length * 3 / 4) - padding;
}

function adminEmails() {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
}

export function isAdminUser(user: Pick<SessionUser, "email" | "role"> | null) {
  if (!user) return false;
  return String(user.role) === "admin" || adminEmails().includes(user.email.toLowerCase());
}

async function requireAdmin(ctx: Parameters<typeof requireUser>[0]) {
  const user = await requireUser(ctx);
  if (!isAdminUser(user)) throw new TRPCError({ code: "FORBIDDEN", message: "Admin access is required." });
  return user;
}

/** Who is on each side of a load: the poster (broker/shipper) and the booked carrier. */
async function loadParties(loadId: number) {
  const db = getDb();
  const load = await db.query.loads.findFirst({ where: eq(loads.id, loadId) });
  if (!load) throw new TRPCError({ code: "NOT_FOUND", message: "Load not found." });
  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.loadId, loadId), eq(bookings.status, "confirmed")),
  });
  return { load, posterId: load.postedByUserId ?? null, carrierId: booking?.userId ?? null };
}

function sideOf(userId: number, parties: { posterId: number | null; carrierId: number | null }) {
  if (parties.posterId === userId) return "poster" as const;
  if (parties.carrierId === userId) return "carrier" as const;
  return null;
}

function profileBadge(profile: { status: string } | null | undefined, insuranceCurrent: boolean) {
  if (profile?.status === "verified" && insuranceCurrent) return "verified" as const;
  if (profile?.status === "verified") return "verified_no_insurance" as const;
  if (profile?.status === "pending") return "pending" as const;
  return "unverified" as const;
}

/** Strip file bytes from rows before sending them to the browser. */
function withoutFile<T extends { fileData?: string | null }>(row: T) {
  const { fileData, ...rest } = row;
  return { ...rest, hasFile: Boolean(fileData) };
}

/** Phone numbers, emails and off-platform payment requests are a classic double-brokering / phishing pattern. */
function relayRiskFlag(body: string) {
  return /\b[\w.+-]+@[\w-]+\.[\w.]+\b/.test(body)
    || /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(body)
    || /\b(wire|zelle|gift card|western union|bitcoin|crypto|fuel advance|change (of )?bank|new bank)\b/i.test(body);
}

async function trustSummaries(userIds: number[]) {
  const ids = [...new Set(userIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (!ids.length) return new Map<number, ReturnType<typeof buildSummary>>();
  const db = getDb();
  const now = new Date();
  const [profiles, insurance, ratings, completed, payments] = await Promise.all([
    db.select().from(verificationProfiles).where(inArray(verificationProfiles.userId, ids)),
    db.select({ userId: insuranceDocuments.userId, expiresAt: insuranceDocuments.expiresAt, kind: insuranceDocuments.kind })
      .from(insuranceDocuments)
      .where(and(inArray(insuranceDocuments.userId, ids), eq(insuranceDocuments.status, "approved"))),
    db.select({ userId: loadReviews.revieweeUserId, average: avg(loadReviews.rating), total: count(loadReviews.id) })
      .from(loadReviews).where(inArray(loadReviews.revieweeUserId, ids)).groupBy(loadReviews.revieweeUserId),
    // Completed = a delivered or POD milestone exists on a load the user posted or hauled.
    db.execute(sql`
      select u.uid as userId, count(distinct u.loadId) as total from (
        select l.postedByUserId as uid, l.id as loadId from loads l
          join loadMilestones m on m.loadId = l.id and m.status in ('delivered','pod_uploaded')
          where l.postedByUserId in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
        union all
        select b.userId as uid, b.loadId as loadId from bookings b
          join loadMilestones m on m.loadId = b.loadId and m.status in ('delivered','pod_uploaded')
          where b.status = 'confirmed' and b.userId in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      ) u group by u.uid`),
    // Days-to-pay for brokers: from the delivered milestone to the carrier's "payment received" confirmation.
    db.execute(sql`
      select l.postedByUserId as userId,
        avg(timestampdiff(hour, d.deliveredAt, p.paidAt)) / 24 as daysToPay,
        count(*) as paidLoads
      from loads l
      join (select loadId, min(createdAt) as deliveredAt from loadMilestones where status = 'delivered' group by loadId) d on d.loadId = l.id
      join (select loadId, min(createdAt) as paidAt from loadMilestones where status = 'payment_received' group by loadId) p on p.loadId = l.id
      where l.postedByUserId in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      group by l.postedByUserId`),
  ]);
  const rowsOf = (result: unknown) => (Array.isArray(result) ? (Array.isArray(result[0]) ? result[0] : result) : []) as Record<string, unknown>[];
  const completedMap = new Map(rowsOf(completed).map((r) => [Number(r.userId), Number(r.total)]));
  const payMap = new Map(rowsOf(payments).map((r) => [Number(r.userId), { daysToPay: r.daysToPay == null ? null : Number(r.daysToPay), paidLoads: Number(r.paidLoads) }]));
  const map = new Map<number, ReturnType<typeof buildSummary>>();
  for (const id of ids) {
    const profile = profiles.find((p) => p.userId === id) ?? null;
    const docs = insurance.filter((d) => d.userId === id);
    const current = docs.filter((d) => d.expiresAt > now);
    const nextExpiry = current.map((d) => d.expiresAt).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
    const rating = ratings.find((r) => Number(r.userId) === id);
    map.set(id, buildSummary(profile, current.length > 0, nextExpiry, rating ? Number(rating.average) : null, rating ? Number(rating.total) : 0, completedMap.get(id) ?? 0, payMap.get(id) ?? null));
  }
  return map;
}

function buildSummary(
  profile: typeof verificationProfiles.$inferSelect | null,
  insuranceCurrent: boolean,
  insuranceExpiresAt: Date | null,
  ratingAverage: number | null,
  ratingCount: number,
  completedLoads: number,
  pay: { daysToPay: number | null; paidLoads: number } | null,
) {
  const year = new Date().getFullYear();
  return {
    badge: profileBadge(profile, insuranceCurrent),
    country: profile?.country ?? null,
    legalName: profile?.legalName ?? null,
    dotNumber: profile?.dotNumber ?? null,
    mcNumber: profile?.mcNumber ?? null,
    nscNumber: profile?.nscNumber ?? null,
    authorityStatus: profile?.fmcsaAuthorityStatus ?? null,
    usdotStatus: profile?.fmcsaUsdotStatus ?? null,
    safetyRating: profile?.fmcsaSafetyRating ?? null,
    yearsInBusiness: profile?.operatingSince ? Math.max(0, year - profile.operatingSince) : null,
    insuranceCurrent,
    insuranceExpiresAt,
    ratingAverage: ratingAverage == null ? null : Math.round(ratingAverage * 10) / 10,
    ratingCount,
    completedLoads,
    daysToPay: pay?.daysToPay == null ? null : Math.round(pay.daysToPay * 10) / 10,
    paidLoads: pay?.paidLoads ?? 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Inputs                                                                     */
/* -------------------------------------------------------------------------- */

const profileInput = z.object({
  country: z.enum(["US", "CA"]),
  legalName: z.string().trim().min(2).max(200),
  dotNumber: z.string().trim().max(12).optional(),
  mcNumber: z.string().trim().max(12).optional(),
  nscNumber: z.string().trim().max(40).optional(),
  nscJurisdiction: z.string().trim().max(4).optional(),
  cvorNumber: z.string().trim().max(20).optional(),
  businessNumber: z.string().trim().max(40).optional(),
  operatingSince: z.number().int().min(1900).max(new Date().getFullYear()).optional(),
});

const reviewScore = z.number().int().min(1).max(5);

/* -------------------------------------------------------------------------- */
/* Router                                                                     */
/* -------------------------------------------------------------------------- */

export const trustRouter = createRouter({
  isAdmin: publicQuery.query(async ({ ctx }) => {
    try {
      const user = await requireUser(ctx);
      return { admin: isAdminUser(user) };
    } catch {
      return { admin: false };
    }
  }),

  myProfile: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const [profile, docs] = await Promise.all([
      db.query.verificationProfiles.findFirst({ where: eq(verificationProfiles.userId, user.id) }),
      db.select().from(insuranceDocuments).where(eq(insuranceDocuments.userId, user.id)).orderBy(desc(insuranceDocuments.createdAt)),
    ]);
    const summary = (await trustSummaries([user.id])).get(user.id)!;
    return {
      role: user.role,
      profile: profile ?? null,
      insurance: docs.map(withoutFile),
      summary,
      flags: profile?.fmcsaCheckedAt ? fmcsaFlags({
        source: "safer",
        usdot: profile.dotNumber,
        mcNumbers: profile.mcNumber ? [`MC-${profile.mcNumber}`] : [],
        legalName: profile.fmcsaLegalName,
        dbaName: profile.fmcsaDbaName,
        entityType: profile.fmcsaEntityType,
        usdotStatus: profile.fmcsaUsdotStatus,
        authorityStatus: profile.fmcsaAuthorityStatus,
        outOfServiceDate: profile.fmcsaOutOfServiceDate,
        safetyRating: profile.fmcsaSafetyRating,
        powerUnits: profile.fmcsaPowerUnits,
        drivers: profile.fmcsaDrivers,
        phone: profile.fmcsaPhone,
        address: profile.fmcsaAddress,
      }, { legalName: profile.legalName, partyType: profile.partyType, mc: null }) : [],
    };
  }),

  saveProfile: publicQuery.input(profileInput).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const partyType = user.role === "broker" ? "broker" as const : "carrier" as const;
    const dot = normalizeDot(input.dotNumber);
    const mc = normalizeMc(input.mcNumber);
    if (input.country === "US" && !dot && !mc) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "US companies need a USDOT or MC number." });
    }
    if (input.country === "CA" && !input.nscNumber && !dot) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Canadian companies need an NSC number (or a USDOT number for cross-border work)." });
    }
    const values = {
      partyType,
      country: input.country,
      legalName: input.legalName,
      dotNumber: dot,
      mcNumber: mc,
      nscNumber: input.nscNumber || null,
      nscJurisdiction: input.nscJurisdiction ? input.nscJurisdiction.toUpperCase() : null,
      cvorNumber: input.cvorNumber || null,
      businessNumber: input.businessNumber || null,
      operatingSince: input.operatingSince ?? null,
    };
    const existing = await db.query.verificationProfiles.findFirst({ where: eq(verificationProfiles.userId, user.id) });
    const identityChanged = !existing || existing.dotNumber !== values.dotNumber || existing.mcNumber !== values.mcNumber
      || existing.nscNumber !== values.nscNumber || existing.legalName !== values.legalName || existing.country !== values.country;
    if (existing) {
      await db.update(verificationProfiles).set({
        ...values,
        // Changing identity details re-opens review so a verified badge can't be moved to another company.
        ...(identityChanged ? { status: "pending" as const, reviewedAt: null, reviewedByUserId: null } : {}),
      }).where(eq(verificationProfiles.id, existing.id));
    } else {
      await db.insert(verificationProfiles).values({ userId: user.id, ...values, status: "pending" });
    }
    return db.query.verificationProfiles.findFirst({ where: eq(verificationProfiles.userId, user.id) });
  }),

  lookupFmcsa: publicQuery.input(z.object({ dot: z.string().trim().max(12).optional(), mc: z.string().trim().max(12).optional() }))
    .mutation(async ({ ctx, input }) => {
      const user = await requireUser(ctx);
      enforceAuthRateLimit({ headers: ctx.req.headers, scope: "login", identifier: `fmcsa:${user.id}`, limit: 20, windowMs: 15 * 60 * 1000 });
      let snapshot;
      try {
        snapshot = await lookupFmcsa({ dot: input.dot, mc: input.mc });
      } catch (error) {
        log.warn("FMCSA lookup failed", { error: error instanceof Error ? error.message : String(error) });
        throw new TRPCError({ code: "BAD_GATEWAY" as never, message: error instanceof Error ? error.message : "FMCSA lookup failed." });
      }
      if (!snapshot) throw new TRPCError({ code: "NOT_FOUND", message: "FMCSA has no record for that number." });
      const db = getDb();
      const profile = await db.query.verificationProfiles.findFirst({ where: eq(verificationProfiles.userId, user.id) });
      if (profile) {
        await db.update(verificationProfiles).set({
          fmcsaLegalName: snapshot.legalName?.slice(0, 200) ?? null,
          fmcsaDbaName: snapshot.dbaName?.slice(0, 200) ?? null,
          fmcsaEntityType: snapshot.entityType?.slice(0, 80) ?? null,
          fmcsaUsdotStatus: snapshot.usdotStatus?.slice(0, 80) ?? null,
          fmcsaAuthorityStatus: snapshot.authorityStatus?.slice(0, 160) ?? null,
          fmcsaSafetyRating: snapshot.safetyRating?.slice(0, 80) ?? null,
          fmcsaPowerUnits: snapshot.powerUnits,
          fmcsaDrivers: snapshot.drivers,
          fmcsaPhone: snapshot.phone?.slice(0, 40) ?? null,
          fmcsaAddress: snapshot.address?.slice(0, 300) ?? null,
          fmcsaOutOfServiceDate: snapshot.outOfServiceDate?.slice(0, 40) ?? null,
          fmcsaCheckedAt: new Date(),
          ...(profile.dotNumber ? {} : snapshot.usdot ? { dotNumber: snapshot.usdot } : {}),
        }).where(eq(verificationProfiles.id, profile.id));
      }
      return {
        snapshot,
        flags: fmcsaFlags(snapshot, { legalName: profile?.legalName, partyType: user.role === "broker" ? "broker" : "carrier", mc: input.mc ?? profile?.mcNumber }),
        saved: Boolean(profile),
      };
    }),

  uploadInsurance: publicQuery.input(z.object({
    kind: z.enum(["auto_liability", "cargo", "general_liability", "contingent_cargo", "surety_bond", "other"]),
    insurer: z.string().trim().min(2).max(160),
    policyNumber: z.string().trim().max(80).optional(),
    coverageDollars: z.number().int().min(0).max(100_000_000).optional(),
    expiresAt: z.date(),
    file: fileInput,
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const size = decodedSize(input.file.dataBase64);
    if (size > MAX_FILE_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Files must be 4 MB or smaller." });
    if (input.expiresAt <= new Date()) throw new TRPCError({ code: "BAD_REQUEST", message: "This certificate has already expired." });
    const [{ id }] = await getDb().insert(insuranceDocuments).values({
      userId: user.id,
      kind: input.kind,
      insurer: input.insurer,
      policyNumber: input.policyNumber || null,
      coverageCents: input.coverageDollars != null ? input.coverageDollars * 100 : null,
      expiresAt: input.expiresAt,
      fileName: input.file.fileName,
      mimeType: input.file.mimeType,
      fileSize: size,
      fileData: input.file.dataBase64,
      status: "pending",
    }).$returningId();
    return { id };
  }),

  /** Public trust card for one company (shown on postings and the company page). */
  company: publicQuery.input(z.object({ userId: z.number().int().positive() })).query(async ({ input }) => {
    const db = getDb();
    const user = await db.query.users.findFirst({ where: eq(users.id, input.userId) });
    if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "Company not found." });
    const summary = (await trustSummaries([user.id])).get(user.id)!;
    const reviews = await db.select({
      id: loadReviews.id,
      rating: loadReviews.rating,
      onTime: loadReviews.onTime,
      communication: loadReviews.communication,
      paymentOrCare: loadReviews.paymentOrCare,
      comment: loadReviews.comment,
      reviewerRole: loadReviews.reviewerRole,
      createdAt: loadReviews.createdAt,
      reference: loads.reference,
    }).from(loadReviews).innerJoin(loads, eq(loadReviews.loadId, loads.id))
      .where(eq(loadReviews.revieweeUserId, user.id)).orderBy(desc(loadReviews.createdAt)).limit(50);
    return {
      userId: user.id,
      name: user.company || user.name,
      role: user.role,
      memberSince: user.createdAt,
      summary,
      reviews,
    };
  }),

  /** Badges for many posters at once (board cards). */
  summaries: publicQuery.input(z.object({ userIds: z.array(z.number().int().positive()).max(250) })).query(async ({ input }) => {
    const map = await trustSummaries(input.userIds);
    return Object.fromEntries([...map.entries()].map(([id, s]) => [String(id), s]));
  }),

  /** Everything about trust on one load: parties, milestones, reviews, disputes, relay messages. */
  load: publicQuery.input(z.object({ loadId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const parties = await loadParties(input.loadId);
    const side = sideOf(user.id, parties);
    const admin = isAdminUser(user);
    if (!side && !admin) throw new TRPCError({ code: "FORBIDDEN", message: "Only the broker and the booked carrier can open this load's tracking." });
    const db = getDb();
    const [milestones, reviews, loadDisputes, messages] = await Promise.all([
      db.select().from(loadMilestones).where(eq(loadMilestones.loadId, input.loadId)).orderBy(asc(loadMilestones.createdAt), asc(loadMilestones.id)),
      db.select().from(loadReviews).where(eq(loadReviews.loadId, input.loadId)),
      db.select().from(disputes).where(eq(disputes.loadId, input.loadId)).orderBy(desc(disputes.createdAt)),
      db.select({ id: loadMessages.id, body: loadMessages.body, flagged: loadMessages.flagged, createdAt: loadMessages.createdAt, authorUserId: loadMessages.authorUserId })
        .from(loadMessages).where(eq(loadMessages.loadId, input.loadId)).orderBy(asc(loadMessages.createdAt)),
    ]);
    const reached = new Set(milestones.filter((m) => m.kind === "milestone" && m.status).map((m) => m.status!));
    const completed = reached.has("delivered") || reached.has("pod_uploaded");
    const summaries = await trustSummaries([parties.posterId, parties.carrierId].filter((v): v is number => v != null));
    const names = await db.select({ id: users.id, name: users.name, company: users.company }).from(users)
      .where(inArray(users.id, [parties.posterId ?? 0, parties.carrierId ?? 0]));
    const nameOf = (id: number | null) => {
      const row = names.find((n) => n.id === id);
      return row ? row.company || row.name : null;
    };
    return {
      load: parties.load,
      side,
      admin,
      poster: parties.posterId ? { userId: parties.posterId, name: nameOf(parties.posterId), summary: summaries.get(parties.posterId) ?? null } : null,
      carrier: parties.carrierId ? { userId: parties.carrierId, name: nameOf(parties.carrierId), summary: summaries.get(parties.carrierId) ?? null } : null,
      milestones: milestones.map(withoutFile),
      reached: [...reached],
      completed,
      reviews,
      myReview: reviews.find((r) => r.reviewerUserId === user.id) ?? null,
      canReview: completed && Boolean(side) && !reviews.some((r) => r.reviewerUserId === user.id)
        && Boolean(side === "poster" ? parties.carrierId : parties.posterId),
      disputes: loadDisputes,
      messages: messages.map((m) => ({ ...m, mine: m.authorUserId === user.id, author: m.authorUserId === parties.posterId ? "broker" : m.authorUserId === parties.carrierId ? "carrier" : "admin" })),
    };
  }),

  addMilestone: publicQuery.input(z.object({
    loadId: z.number().int().positive(),
    kind: z.enum(["milestone", "check_call"]),
    status: z.enum(MILESTONE_ORDER).optional(),
    city: z.string().trim().max(120).optional(),
    region: z.string().trim().max(40).optional(),
    note: z.string().trim().max(500).optional(),
    file: fileInput.optional(),
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const parties = await loadParties(input.loadId);
    const side = sideOf(user.id, parties);
    if (!side) throw new TRPCError({ code: "FORBIDDEN", message: "Only the broker and the booked carrier can update tracking." });
    if (!parties.carrierId) throw new TRPCError({ code: "CONFLICT", message: "Tracking starts once a carrier has booked this load." });
    const db = getDb();
    if (input.kind === "check_call") {
      if (!input.city) throw new TRPCError({ code: "BAD_REQUEST", message: "Add the truck's current city for a check call." });
    } else {
      const status = input.status as MilestoneStatus | undefined;
      if (!status) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a milestone." });
      if (status === "payment_received" && side !== "carrier") throw new TRPCError({ code: "FORBIDDEN", message: "Only the carrier confirms payment received." });
      if (status === "pod_uploaded" && !input.file) throw new TRPCError({ code: "BAD_REQUEST", message: "Attach the signed POD." });
      const existing = await db.select({ status: loadMilestones.status }).from(loadMilestones)
        .where(and(eq(loadMilestones.loadId, input.loadId), eq(loadMilestones.kind, "milestone"), isNotNull(loadMilestones.status)));
      const reachedIndex = Math.max(-1, ...existing.map((m) => MILESTONE_ORDER.indexOf(m.status as MilestoneStatus)));
      const nextIndex = MILESTONE_ORDER.indexOf(status);
      if (nextIndex <= reachedIndex) throw new TRPCError({ code: "CONFLICT", message: "That milestone is already recorded." });
      if (status === "payment_received" && reachedIndex < MILESTONE_ORDER.indexOf("delivered")) {
        throw new TRPCError({ code: "CONFLICT", message: "Mark the load delivered before confirming payment." });
      }
    }
    if (input.file && decodedSize(input.file.dataBase64) > MAX_FILE_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Files must be 4 MB or smaller." });
    await db.insert(loadMilestones).values({
      loadId: input.loadId,
      kind: input.kind,
      status: input.kind === "milestone" ? input.status! : null,
      city: input.city || null,
      region: input.region || null,
      note: input.note || null,
      fileName: input.file?.fileName ?? null,
      mimeType: input.file?.mimeType ?? null,
      fileData: input.file?.dataBase64 ?? null,
      createdByUserId: user.id,
    });
    return { ok: true };
  }),

  milestoneFile: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const row = await getDb().query.loadMilestones.findFirst({ where: eq(loadMilestones.id, input.id) });
    if (!row?.fileData) throw new TRPCError({ code: "NOT_FOUND", message: "File not found." });
    const parties = await loadParties(row.loadId);
    if (!sideOf(user.id, parties) && !isAdminUser(user)) throw new TRPCError({ code: "FORBIDDEN", message: "Not allowed." });
    return { fileName: row.fileName, mimeType: row.mimeType, dataBase64: row.fileData };
  }),

  submitReview: publicQuery.input(z.object({
    loadId: z.number().int().positive(),
    rating: reviewScore,
    onTime: reviewScore.optional(),
    communication: reviewScore.optional(),
    paymentOrCare: reviewScore.optional(),
    comment: z.string().trim().max(1000).optional(),
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const parties = await loadParties(input.loadId);
    const side = sideOf(user.id, parties);
    if (!side) throw new TRPCError({ code: "FORBIDDEN", message: "Only the two parties on a load can review each other." });
    const revieweeUserId = side === "poster" ? parties.carrierId : parties.posterId;
    if (!revieweeUserId) throw new TRPCError({ code: "CONFLICT", message: "There is no other party to review on this load." });
    const db = getDb();
    const done = await db.select({ id: loadMilestones.id }).from(loadMilestones)
      .where(and(eq(loadMilestones.loadId, input.loadId), inArray(loadMilestones.status, ["delivered", "pod_uploaded"]))).limit(1);
    if (!done.length) throw new TRPCError({ code: "CONFLICT", message: "Reviews open once the load is marked delivered." });
    const existing = await db.select({ id: loadReviews.id }).from(loadReviews)
      .where(and(eq(loadReviews.loadId, input.loadId), eq(loadReviews.reviewerUserId, user.id))).limit(1);
    if (existing.length) throw new TRPCError({ code: "CONFLICT", message: "You already reviewed this load." });
    await db.insert(loadReviews).values({
      loadId: input.loadId,
      reviewerUserId: user.id,
      revieweeUserId,
      reviewerRole: side === "poster" ? "broker" : "carrier",
      rating: input.rating,
      onTime: input.onTime ?? null,
      communication: input.communication ?? null,
      paymentOrCare: input.paymentOrCare ?? null,
      comment: input.comment || null,
    });
    return { ok: true };
  }),

  sendMessage: publicQuery.input(z.object({ loadId: z.number().int().positive(), body: z.string().trim().min(1).max(2000) }))
    .mutation(async ({ ctx, input }) => {
      const user = await requireUser(ctx);
      const parties = await loadParties(input.loadId);
      if (!sideOf(user.id, parties) && !isAdminUser(user)) throw new TRPCError({ code: "FORBIDDEN", message: "Only the parties on this load can message here." });
      const flagged = relayRiskFlag(input.body);
      await getDb().insert(loadMessages).values({ loadId: input.loadId, authorUserId: user.id, body: input.body, flagged });
      return { ok: true, flagged };
    }),

  openDispute: publicQuery.input(z.object({
    kind: z.enum(["dispute", "report"]).default("dispute"),
    loadId: z.number().int().positive().optional(),
    againstUserId: z.number().int().positive().optional(),
    reason: z.enum(["non_payment", "late_payment", "rate_dispute", "cargo_damage", "late_delivery", "no_show", "double_brokering", "fraud", "other"]),
    description: z.string().trim().min(10).max(5000),
    file: fileInput.optional(),
  })).mutation(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    let againstUserId: number | null = input.againstUserId ?? null;
    if (input.loadId) {
      const parties = await loadParties(input.loadId);
      const side = sideOf(user.id, parties);
      if (!side) throw new TRPCError({ code: "FORBIDDEN", message: "Only the parties on this load can open a dispute." });
      againstUserId = side === "poster" ? parties.carrierId : parties.posterId;
    } else if (input.kind === "dispute") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Disputes are opened on a load. Use Report for a company." });
    }
    if (againstUserId === user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You can't report yourself." });
    if (input.file && decodedSize(input.file.dataBase64) > MAX_FILE_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Files must be 4 MB or smaller." });
    const id = await db.transaction(async (tx) => {
      const [{ id: disputeId }] = await tx.insert(disputes).values({
        kind: input.kind,
        loadId: input.loadId ?? null,
        openedByUserId: user.id,
        againstUserId,
        reason: input.reason,
        description: input.description,
        status: "open",
      }).$returningId();
      await tx.insert(disputeMessages).values({
        disputeId,
        authorUserId: user.id,
        body: input.description,
        fileName: input.file?.fileName ?? null,
        mimeType: input.file?.mimeType ?? null,
        fileData: input.file?.dataBase64 ?? null,
      });
      return disputeId;
    });
    return { id };
  }),

  myDisputes: publicQuery.query(async ({ ctx }) => {
    const user = await requireUser(ctx);
    return getDb().select({ dispute: disputes, reference: loads.reference }).from(disputes)
      .leftJoin(loads, eq(disputes.loadId, loads.id))
      .where(or(eq(disputes.openedByUserId, user.id), eq(disputes.againstUserId, user.id)))
      .orderBy(desc(disputes.createdAt));
  }),

  dispute: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const dispute = await db.query.disputes.findFirst({ where: eq(disputes.id, input.id) });
    if (!dispute) throw new TRPCError({ code: "NOT_FOUND", message: "Dispute not found." });
    const admin = isAdminUser(user);
    if (!admin && dispute.openedByUserId !== user.id && dispute.againstUserId !== user.id) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Not allowed." });
    }
    const [messages, load, people] = await Promise.all([
      db.select().from(disputeMessages).where(eq(disputeMessages.disputeId, dispute.id)).orderBy(asc(disputeMessages.createdAt), asc(disputeMessages.id)),
      dispute.loadId ? db.query.loads.findFirst({ where: eq(loads.id, dispute.loadId) }) : Promise.resolve(undefined),
      db.select({ id: users.id, name: users.name, company: users.company, role: users.role }).from(users)
        .where(inArray(users.id, [dispute.openedByUserId, dispute.againstUserId ?? 0])),
    ]);
    const label = (id: number | null) => {
      const p = people.find((row) => row.id === id);
      return p ? `${p.company || p.name} (${p.role})` : null;
    };
    return {
      dispute,
      admin,
      load: load ?? null,
      openedBy: label(dispute.openedByUserId),
      against: label(dispute.againstUserId),
      messages: messages.map((m) => ({ ...withoutFile(m), mine: m.authorUserId === user.id, author: m.fromAdmin ? "DesiLoads review team" : label(m.authorUserId) })),
    };
  }),

  disputeFile: publicQuery.input(z.object({ messageId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const user = await requireUser(ctx);
    const db = getDb();
    const message = await db.query.disputeMessages.findFirst({ where: eq(disputeMessages.id, input.messageId) });
    if (!message?.fileData) throw new TRPCError({ code: "NOT_FOUND", message: "File not found." });
    const dispute = await db.query.disputes.findFirst({ where: eq(disputes.id, message.disputeId) });
    if (!dispute || (!isAdminUser(user) && dispute.openedByUserId !== user.id && dispute.againstUserId !== user.id)) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Not allowed." });
    }
    return { fileName: message.fileName, mimeType: message.mimeType, dataBase64: message.fileData };
  }),

  postDisputeMessage: publicQuery.input(z.object({ id: z.number().int().positive(), body: z.string().trim().min(1).max(5000), file: fileInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const user = await requireUser(ctx);
      const db = getDb();
      const dispute = await db.query.disputes.findFirst({ where: eq(disputes.id, input.id) });
      if (!dispute) throw new TRPCError({ code: "NOT_FOUND", message: "Dispute not found." });
      const admin = isAdminUser(user);
      if (!admin && dispute.openedByUserId !== user.id && dispute.againstUserId !== user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Not allowed." });
      if (dispute.status === "resolved") throw new TRPCError({ code: "CONFLICT", message: "This dispute is resolved." });
      if (input.file && decodedSize(input.file.dataBase64) > MAX_FILE_BYTES) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Files must be 4 MB or smaller." });
      await db.insert(disputeMessages).values({
        disputeId: dispute.id,
        authorUserId: user.id,
        fromAdmin: admin && dispute.openedByUserId !== user.id && dispute.againstUserId !== user.id,
        body: input.body,
        fileName: input.file?.fileName ?? null,
        mimeType: input.file?.mimeType ?? null,
        fileData: input.file?.dataBase64 ?? null,
      });
      return { ok: true };
    }),

  /* ------------------------------- Admin -------------------------------- */

  adminQueue: publicQuery.query(async ({ ctx }) => {
    await requireAdmin(ctx);
    const db = getDb();
    const [profiles, docs, openDisputes, flaggedMessages] = await Promise.all([
      db.select({ profile: verificationProfiles, email: users.email, name: users.name, company: users.company, role: users.role })
        .from(verificationProfiles).innerJoin(users, eq(verificationProfiles.userId, users.id))
        .orderBy(desc(verificationProfiles.updatedAt)).limit(200),
      db.select({
        id: insuranceDocuments.id, userId: insuranceDocuments.userId, kind: insuranceDocuments.kind, insurer: insuranceDocuments.insurer,
        policyNumber: insuranceDocuments.policyNumber, coverageCents: insuranceDocuments.coverageCents, expiresAt: insuranceDocuments.expiresAt,
        fileName: insuranceDocuments.fileName, mimeType: insuranceDocuments.mimeType, fileSize: insuranceDocuments.fileSize,
        status: insuranceDocuments.status, adminNote: insuranceDocuments.adminNote, createdAt: insuranceDocuments.createdAt,
        company: users.company, name: users.name,
      }).from(insuranceDocuments).innerJoin(users, eq(insuranceDocuments.userId, users.id))
        .orderBy(desc(insuranceDocuments.createdAt)).limit(200),
      db.select({ dispute: disputes, reference: loads.reference }).from(disputes).leftJoin(loads, eq(disputes.loadId, loads.id))
        .where(ne(disputes.status, "resolved")).orderBy(desc(disputes.createdAt)).limit(200),
      db.select({ id: loadMessages.id, loadId: loadMessages.loadId, body: loadMessages.body, createdAt: loadMessages.createdAt, reference: loads.reference })
        .from(loadMessages).innerJoin(loads, eq(loadMessages.loadId, loads.id))
        .where(eq(loadMessages.flagged, true)).orderBy(desc(loadMessages.createdAt)).limit(50),
    ]);
    // Alias check (like DAT's alias search): the same DOT, MC, NSC or FMCSA phone used by more than one account.
    const keyCounts = new Map<string, number[]>();
    for (const { profile } of profiles) {
      for (const [label, value] of [["DOT", profile.dotNumber], ["MC", profile.mcNumber], ["NSC", profile.nscNumber], ["Phone", profile.fmcsaPhone]] as const) {
        if (!value) continue;
        const key = `${label}:${value}`;
        keyCounts.set(key, [...(keyCounts.get(key) ?? []), profile.userId]);
      }
    }
    const aliasFor = (userId: number) => [...keyCounts.entries()].filter(([, ids]) => ids.length > 1 && ids.includes(userId)).map(([key, ids]) => `${key} shared with ${ids.length - 1} other account(s)`);
    return {
      profiles: profiles.map((row) => ({
        ...row,
        aliases: aliasFor(row.profile.userId),
        flags: row.profile.fmcsaCheckedAt ? fmcsaFlags({
          source: "safer", usdot: row.profile.dotNumber, mcNumbers: [], legalName: row.profile.fmcsaLegalName, dbaName: row.profile.fmcsaDbaName,
          entityType: row.profile.fmcsaEntityType, usdotStatus: row.profile.fmcsaUsdotStatus, authorityStatus: row.profile.fmcsaAuthorityStatus,
          outOfServiceDate: row.profile.fmcsaOutOfServiceDate, safetyRating: row.profile.fmcsaSafetyRating, powerUnits: row.profile.fmcsaPowerUnits,
          drivers: row.profile.fmcsaDrivers, phone: row.profile.fmcsaPhone, address: row.profile.fmcsaAddress,
        }, { legalName: row.profile.legalName, partyType: row.profile.partyType, mc: null }) : [],
      })),
      insurance: docs,
      disputes: openDisputes,
      flaggedMessages,
    };
  }),

  adminInsuranceFile: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    await requireAdmin(ctx);
    const doc = await getDb().query.insuranceDocuments.findFirst({ where: eq(insuranceDocuments.id, input.id) });
    if (!doc) throw new TRPCError({ code: "NOT_FOUND", message: "Document not found." });
    return { fileName: doc.fileName, mimeType: doc.mimeType, dataBase64: doc.fileData };
  }),

  adminReviewProfile: publicQuery.input(z.object({ id: z.number().int().positive(), decision: z.enum(["verified", "rejected", "pending"]), note: z.string().trim().max(2000).optional() }))
    .mutation(async ({ ctx, input }) => {
      const admin = await requireAdmin(ctx);
      await getDb().update(verificationProfiles).set({
        status: input.decision,
        adminNote: input.note || null,
        reviewedAt: new Date(),
        reviewedByUserId: admin.id,
      }).where(eq(verificationProfiles.id, input.id));
      return { ok: true };
    }),

  adminReviewInsurance: publicQuery.input(z.object({ id: z.number().int().positive(), decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(2000).optional() }))
    .mutation(async ({ ctx, input }) => {
      await requireAdmin(ctx);
      await getDb().update(insuranceDocuments).set({ status: input.decision, adminNote: input.note || null, reviewedAt: new Date() })
        .where(eq(insuranceDocuments.id, input.id));
      return { ok: true };
    }),

  adminSetDispute: publicQuery.input(z.object({ id: z.number().int().positive(), status: z.enum(["open", "under_review", "resolved"]), resolution: z.string().trim().max(5000).optional() }))
    .mutation(async ({ ctx, input }) => {
      const admin = await requireAdmin(ctx);
      const db = getDb();
      if (input.status === "resolved" && !input.resolution) throw new TRPCError({ code: "BAD_REQUEST", message: "Write the resolution before closing." });
      await db.update(disputes).set({
        status: input.status,
        resolution: input.resolution || null,
        resolvedAt: input.status === "resolved" ? new Date() : null,
      }).where(eq(disputes.id, input.id));
      await db.insert(disputeMessages).values({
        disputeId: input.id,
        authorUserId: admin.id,
        fromAdmin: true,
        body: input.status === "resolved" ? `Resolved: ${input.resolution}` : `Status changed to ${input.status.replace("_", " ")}.${input.resolution ? ` ${input.resolution}` : ""}`,
      });
      return { ok: true };
    }),
});
