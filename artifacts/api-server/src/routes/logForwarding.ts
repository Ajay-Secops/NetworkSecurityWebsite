import { Router, type IRouter } from "express";
import { db, devicesTable, logForwardersTable, logForwardEventsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { insertLogForwarderSchema } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use("/log-forwarders", requireAuth);

// ─── Build auth headers per provider ─────────────────────────────────────────

function buildHeaders(fwd: any): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json" };
  switch (fwd.provider) {
    case "elasticsearch":
      if (fwd.apiKey) h["Authorization"] = `ApiKey ${fwd.apiKey}`;
      else if (fwd.username && fwd.password) h["Authorization"] = `Basic ${Buffer.from(`${fwd.username}:${fwd.password}`).toString("base64")}`;
      break;
    case "splunk":
      if (fwd.apiKey) h["Authorization"] = `Splunk ${fwd.apiKey}`;
      break;
    case "datadog":
      if (fwd.apiKey) { h["DD-API-KEY"] = fwd.apiKey; h["Content-Type"] = "application/json"; }
      break;
    case "sumo_logic":
      if (fwd.apiKey) { h["X-Sumo-Category"] = fwd.sourcetype ?? "noc-platform"; h["X-Sumo-Name"] = "NOC Agent"; }
      break;
    case "graylog":
      if (fwd.username && fwd.password) h["Authorization"] = `Basic ${Buffer.from(`${fwd.username}:${fwd.password}`).toString("base64")}`;
      break;
    case "sentinel":
      if (fwd.apiKey) h["Authorization"] = `Bearer ${fwd.apiKey}`;
      break;
    case "http":
    default:
      if (fwd.apiKey) h["Authorization"] = `Bearer ${fwd.apiKey}`;
      break;
  }
  if (fwd.customHeaders && typeof fwd.customHeaders === "object") {
    Object.assign(h, fwd.customHeaders);
  }
  return h;
}

function buildUrl(fwd: any, path = ""): string {
  const protocol = fwd.protocol ?? "https";
  const port = fwd.port ? `:${fwd.port}` : "";
  const base = `${protocol}://${fwd.host}${port}`;
  switch (fwd.provider) {
    case "elasticsearch": return `${base}/${fwd.indexName ?? "noc-logs"}/_doc${path}`;
    case "splunk": return `${base}/services/collector/event`;
    case "datadog": return "https://http-intake.logs.datadoghq.com/api/v2/logs";
    case "sumo_logic": return `${base}`;
    case "graylog": return `${base}/api/system/inputs${path}`;
    default: return `${base}${path}`;
  }
}

function buildPayload(fwd: any, event: { message: string; deviceName?: string; severity?: string; eventType?: string; data?: unknown }) {
  const ts = new Date().toISOString();
  switch (fwd.provider) {
    case "splunk":
      return JSON.stringify({ time: Date.now() / 1000, host: event.deviceName ?? "noc-platform", source: "noc-agent", sourcetype: fwd.sourcetype ?? "_json", index: fwd.indexName ?? "main", event: { message: event.message, severity: event.severity, type: event.eventType, ...((event.data as object) ?? {}) } });
    case "datadog":
      return JSON.stringify([{ ddsource: "noc-platform", ddtags: `env:production,type:${event.eventType ?? "log"}`, hostname: event.deviceName ?? "noc-agent", message: event.message, status: event.severity ?? "info", service: "noc-dashboard", timestamp: ts }]);
    case "graylog":
      return JSON.stringify({ version: "1.1", host: event.deviceName ?? "noc-platform", short_message: event.message, timestamp: Date.now() / 1000, level: event.severity === "critical" ? 2 : event.severity === "error" ? 3 : event.severity === "warning" ? 4 : 6, _event_type: event.eventType, _data: event.data });
    case "elasticsearch":
    default:
      return JSON.stringify({ "@timestamp": ts, host: { name: event.deviceName ?? "noc-platform" }, message: event.message, log: { level: event.severity ?? "info" }, event: { type: event.eventType ?? "log", dataset: "noc.agent" }, noc: event.data ?? {} });
  }
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

router.get("/log-forwarders", async (_req, res) => {
  const fwds = await db.select().from(logForwardersTable).orderBy(desc(logForwardersTable.createdAt));
  res.json(fwds.map(f => ({ ...f, apiKey: f.apiKey ? "••••••••" : null, password: f.password ? "••••••••" : null })));
});

router.post("/log-forwarders", async (req, res) => {
  const parsed = insertLogForwarderSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [fwd] = await db.insert(logForwardersTable).values(parsed.data).returning();
  res.status(201).json({ ...fwd, apiKey: fwd.apiKey ? "••••••••" : null, password: fwd.password ? "••••••••" : null });
});

router.put("/log-forwarders/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertLogForwarderSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [fwd] = await db.update(logForwardersTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(logForwardersTable.id, id)).returning();
  if (!fwd) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ ...fwd, apiKey: fwd.apiKey ? "••••••••" : null, password: fwd.password ? "••••••••" : null });
});

