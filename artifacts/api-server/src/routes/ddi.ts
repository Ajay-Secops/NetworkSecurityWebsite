import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  dnsZonesTable, dnsRecordsTable, dhcpScopesTable, dhcpLeasesTable,
  ipBlocksTable, ipSubnetsTable,
  insertDnsZoneSchema, insertDnsRecordSchema,
  insertDhcpScopeSchema, insertDhcpLeaseSchema,
  insertIpBlockSchema, insertIpSubnetSchema,
  type DnsZone, type DnsRecord, type DhcpScope, type DhcpLease,
  type IpBlock, type IpSubnet,
} from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use("/ddi", requireAuth);

// ─── DNS Zones ───────────────────────────────────────────────────────────────

router.get("/ddi/dns/zones", async (req, res) => {
  const zones = await db.select().from(dnsZonesTable).orderBy(desc(dnsZonesTable.createdAt));
  res.json(zones);
});

router.post("/ddi/dns/zones", async (req, res) => {
  const parsed = insertDnsZoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [zone] = await db.insert(dnsZonesTable).values({
    ...parsed.data,
    createdBy: req.user?.id ?? null,
  }).returning();
  res.status(201).json(zone);
});

router.get("/ddi/dns/zones/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [zone] = await db.select().from(dnsZonesTable).where(eq(dnsZonesTable.id, id));
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }
  const records = await db.select().from(dnsRecordsTable).where(eq(dnsRecordsTable.zoneId, id)).orderBy(dnsRecordsTable.type, dnsRecordsTable.name);
  res.json({ ...zone, records });
});

router.put("/ddi/dns/zones/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertDnsZoneSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [zone] = await db.update(dnsZonesTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(dnsZonesTable.id, id)).returning();
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }
  res.json(zone);
});

router.delete("/ddi/dns/zones/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(dnsZonesTable).where(eq(dnsZonesTable.id, id));
  res.status(204).send();
});

// ─── DNS Records ─────────────────────────────────────────────────────────────

router.get("/ddi/dns/zones/:zoneId/records", async (req, res) => {
  const zoneId = parseInt(req.params.zoneId);
  if (isNaN(zoneId)) { res.status(400).json({ error: "Invalid zone ID" }); return; }
  const records = await db.select().from(dnsRecordsTable).where(eq(dnsRecordsTable.zoneId, zoneId)).orderBy(dnsRecordsTable.type, dnsRecordsTable.name);
  res.json(records);
});

router.post("/ddi/dns/zones/:zoneId/records", async (req, res) => {
  const zoneId = parseInt(req.params.zoneId);
  if (isNaN(zoneId)) { res.status(400).json({ error: "Invalid zone ID" }); return; }
  const parsed = insertDnsRecordSchema.safeParse({ ...req.body, zoneId });
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [record] = await db.insert(dnsRecordsTable).values(parsed.data).returning();
  res.status(201).json(record);
});

router.put("/ddi/dns/records/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertDnsRecordSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [record] = await db.update(dnsRecordsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(dnsRecordsTable.id, id)).returning();
  if (!record) { res.status(404).json({ error: "Record not found" }); return; }
  res.json(record);
});

router.delete("/ddi/dns/records/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(dnsRecordsTable).where(eq(dnsRecordsTable.id, id));
  res.status(204).send();
});

// ─── DHCP Scopes ─────────────────────────────────────────────────────────────

router.get("/ddi/dhcp/scopes", async (req, res) => {
  const scopes = await db.select().from(dhcpScopesTable).orderBy(desc(dhcpScopesTable.createdAt));
  const result = await Promise.all(scopes.map(async (scope) => {
    const leases = await db.select().from(dhcpLeasesTable).where(eq(dhcpLeasesTable.scopeId, scope.id));
    return { ...scope, leaseCount: leases.length };
  }));
  res.json(result);
});

router.post("/ddi/dhcp/scopes", async (req, res) => {
  const parsed = insertDhcpScopeSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [scope] = await db.insert(dhcpScopesTable).values(parsed.data).returning();
  res.status(201).json(scope);
});

router.get("/ddi/dhcp/scopes/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [scope] = await db.select().from(dhcpScopesTable).where(eq(dhcpScopesTable.id, id));
  if (!scope) { res.status(404).json({ error: "Scope not found" }); return; }
  const leases = await db.select().from(dhcpLeasesTable).where(eq(dhcpLeasesTable.scopeId, id)).orderBy(dhcpLeasesTable.ipAddress);
  res.json({ ...scope, leases });
});

router.put("/ddi/dhcp/scopes/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertDhcpScopeSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [scope] = await db.update(dhcpScopesTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(dhcpScopesTable.id, id)).returning();
  if (!scope) { res.status(404).json({ error: "Scope not found" }); return; }
  res.json(scope);
});

router.delete("/ddi/dhcp/scopes/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(dhcpScopesTable).where(eq(dhcpScopesTable.id, id));
  res.status(204).send();
});

// ─── DHCP Leases ─────────────────────────────────────────────────────────────

