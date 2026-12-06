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
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: text("passwordHash").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  company: varchar("company", { length: 180 }),
  role: mysqlEnum("role", ["carrier", "broker"]).notNull().default("carrier"),
  phone: varchar("phone", { length: 20 }),
  phoneVerifiedAt: timestamp("phoneVerifiedAt"),
  launchStartedAt: timestamp("launchStartedAt"),
  launchEndsAt: timestamp("launchEndsAt"),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  idIdx: index("users_id_fk_idx").on(table.id),
}));

export const sessions = mysqlTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({ userIdx: index("sessions_user_idx").on(table.userId) }),
);

export const passwordResetTokens = mysqlTable(
  "passwordResetTokens",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expiresAt").notNull(),
    usedAt: timestamp("usedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("password_reset_tokens_user_idx").on(table.userId),
    expiryIdx: index("password_reset_tokens_expiry_idx").on(table.expiresAt),
  }),
);

export const loads = mysqlTable(
  "loads",
  {
    id: serial("id").primaryKey(),
    reference: varchar("reference", { length: 32 }).notNull().unique(),
    postedByUserId: bigint("postedByUserId", { mode: "number", unsigned: true })
      .references(() => users.id, { onDelete: "set null" }),
    originCity: varchar("originCity", { length: 120 }).notNull(),
    originRegion: varchar("originRegion", { length: 40 }).notNull(),
    originCountry: mysqlEnum("originCountry", ["US", "CA"]).notNull(),
    destinationCity: varchar("destinationCity", { length: 120 }).notNull(),
    destinationRegion: varchar("destinationRegion", { length: 40 }).notNull(),
    destinationCountry: mysqlEnum("destinationCountry", ["US", "CA"]).notNull(),
    equipment: mysqlEnum("equipment", ["Dry Van", "Reefer", "Flatbed", "Step Deck", "Power Only", "Box Truck"]).notNull(),
    loadType: mysqlEnum("loadType", ["Full", "Partial"]).notNull().default("Full"),
    weightLbs: int("weightLbs").notNull(),
    rateCents: int("rateCents").notNull(),
    currency: mysqlEnum("currency", ["USD", "CAD"]).notNull().default("USD"),
    distanceMiles: int("distanceMiles").notNull(),
    deadheadMiles: int("deadheadMiles").notNull().default(0),
    pickupAt: timestamp("pickupAt").notNull(),
    deliveryAt: timestamp("deliveryAt").notNull(),
    commodity: varchar("commodity", { length: 220 }).notNull(),
    brokerCompany: varchar("brokerCompany", { length: 180 }).notNull(),
    brokerVerified: boolean("brokerVerified").notNull().default(false),
    brokerCreditScore: int("brokerCreditScore"),
    brokerDaysToPay: int("brokerDaysToPay"),
    quickPay: boolean("quickPay").notNull().default(false),
    borderRequirement: text("borderRequirement"),
    requirements: text("requirements"),
    status: mysqlEnum("status", ["open", "booked", "closed"]).notNull().default("open"),
    isSample: boolean("isSample").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    idIdx: index("loads_id_fk_idx").on(table.id),
    statusIdx: index("loads_status_idx").on(table.status),
    posterIdx: index("loads_poster_idx").on(table.postedByUserId),
    routeIdx: index("loads_route_idx").on(table.originCity, table.destinationCity),
  }),
);

export const savedSearches = mysqlTable("savedSearches", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 160 }).notNull(),
  origin: varchar("origin", { length: 120 }),
  destination: varchar("destination", { length: 120 }),
  equipment: varchar("equipment", { length: 40 }),
  market: mysqlEnum("market", ["all", "us", "ca", "cross-border"]).notNull().default("all"),
  quickPayOnly: boolean("quickPayOnly").notNull().default(false),
  maxDeadhead: int("maxDeadhead").notNull().default(250),
  sort: mysqlEnum("sort", ["newest", "rate", "rpm", "deadhead"]).notNull().default("newest"),
  alertsEnabled: boolean("alertsEnabled").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("saved_searches_user_idx").on(table.userId),
}));

export const bookings = mysqlTable("bookings", {
  id: serial("id").primaryKey(),
  loadId: bigint("loadId", { mode: "number", unsigned: true })
    .notNull()
    .unique()
    .references(() => loads.id, { onDelete: "cascade" }),
  userId: bigint("userId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: mysqlEnum("status", ["confirmed", "cancelled"]).notNull().default("confirmed"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  loadIdx: index("bookings_load_idx").on(table.loadId),
  userIdx: index("bookings_user_idx").on(table.userId),
}));

export const subscriptions = mysqlTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true })
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }).notNull(),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }).notNull().unique(),
  plan: mysqlEnum("plan", ["carrier", "broker"]).notNull(),
  currency: mysqlEnum("currency", ["USD", "CAD"]).notNull().default("USD"),
  status: varchar("status", { length: 50 }).notNull(),
  currentPeriodEnd: timestamp("currentPeriodEnd"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("subscriptions_user_idx").on(table.userId),
}));

export const notificationPreferences = mysqlTable("notificationPreferences", {
  userId: bigint("userId", { mode: "number", unsigned: true })
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  emailEnabled: boolean("emailEnabled").notNull().default(true),
  smsEnabled: boolean("smsEnabled").notNull().default(false),
  smsConsentAt: timestamp("smsConsentAt"),
  smsOptedOutAt: timestamp("smsOptedOutAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const phoneVerifications = mysqlTable("phoneVerifications", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true })
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: varchar("phone", { length: 20 }).notNull(),
  codeHash: varchar("codeHash", { length: 64 }).notNull(),
  attempts: int("attempts").notNull().default(0),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const notifications = mysqlTable("notifications", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  loadId: bigint("loadId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => loads.id, { onDelete: "cascade" }),
  savedSearchId: bigint("savedSearchId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => savedSearches.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  matchUnique: uniqueIndex("notifications_match_unique").on(table.userId, table.savedSearchId, table.loadId),
  userCreatedIdx: index("notifications_user_created_idx").on(table.userId, table.createdAt),
}));

export const notificationDeliveries = mysqlTable("notificationDeliveries", {
  id: serial("id").primaryKey(),
  notificationId: bigint("notificationId", { mode: "number", unsigned: true })
    .notNull()
    .references(() => notifications.id, { onDelete: "cascade" }),
  channel: mysqlEnum("channel", ["email", "sms"]).notNull(),
  destinationMask: varchar("destinationMask", { length: 100 }).notNull(),
  provider: varchar("provider", { length: 40 }),
  providerMessageId: varchar("providerMessageId", { length: 255 }),
  status: mysqlEnum("status", ["queued", "sent", "failed", "skipped"]).notNull().default("queued"),
  attempts: int("attempts").notNull().default(0),
  errorMessage: varchar("errorMessage", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  sentAt: timestamp("sentAt"),
}, (table) => ({
  channelUnique: uniqueIndex("notification_deliveries_channel_unique").on(table.notificationId, table.channel),
  statusIdx: index("notification_deliveries_status_idx").on(table.status, table.createdAt),
}));

export type User = typeof users.$inferSelect;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type Load = typeof loads.$inferSelect;
export type SavedSearch = typeof savedSearches.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type NotificationPreferences = typeof notificationPreferences.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
