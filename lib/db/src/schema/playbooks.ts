import { pgTable, serial, text, integer, timestamp, pgEnum, jsonb } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";
import { devicesTable } from "./devices";

export const playbookStatusEnum = pgEnum("playbook_run_status", [
  "pending", "running", "success", "failed"
]);

export const playbooksTable = pgTable("playbooks", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  commands: jsonb("commands").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const playbookRunsTable = pgTable("playbook_runs", {
  id: serial("id").primaryKey(),
  playbookId: integer("playbook_id").notNull().references(() => playbooksTable.id, { onDelete: "cascade" }),
  deviceId: integer("device_id").references(() => devicesTable.id, { onDelete: "set null" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  status: playbookStatusEnum("status").notNull().default("pending"),
  results: jsonb("results").notNull().default([]),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type Playbook = typeof playbooksTable.$inferSelect;
export type InsertPlaybook = typeof playbooksTable.$inferInsert;
export type PlaybookRun = typeof playbookRunsTable.$inferSelect;
export type InsertPlaybookRun = typeof playbookRunsTable.$inferInsert;
