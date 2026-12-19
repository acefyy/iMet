import { boolean, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { BadgeColor } from "@/lib/domain/person";

export const user = pgTable("user", {
  id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false), image: text("image"),
  username: text("username").unique(), displayUsername: text("display_username"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const session = pgTable("session", {
  id: text("id").primaryKey(), token: text("token").notNull().unique(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"), userAgent: text("user_agent"), userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (t) => [index("session_user_idx").on(t.userId)]);
export const account = pgTable("account", {
  id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }), refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }), scope: text("scope"), password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("account_user_idx").on(t.userId), unique("account_provider_unique").on(t.providerId, t.accountId)]);
export const verification = pgTable("verification", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
// Better Auth counts milliseconds, while the existing rate_limit table stores timestamptz.
const rateLimitTime = customType<{ data: number; driverData: string }>({
  dataType: () => "timestamp with time zone",
  toDriver: (milliseconds) => new Date(milliseconds).toISOString(),
  fromDriver: (value) => new Date(value).getTime(),
});
export const rateLimit = pgTable("rate_limit", { id: text("id").primaryKey(), key: text("key").notNull().unique(), count: integer("count").notNull(), lastRequest: rateLimitTime("last_request").notNull() });
export const people = pgTable("person", {
  id: uuid("id").primaryKey(), ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(), role: text("role").notNull().default(""), organization: text("organization").notNull().default(""), city: text("city").notNull().default(""), phone: text("phone"),
  color: text("color").$type<BadgeColor>().notNull().default("butter"), favorite: boolean("favorite").notNull().default(false), tags: jsonb("tags").$type<string[]>().notNull().default([]), imageKey: text("image_key"),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("person_owner_id_unique").on(t.ownerId, t.id), index("person_owner_saved_idx").on(t.ownerId, t.savedAt), index("person_owner_phone_idx").on(t.ownerId, t.phone)]);
export const memories = pgTable("memory", {
  id: uuid("id").primaryKey(), ownerId: text("owner_id").notNull(), personId: uuid("person_id").notNull(), note: text("note").notNull().default(""), place: text("place").notNull().default(""), metOn: text("met_on"), introducedBy: text("introduced_by").notNull().default(""), introducedById: uuid("introduced_by_id"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [foreignKey({ columns: [t.ownerId, t.personId], foreignColumns: [people.ownerId, people.id], name: "memory_person_owner_fk" }).onDelete("cascade"), foreignKey({ columns: [t.ownerId, t.introducedById], foreignColumns: [people.ownerId, people.id], name: "memory_introducer_owner_fk" }), index("memory_owner_person_idx").on(t.ownerId, t.personId)]);
export const recovery = pgTable("recovery", { userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }), codeHash: text("code_hash").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow() });
export const usage = pgTable("usage", { key: text("key").notNull(), bucket: text("bucket").notNull(), count: integer("count").notNull().default(0) }, (t) => [primaryKey({ columns: [t.key, t.bucket] })]);
export const requests = pgTable("creation_request", { ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }), key: uuid("key").notNull(), personId: uuid("person_id").notNull(), payloadHash: text("payload_hash").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow() }, (t) => [primaryKey({ columns: [t.ownerId, t.key] })]);
export const preferences = pgTable("preference", { ownerId: text("owner_id").primaryKey().references(() => user.id, { onDelete: "cascade" }), appearance: text("appearance").notNull().default("system"), pauseMotion: boolean("pause_motion").notNull().default(false),
  verificationNotices: boolean("verification_notices").notNull().default(false),
  resetNotices: boolean("reset_notices").notNull().default(false),
  resetLinks: boolean("reset_links").notNull().default(true),
});
export const imageCleanup = pgTable("image_cleanup", { key: text("key").primaryKey(), attempts: integer("attempts").notNull().default(0), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow() });
