import { pgTable, serial, text, integer, timestamp, pgEnum, jsonb, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";
import { devicesTable } from "./devices";

export const workflowStatusEnum = pgEnum("workflow_run_status", [
  "pending", "running", "success", "failed", "cancelled"
]);

export const workflowsTable = pgTable("workflows", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  tags: text("tags").array().notNull().default([]),
  isTemplate: boolean("is_template").notNull().default(false),
  nodes: jsonb("nodes").notNull().default([]),
  edges: jsonb("edges").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workflowRunsTable = pgTable("workflow_runs", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id").notNull().references(() => workflowsTable.id, { onDelete: "cascade" }),
  deviceId: integer("device_id").references(() => devicesTable.id, { onDelete: "set null" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  status: workflowStatusEnum("status").notNull().default("pending"),
  inputParams: jsonb("input_params").notNull().default({}),
  nodeResults: jsonb("node_results").notNull().default([]),
  aiAnalysis: text("ai_analysis"),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type Workflow = typeof workflowsTable.$inferSelect;
export type InsertWorkflow = typeof workflowsTable.$inferInsert;
export type WorkflowRun = typeof workflowRunsTable.$inferSelect;
export type InsertWorkflowRun = typeof workflowRunsTable.$inferInsert;
