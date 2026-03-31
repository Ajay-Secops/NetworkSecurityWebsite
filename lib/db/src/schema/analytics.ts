import { pgTable, serial, text, integer, real, boolean, timestamp, pgEnum, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { devicesTable } from "./devices";

// ─── Device Metrics ───────────────────────────────────────────────────────────

export const metricTypeEnum = pgEnum("metric_type", [
  "cpu", "memory", "bandwidth_in", "bandwidth_out", "latency", "packet_loss", "uptime", "error_rate", "connections", "temperature"
]);

export const deviceMetricsTable = pgTable("device_metrics", {
  id: serial("id").primaryKey(),
  deviceId: integer("device_id").notNull().references(() => devicesTable.id, { onDelete: "cascade" }),
  metricType: metricTypeEnum("metric_type").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull().default(""),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
});

export const insertDeviceMetricSchema = createInsertSchema(deviceMetricsTable).omit({ id: true });
export type InsertDeviceMetric = z.infer<typeof insertDeviceMetricSchema>;
export type DeviceMetric = typeof deviceMetricsTable.$inferSelect;

// ─── Log Forwarders ───────────────────────────────────────────────────────────

export const logForwarderProviderEnum = pgEnum("log_forwarder_provider", [
  "elasticsearch", "splunk", "qradar", "sentinel", "sumo_logic",
  "datadog", "graylog", "logrhythm", "arcsight", "syslog", "http"
]);

export const logForwarderStatusEnum = pgEnum("log_forwarder_status", [
  "active", "error", "disabled", "untested"
]);

export const logForwardersTable = pgTable("log_forwarders", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: logForwarderProviderEnum("provider").notNull().default("elasticsearch"),
  host: text("host").notNull(),
  port: integer("port"),
  protocol: text("protocol").notNull().default("https"),
  apiKey: text("api_key"),
  username: text("username"),
  password: text("password"),
  indexName: text("index_name"),
  sourcetype: text("sourcetype"),
  customHeaders: jsonb("custom_headers"),
  batchSize: integer("batch_size").notNull().default(100),
  enabled: boolean("enabled").notNull().default(true),
  status: logForwarderStatusEnum("status").notNull().default("untested"),
  lastForwardedAt: timestamp("last_forwarded_at"),
  totalForwarded: integer("total_forwarded").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  lastErrorMsg: text("last_error_msg"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertLogForwarderSchema = createInsertSchema(logForwardersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertLogForwarder = z.infer<typeof insertLogForwarderSchema>;
export type LogForwarder = typeof logForwardersTable.$inferSelect;

export const logForwardEventsTable = pgTable("log_forward_events", {
  id: serial("id").primaryKey(),
  forwarderId: integer("forwarder_id").notNull().references(() => logForwardersTable.id, { onDelete: "cascade" }),
  deviceId: integer("device_id").references(() => devicesTable.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull().default("command"),
  severity: text("severity").notNull().default("info"),
  message: text("message").notNull(),
  rawEvent: jsonb("raw_event"),
  success: boolean("success").notNull().default(true),
  error: text("error"),
  responseCode: integer("response_code"),
  sentAt: timestamp("sent_at").notNull().defaultNow(),
});

export type LogForwardEvent = typeof logForwardEventsTable.$inferSelect;

// ─── Reports ──────────────────────────────────────────────────────────────────

export const reportTypeEnum = pgEnum("report_type", [
  "device_summary", "security_events", "command_audit", "dhcp_leases",
  "dns_zones", "network_metrics", "compliance", "full_inventory"
]);

export const reportFormatEnum = pgEnum("report_format", [
  "json", "csv", "html"
]);

export const reportScheduleEnum = pgEnum("report_schedule", [
  "manual", "hourly", "daily", "weekly", "monthly"
]);

export const reportStatusEnum = pgEnum("report_status", [
  "idle", "running", "completed", "failed"
]);

export const reportsTable = pgTable("reports", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: reportTypeEnum("type").notNull().default("device_summary"),
  format: reportFormatEnum("format").notNull().default("json"),
  schedule: reportScheduleEnum("schedule").notNull().default("manual"),
  recipients: text("recipients"),
  sendEmail: boolean("send_email").notNull().default(false),
  createTicket: boolean("create_ticket").notNull().default(false),
  itsmConfigId: integer("itsm_config_id"),
  status: reportStatusEnum("status").notNull().default("idle"),
  lastRunAt: timestamp("last_run_at"),
  nextRunAt: timestamp("next_run_at"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertReportSchema = createInsertSchema(reportsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertReport = z.infer<typeof insertReportSchema>;
export type Report = typeof reportsTable.$inferSelect;

export const reportRunsTable = pgTable("report_runs", {
  id: serial("id").primaryKey(),
  reportId: integer("report_id").notNull().references(() => reportsTable.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
  status: reportStatusEnum("status").notNull().default("running"),
  outputData: jsonb("output_data"),
  rowCount: integer("row_count"),
  emailSent: boolean("email_sent").notNull().default(false),
  ticketCreated: boolean("ticket_created").notNull().default(false),
  ticketId: text("ticket_id"),
  error: text("error"),
});

export type ReportRun = typeof reportRunsTable.$inferSelect;

// ─── SMTP Config (singleton) ──────────────────────────────────────────────────

export const smtpConfigTable = pgTable("smtp_config", {
  id: text("id").primaryKey().default("singleton"),
  host: text("host").notNull().default(""),
  port: integer("port").notNull().default(587),
  secure: boolean("secure").notNull().default(false),
  username: text("username"),
  password: text("password"),
  fromEmail: text("from_email").notNull().default("noc@company.com"),
  fromName: text("from_name").notNull().default("NOC Platform"),
  enabled: boolean("enabled").notNull().default(false),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type SmtpConfig = typeof smtpConfigTable.$inferSelect;

// ─── ITSM Configs ─────────────────────────────────────────────────────────────

export const itsmProviderEnum = pgEnum("itsm_provider", [
  "servicenow", "jira", "pagerduty", "zendesk", "freshservice", "opsgenie", "bmc_remedy"
]);

export const itsmConfigsTable = pgTable("itsm_configs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: itsmProviderEnum("provider").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKey: text("api_key"),
  username: text("username"),
  password: text("password"),
  projectKey: text("project_key"),
  defaultPriority: text("default_priority").notNull().default("medium"),
  enabled: boolean("enabled").notNull().default(true),
  status: text("status").notNull().default("untested"),
  lastTestedAt: timestamp("last_tested_at"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertItsmConfigSchema = createInsertSchema(itsmConfigsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertItsmConfig = z.infer<typeof insertItsmConfigSchema>;
export type ItsmConfig = typeof itsmConfigsTable.$inferSelect;
