import { pgTable, serial, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const deviceTypeEnum = pgEnum("device_type", [
  "firewall", "router", "switch", "access_point", "load_balancer", "ids_ips", "other"
]);

export const deviceProtocolEnum = pgEnum("device_protocol", [
  "ssh", "telnet", "api", "snmp"
]);

export const deviceStatusEnum = pgEnum("device_status", [
  "online", "offline", "unknown"
]);

export const devicesTable = pgTable("devices", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: deviceTypeEnum("type").notNull().default("other"),
  ipAddress: text("ip_address").notNull(),
  port: integer("port").notNull().default(22),
  protocol: deviceProtocolEnum("protocol").notNull().default("ssh"),
  username: text("username"),
  password: text("password"),
  vendor: text("vendor"),
  model: text("model"),
  location: text("location"),
  notes: text("notes"),
  cloudProvider: text("cloud_provider"),
  status: deviceStatusEnum("status").notNull().default("unknown"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceSchema = createInsertSchema(devicesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDevice = z.infer<typeof insertDeviceSchema>;
export type Device = typeof devicesTable.$inferSelect;

export const deviceCommandsTable = pgTable("device_commands", {
  id: serial("id").primaryKey(),
  deviceId: integer("device_id").notNull().references(() => devicesTable.id, { onDelete: "cascade" }),
  command: text("command").notNull(),
  output: text("output").notNull().default(""),
  exitCode: integer("exit_code").notNull().default(0),
  executedBy: text("executed_by"),
  executedAt: timestamp("executed_at").notNull().defaultNow(),
});

export const insertDeviceCommandSchema = createInsertSchema(deviceCommandsTable).omit({ id: true, executedAt: true });
export type InsertDeviceCommand = z.infer<typeof insertDeviceCommandSchema>;
export type DeviceCommand = typeof deviceCommandsTable.$inferSelect;
