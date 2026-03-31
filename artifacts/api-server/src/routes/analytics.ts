import { Router, type IRouter } from "express";
import { db, devicesTable, deviceCommandsTable, deviceMetricsTable } from "@workspace/db";
import { eq, desc, gte, sql, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use("/analytics", requireAuth);

// ─── Overview ─────────────────────────────────────────────────────────────────

router.get("/analytics/overview", async (_req, res) => {
  const [devices, commands, metrics] = await Promise.all([
    db.select().from(devicesTable),
    db.select().from(deviceCommandsTable).orderBy(desc(deviceCommandsTable.executedAt)).limit(500),
    db.select().from(deviceMetricsTable).where(gte(deviceMetricsTable.recordedAt, new Date(Date.now() - 24 * 3600 * 1000))),
  ]);

  const statusCounts = devices.reduce((acc: Record<string, number>, d) => { acc[d.status] = (acc[d.status] ?? 0) + 1; return acc; }, {});
  const typeCounts = devices.reduce((acc: Record<string, number>, d) => { acc[d.type] = (acc[d.type] ?? 0) + 1; return acc; }, {});
  const vendorCounts = devices.reduce((acc: Record<string, number>, d) => { const v = d.vendor ?? "Unknown"; acc[v] = (acc[v] ?? 0) + 1; return acc; }, {});

  const commandsByHour: Record<number, number> = {};
  commands.forEach(c => { const h = new Date(c.executedAt).getHours(); commandsByHour[h] = (commandsByHour[h] ?? 0) + 1; });

  const avgCpu = metrics.filter(m => m.metricType === "cpu").reduce((s, m) => s + m.value, 0) / Math.max(1, metrics.filter(m => m.metricType === "cpu").length);
  const avgMemory = metrics.filter(m => m.metricType === "memory").reduce((s, m) => s + m.value, 0) / Math.max(1, metrics.filter(m => m.metricType === "memory").length);

  res.json({
    devices: { total: devices.length, ...statusCounts },
    typeDist: Object.entries(typeCounts).map(([type, count]) => ({ type, count })),
    vendorDist: Object.entries(vendorCounts).slice(0, 10).map(([vendor, count]) => ({ vendor, count })),
    commandsByHour: Array.from({ length: 24 }, (_, h) => ({ hour: h, count: commandsByHour[h] ?? 0 })),
    totalCommands: commands.length,
    avgCpu: Math.round(avgCpu * 10) / 10,
    avgMemory: Math.round(avgMemory * 10) / 10,
    metricsCount: metrics.length,
  });
});

// ─── Metrics ──────────────────────────────────────────────────────────────────

router.get("/analytics/metrics", async (req, res) => {
  const deviceId = req.query.deviceId ? parseInt(req.query.deviceId as string) : null;
  const metricType = req.query.type as string | null;
  const hours = parseInt(req.query.hours as string) || 24;
  const since = new Date(Date.now() - hours * 3600 * 1000);

  const conditions = [gte(deviceMetricsTable.recordedAt, since)];
  if (deviceId) conditions.push(eq(deviceMetricsTable.deviceId, deviceId));
  if (metricType) conditions.push(eq(deviceMetricsTable.metricType, metricType as any));

  const metrics = await db.select().from(deviceMetricsTable).where(and(...conditions)).orderBy(desc(deviceMetricsTable.recordedAt)).limit(1000);
  res.json(metrics);
});

router.get("/analytics/metrics/devices", async (_req, res) => {
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const devices = await db.select().from(devicesTable);
  const metrics = await db.select().from(deviceMetricsTable).where(gte(deviceMetricsTable.recordedAt, since));

  const result = devices.map(d => {
    const dm = metrics.filter(m => m.deviceId === d.id);
    const latest = (type: string) => dm.filter(m => m.metricType === type).sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
    return {
      id: d.id, name: d.name, type: d.type, status: d.status, ipAddress: d.ipAddress, vendor: d.vendor ?? "—",
      cpu: latest("cpu")?.value ?? null,
      memory: latest("memory")?.value ?? null,
      latency: latest("latency")?.value ?? null,
      bandwidthIn: latest("bandwidth_in")?.value ?? null,
      bandwidthOut: latest("bandwidth_out")?.value ?? null,
    };
  });
  res.json(result);
});

// ─── Record metric ────────────────────────────────────────────────────────────

router.post("/analytics/devices/:id/metrics", async (req, res) => {
  const deviceId = parseInt(req.params.id);
  if (isNaN(deviceId)) { res.status(400).json({ error: "Invalid device ID" }); return; }
  const { metricType, value, unit } = req.body;
  if (!metricType || value == null) { res.status(400).json({ error: "metricType and value required" }); return; }
  const [metric] = await db.insert(deviceMetricsTable).values({ deviceId, metricType, value: parseFloat(value), unit: unit ?? "" }).returning();
  res.status(201).json(metric);
});

// ─── Seed sample data ─────────────────────────────────────────────────────────

router.post("/analytics/seed", async (_req, res) => {
  const devices = await db.select().from(devicesTable);
  if (devices.length === 0) { res.json({ message: "No devices to seed" }); return; }

  const metricTypes: Array<{ type: string; min: number; max: number; unit: string }> = [
    { type: "cpu", min: 5, max: 95, unit: "%" },
    { type: "memory", min: 20, max: 90, unit: "%" },
    { type: "bandwidth_in", min: 10, max: 950, unit: "Mbps" },
    { type: "bandwidth_out", min: 5, max: 500, unit: "Mbps" },
    { type: "latency", min: 1, max: 120, unit: "ms" },
    { type: "packet_loss", min: 0, max: 5, unit: "%" },
    { type: "connections", min: 50, max: 5000, unit: "" },
  ];

  const rows: any[] = [];
  const now = Date.now();
  for (const device of devices) {
    for (let h = 23; h >= 0; h--) {
      for (const m of metricTypes) {
        const r = (min: number, max: number) => min + Math.random() * (max - min);
        rows.push({ deviceId: device.id, metricType: m.type, value: parseFloat(r(m.min, m.max).toFixed(2)), unit: m.unit, recordedAt: new Date(now - h * 3600 * 1000 - Math.random() * 1800 * 1000) });
      }
    }
  }

  await db.insert(deviceMetricsTable).values(rows);
  res.json({ message: `Seeded ${rows.length} metrics for ${devices.length} devices` });
});

export default router;
