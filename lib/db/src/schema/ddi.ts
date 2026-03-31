import { pgTable, serial, text, integer, boolean, timestamp, pgEnum, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// ─── DNS ─────────────────────────────────────────────────────────────────────

export const dnsZoneTypeEnum = pgEnum("dns_zone_type", [
  "primary", "secondary", "stub", "forward"
]);

export const dnsZoneStatusEnum = pgEnum("dns_zone_status", [
  "active", "disabled", "error"
]);

export const dnsRecordTypeEnum = pgEnum("dns_record_type", [
  "A", "AAAA", "CNAME", "MX", "PTR", "TXT", "NS", "SRV", "SOA", "CAA"
]);

export const dnsZonesTable = pgTable("ddi_dns_zones", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: dnsZoneTypeEnum("type").notNull().default("primary"),
  status: dnsZoneStatusEnum("status").notNull().default("active"),
  primaryNs: text("primary_ns"),
  adminEmail: text("admin_email"),
  serial: integer("serial").notNull().default(1),
  refresh: integer("refresh").notNull().default(3600),
  retry: integer("retry").notNull().default(900),
  expire: integer("expire").notNull().default(604800),
  ttl: integer("ttl").notNull().default(300),
  forwardTo: text("forward_to"),
  notes: text("notes"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDnsZoneSchema = createInsertSchema(dnsZonesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDnsZone = z.infer<typeof insertDnsZoneSchema>;
export type DnsZone = typeof dnsZonesTable.$inferSelect;

export const dnsRecordsTable = pgTable("ddi_dns_records", {
  id: serial("id").primaryKey(),
  zoneId: integer("zone_id").notNull().references(() => dnsZonesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: dnsRecordTypeEnum("type").notNull(),
  value: text("value").notNull(),
  ttl: integer("ttl").notNull().default(300),
  priority: integer("priority"),
  weight: integer("weight"),
  port: integer("port"),
  disabled: boolean("disabled").notNull().default(false),
  comment: text("comment"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDnsRecordSchema = createInsertSchema(dnsRecordsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDnsRecord = z.infer<typeof insertDnsRecordSchema>;
export type DnsRecord = typeof dnsRecordsTable.$inferSelect;

// ─── DHCP ────────────────────────────────────────────────────────────────────

export const dhcpScopeStatusEnum = pgEnum("dhcp_scope_status", [
  "active", "disabled", "exhausted"
]);

export const dhcpLeaseTypeEnum = pgEnum("dhcp_lease_type", [
  "dynamic", "reservation"
]);

export const dhcpScopesTable = pgTable("ddi_dhcp_scopes", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  subnet: text("subnet").notNull(),
  subnetMask: text("subnet_mask").notNull(),
  rangeStart: text("range_start").notNull(),
  rangeEnd: text("range_end").notNull(),
  gateway: text("gateway"),
  dnsServers: text("dns_servers"),
  domainName: text("domain_name"),
  leaseTime: integer("lease_time").notNull().default(86400),
  status: dhcpScopeStatusEnum("status").notNull().default("active"),
  description: text("description"),
  options: jsonb("options"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDhcpScopeSchema = createInsertSchema(dhcpScopesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDhcpScope = z.infer<typeof insertDhcpScopeSchema>;
export type DhcpScope = typeof dhcpScopesTable.$inferSelect;

export const dhcpLeasesTable = pgTable("ddi_dhcp_leases", {
  id: serial("id").primaryKey(),
  scopeId: integer("scope_id").notNull().references(() => dhcpScopesTable.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address").notNull(),
  macAddress: text("mac_address").notNull(),
  hostname: text("hostname"),
  type: dhcpLeaseTypeEnum("type").notNull().default("dynamic"),
  description: text("description"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDhcpLeaseSchema = createInsertSchema(dhcpLeasesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDhcpLease = z.infer<typeof insertDhcpLeaseSchema>;
export type DhcpLease = typeof dhcpLeasesTable.$inferSelect;

// ─── IPAM ────────────────────────────────────────────────────────────────────

export const ipBlockStatusEnum = pgEnum("ip_block_status", [
  "active", "reserved", "deprecated"
]);

export const ipSubnetStatusEnum = pgEnum("ip_subnet_status", [
  "active", "reserved", "planning", "deprecated"
]);

export const ipBlocksTable = pgTable("ddi_ip_blocks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  cidr: text("cidr").notNull(),
  description: text("description"),
  location: text("location"),
  rir: text("rir"),
  status: ipBlockStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertIpBlockSchema = createInsertSchema(ipBlocksTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertIpBlock = z.infer<typeof insertIpBlockSchema>;
export type IpBlock = typeof ipBlocksTable.$inferSelect;

export const ipSubnetsTable = pgTable("ddi_ip_subnets", {
  id: serial("id").primaryKey(),
  blockId: integer("block_id").references(() => ipBlocksTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  cidr: text("cidr").notNull(),
  gateway: text("gateway"),
  vlan: integer("vlan"),
  site: text("site"),
  role: text("role"),
  description: text("description"),
  status: ipSubnetStatusEnum("status").notNull().default("active"),
  usedIps: integer("used_ips").notNull().default(0),
  totalIps: integer("total_ips").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertIpSubnetSchema = createInsertSchema(ipSubnetsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertIpSubnet = z.infer<typeof insertIpSubnetSchema>;
export type IpSubnet = typeof ipSubnetsTable.$inferSelect;

// ─── DDI API Integrations ────────────────────────────────────────────────────

export const ddiApiProviderEnum = pgEnum("ddi_api_provider", [
  "infoblox", "phpipam", "powerdns", "bluecat", "netbox", "generic"
]);

export const ddiApiStatusEnum = pgEnum("ddi_api_status", [
  "connected", "disconnected", "error", "untested"
]);

export const ddiApiConfigsTable = pgTable("ddi_api_configs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: ddiApiProviderEnum("provider").notNull().default("generic"),
  baseUrl: text("base_url").notNull(),
  apiKey: text("api_key"),
  username: text("username"),
  password: text("password"),
  version: text("version"),
  verifySsl: boolean("verify_ssl").notNull().default(true),
  enabled: boolean("enabled").notNull().default(true),
  status: ddiApiStatusEnum("status").notNull().default("untested"),
  lastTestedAt: timestamp("last_tested_at"),
  lastErrorMsg: text("last_error_msg"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDdiApiConfigSchema = createInsertSchema(ddiApiConfigsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDdiApiConfig = z.infer<typeof insertDdiApiConfigSchema>;
export type DdiApiConfig = typeof ddiApiConfigsTable.$inferSelect;

export const ddiApiLogsTable = pgTable("ddi_api_logs", {
  id: serial("id").primaryKey(),
  configId: integer("config_id").notNull().references(() => ddiApiConfigsTable.id, { onDelete: "cascade" }),
  method: text("method").notNull(),
  endpoint: text("endpoint").notNull(),
  statusCode: integer("status_code"),
  responseTimeMs: integer("response_time_ms"),
  requestBody: text("request_body"),
  responseBody: text("response_body"),
  error: text("error"),
  executedBy: text("executed_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type DdiApiLog = typeof ddiApiLogsTable.$inferSelect;
