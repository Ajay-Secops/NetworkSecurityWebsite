import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessionsTable = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const usersTable = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role", { enum: ["admin", "operator", "viewer"] }).notNull().default("operator"),
  authSource: varchar("auth_source", { enum: ["replit", "ad"] }).notNull().default("replit"),
  adUserId: varchar("ad_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const adConfigTable = pgTable("ad_config", {
  id: varchar("id").primaryKey().default("singleton"),
  server: varchar("server").notNull().default(""),
  port: varchar("port").notNull().default("389"),
  baseDn: varchar("base_dn").notNull().default(""),
  bindDn: varchar("bind_dn").notNull().default(""),
  bindPassword: varchar("bind_password").notNull().default(""),
  useTls: varchar("use_tls").notNull().default("false"),
  enabled: varchar("enabled").notNull().default("false"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UpsertUser = typeof usersTable.$inferInsert;
export type User = typeof usersTable.$inferSelect;
