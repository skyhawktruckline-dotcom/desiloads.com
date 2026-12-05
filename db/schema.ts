import {
  bigint,
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export const localAccounts = mysqlTable(
  "local_accounts",
  {
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull().unique(),
    email: varchar("email", { length: 320 }).notNull().unique(),
    passwordHash: text("passwordHash").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
);

export const authSessions = mysqlTable(
  "auth_sessions",
  {
    tokenHash: varchar("tokenHash", { length: 64 }).primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("auth_sessions_user_idx").on(table.userId),
    expiryIdx: index("auth_sessions_expiry_idx").on(table.expiresAt),
  }),
);

export const loads = mysqlTable(
  "loads",
  {
    id: serial("id").primaryKey(),
    reference: varchar("reference", { length: 32 }).notNull().unique(),
    postedByUserId: bigint("postedByUserId", { mode: "number", unsigned: true }),
    originCity: varchar("originCity", { length: 100 }).notNull(),
    originRegion: varchar("originRegion", { length: 40 }).notNull(),
    originCountry: mysqlEnum("originCountry", ["US", "CA"]).notNull(),
    destinationCity: varchar("destinationCity", { length: 100 }).notNull(),
    destinationRegion: varchar("destinationRegion", { length: 40 }).notNull(),
    destinationCountry: mysqlEnum("destinationCountry", ["US", "CA"]).notNull(),
    equipment: mysqlEnum("equipment", ["Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Box Truck"]).notNull(),
    loadType: mysqlEnum("loadType", ["Full", "Partial"]).default("Full").notNull(),
    weightLbs: int("weightLbs").notNull(),
    rateCents: int("rateCents").notNull(),
    currency: mysqlEnum("currency", ["USD", "CAD"]).notNull(),
    distanceMiles: int("distanceMiles").notNull(),
    deadheadMiles: int("deadheadMiles").default(0).notNull(),
    pickupAt: timestamp("pickupAt").notNull(),
    deliveryAt: timestamp("deliveryAt").notNull(),
    commodity: varchar("commodity", { length: 160 }).notNull(),
    brokerCompany: varchar("brokerCompany", { length: 160 }).notNull(),
    brokerVerified: boolean("brokerVerified").default(false).notNull(),
    brokerCreditScore: int("brokerCreditScore"),
    brokerDaysToPay: int("brokerDaysToPay"),
    quickPay: boolean("quickPay").default(false).notNull(),
    borderRequirement: varchar("borderRequirement", { length: 160 }),
    requirements: text("requirements"),
    status: mysqlEnum("status", ["open", "booked", "closed"]).default("open").notNull(),
    isSample: boolean("isSample").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("loads_status_idx").on(table.status),
    originIdx: index("loads_origin_idx").on(table.originCity, table.originRegion),
    destinationIdx: index("loads_destination_idx").on(table.destinationCity, table.destinationRegion),
  }),
);

export const bookings = mysqlTable("bookings", {
  id: serial("id").primaryKey(),
  loadId: bigint("loadId", { mode: "number", unsigned: true }).notNull(),
  carrierUserId: bigint("carrierUserId", { mode: "number", unsigned: true }).notNull(),
  status: mysqlEnum("status", ["confirmed", "cancelled"]).default("confirmed").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const savedSearches = mysqlTable("saved_searches", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  origin: varchar("origin", { length: 120 }),
  destination: varchar("destination", { length: 120 }),
  equipment: varchar("equipment", { length: 40 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const launchSignups = mysqlTable("launch_signups", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  company: varchar("company", { length: 160 }),
  accountType: mysqlEnum("accountType", ["carrier", "broker", "fleet"]).notNull(),
  plan: varchar("plan", { length: 60 }).notNull(),
  currency: mysqlEnum("currency", ["USD", "CAD"]).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const subscriptions = mysqlTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull().unique(),
  plan: mysqlEnum("plan", ["carrier", "broker"]).notNull(),
  currency: mysqlEnum("currency", ["USD", "CAD"]).notNull(),
  status: varchar("status", { length: 40 }).notNull(),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }).notNull().unique(),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }).notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull().$onUpdate(() => new Date()),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Load = typeof loads.$inferSelect;
export type InsertLoad = typeof loads.$inferInsert;
export type Booking = typeof bookings.$inferSelect;
export type SavedSearch = typeof savedSearches.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertSubscription = typeof subscriptions.$inferInsert;