router.get("/ddi/dhcp/scopes/:scopeId/leases", async (req, res) => {
  const scopeId = parseInt(req.params.scopeId);
  if (isNaN(scopeId)) { res.status(400).json({ error: "Invalid scope ID" }); return; }
  const leases = await db.select().from(dhcpLeasesTable).where(eq(dhcpLeasesTable.scopeId, scopeId)).orderBy(dhcpLeasesTable.ipAddress);
  res.json(leases);
});

router.post("/ddi/dhcp/scopes/:scopeId/leases", async (req, res) => {
  const scopeId = parseInt(req.params.scopeId);
  if (isNaN(scopeId)) { res.status(400).json({ error: "Invalid scope ID" }); return; }
  const parsed = insertDhcpLeaseSchema.safeParse({ ...req.body, scopeId });
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [lease] = await db.insert(dhcpLeasesTable).values(parsed.data).returning();
  res.status(201).json(lease);
});

router.put("/ddi/dhcp/leases/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertDhcpLeaseSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [lease] = await db.update(dhcpLeasesTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(dhcpLeasesTable.id, id)).returning();
  if (!lease) { res.status(404).json({ error: "Lease not found" }); return; }
  res.json(lease);
});

router.delete("/ddi/dhcp/leases/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(dhcpLeasesTable).where(eq(dhcpLeasesTable.id, id));
  res.status(204).send();
});

// ─── IP Blocks ───────────────────────────────────────────────────────────────

router.get("/ddi/ipam/blocks", async (req, res) => {
  const blocks = await db.select().from(ipBlocksTable).orderBy(ipBlocksTable.cidr);
  const result = await Promise.all(blocks.map(async (block) => {
    const subnets = await db.select().from(ipSubnetsTable).where(eq(ipSubnetsTable.blockId, block.id));
    return { ...block, subnetCount: subnets.length };
  }));
  res.json(result);
});

router.post("/ddi/ipam/blocks", async (req, res) => {
  const parsed = insertIpBlockSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [block] = await db.insert(ipBlocksTable).values(parsed.data).returning();
  res.status(201).json(block);
});

router.put("/ddi/ipam/blocks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertIpBlockSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [block] = await db.update(ipBlocksTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(ipBlocksTable.id, id)).returning();
  if (!block) { res.status(404).json({ error: "Block not found" }); return; }
  res.json(block);
});

router.delete("/ddi/ipam/blocks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(ipBlocksTable).where(eq(ipBlocksTable.id, id));
  res.status(204).send();
});

// ─── IP Subnets ──────────────────────────────────────────────────────────────

router.get("/ddi/ipam/subnets", async (req, res) => {
  const blockId = req.query.blockId ? parseInt(req.query.blockId as string) : null;
  const query = db.select().from(ipSubnetsTable);
  const subnets = blockId
    ? await query.where(eq(ipSubnetsTable.blockId, blockId)).orderBy(ipSubnetsTable.cidr)
    : await query.orderBy(ipSubnetsTable.cidr);
  res.json(subnets);
});

router.post("/ddi/ipam/subnets", async (req, res) => {
  const parsed = insertIpSubnetSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const cidrParts = parsed.data.cidr.split("/");
  const prefix = parseInt(cidrParts[1] ?? "24");
  const totalIps = Math.pow(2, 32 - prefix) - 2;
  const [subnet] = await db.insert(ipSubnetsTable).values({ ...parsed.data, totalIps: Math.max(0, totalIps) }).returning();
  res.status(201).json(subnet);
});

router.put("/ddi/ipam/subnets/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertIpSubnetSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const updates: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
  if (parsed.data.cidr) {
    const cidrParts = parsed.data.cidr.split("/");
    const prefix = parseInt(cidrParts[1] ?? "24");
    updates.totalIps = Math.max(0, Math.pow(2, 32 - prefix) - 2);
  }
  const [subnet] = await db.update(ipSubnetsTable).set(updates).where(eq(ipSubnetsTable.id, id)).returning();
  if (!subnet) { res.status(404).json({ error: "Subnet not found" }); return; }
  res.json(subnet);
});

router.delete("/ddi/ipam/subnets/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(ipSubnetsTable).where(eq(ipSubnetsTable.id, id));
  res.status(204).send();
});

// ─── Summary stats ───────────────────────────────────────────────────────────

router.get("/ddi/stats", async (_req, res) => {
  const [zones, records, scopes, leases, blocks, subnets] = await Promise.all([
    db.select().from(dnsZonesTable),
    db.select().from(dnsRecordsTable),
    db.select().from(dhcpScopesTable),
    db.select().from(dhcpLeasesTable),
    db.select().from(ipBlocksTable),
    db.select().from(ipSubnetsTable),
  ]);
  const totalIps = subnets.reduce((s, n) => s + n.totalIps, 0);
  const usedIps = subnets.reduce((s, n) => s + n.usedIps, 0);
  res.json({
    dns: { zones: zones.length, records: records.length },
    dhcp: { scopes: scopes.length, leases: leases.length },
    ipam: { blocks: blocks.length, subnets: subnets.length, totalIps, usedIps },
  });
});

export default router;