router.delete("/log-forwarders/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(logForwardersTable).where(eq(logForwardersTable.id, id));
  res.status(204).send();
});

// ─── Test connection ──────────────────────────────────────────────────────────

router.post("/log-forwarders/:id/test", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [fwd] = await db.select().from(logForwardersTable).where(eq(logForwardersTable.id, id));
  if (!fwd) { res.status(404).json({ error: "Not found" }); return; }

  const testEvent = { message: "NOC Platform connectivity test", deviceName: "noc-agent", severity: "info", eventType: "test", data: { source: "noc-platform", test: true } };
  const url = buildUrl(fwd);
  const headers = buildHeaders(fwd);
  const body = buildPayload(fwd, testEvent);
  const start = Date.now();
  try {
    const r = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(8000) });
    const responseTimeMs = Date.now() - start;
    const respText = await r.text().catch(() => "");
    const success = r.status < 400;
    const errMsg = success ? null : `HTTP ${r.status}: ${r.statusText}`;
    await db.update(logForwardersTable).set({ status: success ? "active" : "error", lastForwardedAt: new Date(), lastErrorMsg: errMsg, updatedAt: new Date() }).where(eq(logForwardersTable.id, id));
    await db.insert(logForwardEventsTable).values({ forwarderId: id, eventType: "test", severity: "info", message: "Connection test", rawEvent: { url, status: r.status }, success, error: errMsg ?? undefined, responseCode: r.status });
    res.json({ success, statusCode: r.status, responseTimeMs, body: respText.substring(0, 500) });
  } catch (err: any) {
    const responseTimeMs = Date.now() - start;
    await db.update(logForwardersTable).set({ status: "error", lastErrorMsg: err.message, updatedAt: new Date() }).where(eq(logForwardersTable.id, id));
    await db.insert(logForwardEventsTable).values({ forwarderId: id, eventType: "test", severity: "error", message: "Connection test failed", success: false, error: err.message });
    res.json({ success: false, error: err.message, responseTimeMs });
  }
});

// ─── Send event ───────────────────────────────────────────────────────────────

router.post("/log-forwarders/:id/send", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [fwd] = await db.select().from(logForwardersTable).where(eq(logForwardersTable.id, id));
  if (!fwd) { res.status(404).json({ error: "Not found" }); return; }
  if (!fwd.enabled) { res.status(403).json({ error: "Forwarder is disabled" }); return; }

  const { message = "Manual event", deviceId, severity = "info", eventType = "manual", data } = req.body;
  let deviceName: string | undefined;
  if (deviceId) {
    const [dev] = await db.select().from(devicesTable).where(eq(devicesTable.id, parseInt(deviceId)));
    deviceName = dev?.name;
  }

  const url = buildUrl(fwd);
  const headers = buildHeaders(fwd);
  const body = buildPayload(fwd, { message, deviceName, severity, eventType, data });
  const start = Date.now();
  try {
    const r = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
    const responseTimeMs = Date.now() - start;
    const success = r.status < 400;
    await db.update(logForwardersTable).set({ status: success ? "active" : "error", lastForwardedAt: new Date(), totalForwarded: fwd.totalForwarded + 1, errorCount: success ? fwd.errorCount : fwd.errorCount + 1, updatedAt: new Date() }).where(eq(logForwardersTable.id, id));
    await db.insert(logForwardEventsTable).values({ forwarderId: id, deviceId: deviceId ? parseInt(deviceId) : null, eventType, severity, message, rawEvent: { url, payload: JSON.parse(body) }, success, responseCode: r.status });
    res.json({ success, statusCode: r.status, responseTimeMs });
  } catch (err: any) {
    await db.update(logForwardersTable).set({ status: "error", errorCount: fwd.errorCount + 1, lastErrorMsg: err.message, updatedAt: new Date() }).where(eq(logForwardersTable.id, id));
    await db.insert(logForwardEventsTable).values({ forwarderId: id, eventType, severity: "error", message, success: false, error: err.message });
    res.json({ success: false, error: err.message });
  }
});

// ─── Event history ────────────────────────────────────────────────────────────

router.get("/log-forwarders/:id/events", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const events = await db.select().from(logForwardEventsTable).where(eq(logForwardEventsTable.forwarderId, id)).orderBy(desc(logForwardEventsTable.sentAt)).limit(200);
  res.json(events);
});

export default router;
