import { Router, type IRouter } from "express";
import { db, devicesTable, deviceCommandsTable, deviceMetricsTable, reportsTable, reportRunsTable, smtpConfigTable, itsmConfigsTable } from "@workspace/db";
import { eq, desc, gte } from "drizzle-orm";
import { insertReportSchema, insertItsmConfigSchema } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import nodemailer from "nodemailer";

const router: IRouter = Router();
router.use("/reports", requireAuth);
router.use("/integrations/smtp", requireAuth);
router.use("/integrations/itsm", requireAuth);

// ─── Generate report data ─────────────────────────────────────────────────────

async function generateReport(type: string, format: string) {
  const since24h = new Date(Date.now() - 24 * 3600 * 1000);
  const since7d = new Date(Date.now() - 7 * 24 * 3600 * 1000);

  switch (type) {
    case "device_summary": {
      const devices = await db.select().from(devicesTable);
      const data = devices.map(d => ({ id: d.id, name: d.name, type: d.type, status: d.status, ipAddress: d.ipAddress, vendor: d.vendor ?? "—", location: d.location ?? "—", protocol: d.protocol, cloudProvider: d.cloudProvider ?? "on-prem" }));
      return { title: "Device Summary Report", generatedAt: new Date().toISOString(), count: data.length, data };
    }
    case "command_audit": {
      const commands = await db.select().from(deviceCommandsTable).orderBy(desc(deviceCommandsTable.executedAt)).limit(500);
      const devices = await db.select().from(devicesTable);
      const devMap = Object.fromEntries(devices.map(d => [d.id, d.name]));
      const data = commands.map(c => ({ id: c.id, device: devMap[c.deviceId] ?? c.deviceId, command: c.command, exitCode: c.exitCode, executedBy: c.executedBy ?? "—", executedAt: c.executedAt }));
      return { title: "Command Audit Report", generatedAt: new Date().toISOString(), period: "Last 500 commands", count: data.length, data };
    }
    case "network_metrics": {
      const metrics = await db.select().from(deviceMetricsTable).where(gte(deviceMetricsTable.recordedAt, since24h)).orderBy(desc(deviceMetricsTable.recordedAt));
      const devices = await db.select().from(devicesTable);
      const devMap = Object.fromEntries(devices.map(d => [d.id, d.name]));
      const byDevice: Record<string, Record<string, number[]>> = {};
      metrics.forEach(m => { const dn = devMap[m.deviceId] ?? String(m.deviceId); if (!byDevice[dn]) byDevice[dn] = {}; if (!byDevice[dn][m.metricType]) byDevice[dn][m.metricType] = []; byDevice[dn][m.metricType].push(m.value); });
      const data = Object.entries(byDevice).map(([device, types]) => ({ device, metrics: Object.fromEntries(Object.entries(types).map(([k, vals]) => [k, { avg: parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)), max: Math.max(...vals), min: Math.min(...vals), samples: vals.length }])) }));
      return { title: "Network Metrics Report (24h)", generatedAt: new Date().toISOString(), count: data.length, data };
    }
    case "security_events": {
      const commands = await db.select().from(deviceCommandsTable).where(gte(deviceCommandsTable.executedAt, since7d)).orderBy(desc(deviceCommandsTable.executedAt));
      const failed = commands.filter(c => c.exitCode !== 0);
      return { title: "Security Events Report (7d)", generatedAt: new Date().toISOString(), totalCommands: commands.length, failedCommands: failed.length, failureRate: `${((failed.length / Math.max(1, commands.length)) * 100).toFixed(1)}%`, events: failed.slice(0, 100).map(c => ({ id: c.id, deviceId: c.deviceId, command: c.command, exitCode: c.exitCode, executedAt: c.executedAt })) };
    }
    case "full_inventory": {
      const devices = await db.select().from(devicesTable);
      return { title: "Full Inventory Report", generatedAt: new Date().toISOString(), count: devices.length, data: devices.map(d => { const { password: _, ...safe } = d; return safe; }) };
    }
    default: {
      const devices = await db.select().from(devicesTable);
      return { title: `${type} Report`, generatedAt: new Date().toISOString(), count: devices.length, data: devices.map(d => ({ id: d.id, name: d.name, status: d.status })) };
    }
  }
}

function toCSV(report: any): string {
  if (!report.data || !Array.isArray(report.data) || report.data.length === 0) return "No data";
  const keys = Object.keys(report.data[0]);
  const header = keys.join(",");
  const rows = report.data.map((row: any) => keys.map(k => JSON.stringify(row[k] ?? "")).join(","));
  return [header, ...rows].join("\n");
}

function toHTML(report: any): string {
  const dataRows = Array.isArray(report.data) && report.data.length > 0
    ? (() => {
        const keys = Object.keys(report.data[0]);
        const thead = `<tr>${keys.map(k => `<th style="padding:8px;background:#1e293b;color:#00cccc;text-align:left;font-family:monospace;font-size:12px;border:1px solid #334155">${k}</th>`).join("")}</tr>`;
        const tbody = report.data.map((row: any) => `<tr>${keys.map(k => `<td style="padding:8px;border:1px solid #334155;font-family:monospace;font-size:12px;color:#e2e8f0">${row[k] ?? "—"}</td>`).join("")}</tr>`).join("");
        return `<table style="border-collapse:collapse;width:100%">${thead}${tbody}</table>`;
      })()
    : `<pre style="background:#0f172a;padding:16px;color:#94a3b8;font-family:monospace;font-size:12px;overflow:auto">${JSON.stringify(report, null, 2)}</pre>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${report.title}</title></head><body style="background:#0f172a;color:#e2e8f0;font-family:sans-serif;padding:32px;margin:0"><div style="max-width:1200px;margin:auto"><h1 style="color:#00cccc;font-family:monospace">${report.title}</h1><p style="color:#64748b;font-size:13px">Generated: ${report.generatedAt} · Count: ${report.count ?? "—"}</p><hr style="border-color:#334155;margin:24px 0">${dataRows}</div></body></html>`;
}

async function sendEmail(smtp: any, to: string[], subject: string, html: string, attachmentName?: string, attachmentContent?: string) {
  const transporter = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: smtp.username ? { user: smtp.username, pass: smtp.password } : undefined } as any);
  const mailOptions: any = { from: `"${smtp.fromName}" <${smtp.fromEmail}>`, to: to.join(", "), subject, html };
  if (attachmentName && attachmentContent) { mailOptions.attachments = [{ filename: attachmentName, content: attachmentContent }]; }
  return transporter.sendMail(mailOptions);
}

async function createItsmTicket(itsm: any, title: string, body: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "Accept": "application/json" };
  let url = itsm.baseUrl;
  let payload: object;

  switch (itsm.provider) {
    case "jira":
      if (itsm.apiKey) headers["Authorization"] = `Bearer ${itsm.apiKey}`;
      else if (itsm.username && itsm.password) headers["Authorization"] = `Basic ${Buffer.from(`${itsm.username}:${itsm.password}`).toString("base64")}`;
      url = `${itsm.baseUrl.replace(/\/$/, "")}/rest/api/3/issue`;
      payload = { fields: { project: { key: itsm.projectKey ?? "NOC" }, summary: title, description: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: body }] }] }, issuetype: { name: "Task" } } };
      break;
    case "servicenow":
      if (itsm.username && itsm.password) headers["Authorization"] = `Basic ${Buffer.from(`${itsm.username}:${itsm.password}`).toString("base64")}`;
      url = `${itsm.baseUrl.replace(/\/$/, "")}/api/now/table/incident`;
      payload = { short_description: title, description: body, urgency: "3", impact: "3" };
      break;
    case "pagerduty":
      if (itsm.apiKey) headers["Authorization"] = `Token token=${itsm.apiKey}`;
      url = "https://api.pagerduty.com/incidents";
      payload = { incident: { type: "incident", title, body: { type: "incident_body", details: body }, service: { id: itsm.projectKey ?? "", type: "service_reference" } } };
      break;
    case "zendesk":
      if (itsm.apiKey) headers["Authorization"] = `Bearer ${itsm.apiKey}`;
      else if (itsm.username && itsm.password) headers["Authorization"] = `Basic ${Buffer.from(`${itsm.username}/token:${itsm.password}`).toString("base64")}`;
      url = `${itsm.baseUrl.replace(/\/$/, "")}/api/v2/tickets.json`;
      payload = { ticket: { subject: title, comment: { body }, priority: itsm.defaultPriority ?? "normal" } };
      break;
    case "freshservice":
      if (itsm.apiKey) headers["Authorization"] = `Basic ${Buffer.from(`${itsm.apiKey}:X`).toString("base64")}`;
      url = `${itsm.baseUrl.replace(/\/$/, "")}/api/v2/tickets`;
      payload = { subject: title, description: body, email: "noc@company.com", priority: 2, status: 2, source: 2 };
      break;
    case "opsgenie":
      if (itsm.apiKey) headers["Authorization"] = `GenieKey ${itsm.apiKey}`;
      url = "https://api.opsgenie.com/v2/alerts";
      payload = { message: title, description: body, priority: "P3", source: "NOC Platform" };
      break;
    default:
      if (itsm.apiKey) headers["Authorization"] = `Bearer ${itsm.apiKey}`;
      payload = { title, body };
  }

  const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
  return { success: r.ok, status: r.status, body: await r.text().catch(() => "") };
}

// ─── Reports CRUD ─────────────────────────────────────────────────────────────

router.get("/reports", async (_req, res) => {
  const reports = await db.select().from(reportsTable).orderBy(desc(reportsTable.createdAt));
  res.json(reports);
});

router.post("/reports", async (req, res) => {
  const parsed = insertReportSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [report] = await db.insert(reportsTable).values({ ...parsed.data, createdBy: req.user?.id ?? null }).returning();
  res.status(201).json(report);
});

router.put("/reports/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertReportSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [report] = await db.update(reportsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(reportsTable.id, id)).returning();
  if (!report) { res.status(404).json({ error: "Not found" }); return; }
  res.json(report);
});

router.delete("/reports/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(reportsTable).where(eq(reportsTable.id, id));
  res.status(204).send();
});

// ─── Run report ───────────────────────────────────────────────────────────────

router.post("/reports/:id/run", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [report] = await db.select().from(reportsTable).where(eq(reportsTable.id, id));
  if (!report) { res.status(404).json({ error: "Not found" }); return; }

  await db.update(reportsTable).set({ status: "running", updatedAt: new Date() }).where(eq(reportsTable.id, id));
  const [run] = await db.insert(reportRunsTable).values({ reportId: id }).returning();

  try {
    const reportData = await generateReport(report.type, report.format);
    let outputStr = JSON.stringify(reportData, null, 2);
    let filename = `${report.name.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}`;
    let mimeType = "application/json";

    if (report.format === "csv") { outputStr = toCSV(reportData); filename += ".csv"; mimeType = "text/csv"; }
    else if (report.format === "html") { outputStr = toHTML(reportData); filename += ".html"; mimeType = "text/html"; }
    else { filename += ".json"; }

    let emailSent = false;
    let ticketCreated = false;
    let ticketId: string | null = null;

    if (report.sendEmail && report.recipients) {
      const [smtp] = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.id, "singleton"));
      if (smtp?.enabled) {
        const recipients = report.recipients.split(",").map((e: string) => e.trim()).filter(Boolean);
        const html = report.format === "html" ? outputStr : `<h2>${reportData.title}</h2><pre style="background:#f1f5f9;padding:16px;font-size:12px;overflow:auto">${JSON.stringify(reportData, null, 2)}</pre>`;
        try { await sendEmail(smtp, recipients, `NOC Report: ${reportData.title}`, html, filename, report.format !== "html" ? outputStr : undefined); emailSent = true; } catch (_) {}
      }
    }

    if (report.createTicket && report.itsmConfigId) {
      const [itsm] = await db.select().from(itsmConfigsTable).where(eq(itsmConfigsTable.id, report.itsmConfigId));
      if (itsm?.enabled) {
        try {
          const result = await createItsmTicket(itsm, `NOC Report: ${reportData.title}`, `Report generated at ${reportData.generatedAt}. Records: ${reportData.count ?? "—"}. Format: ${report.format}`);
          ticketCreated = result.success;
          if (result.success) {
            try { const parsed = JSON.parse(result.body); ticketId = parsed.id ?? parsed.key ?? parsed.incident?.id ?? null; } catch {}
          }
        } catch (_) {}
      }
    }

    await db.update(reportRunsTable).set({ status: "completed", completedAt: new Date(), outputData: reportData as any, rowCount: reportData.count ?? null, emailSent, ticketCreated, ticketId }).where(eq(reportRunsTable.id, run.id));
    await db.update(reportsTable).set({ status: "idle", lastRunAt: new Date(), updatedAt: new Date() }).where(eq(reportsTable.id, id));

    res.json({ success: true, runId: run.id, report: reportData, format: report.format, emailSent, ticketCreated, ticketId, filename });
  } catch (err: any) {
    await db.update(reportRunsTable).set({ status: "failed", completedAt: new Date(), error: err.message }).where(eq(reportRunsTable.id, run.id));
    await db.update(reportsTable).set({ status: "idle", updatedAt: new Date() }).where(eq(reportsTable.id, id));
    res.status(500).json({ error: err.message });
  }
});

router.get("/reports/:id/runs", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const runs = await db.select().from(reportRunsTable).where(eq(reportRunsTable.reportId, id)).orderBy(desc(reportRunsTable.startedAt)).limit(50);
  res.json(runs);
});

// ─── SMTP config ──────────────────────────────────────────────────────────────

router.get("/integrations/smtp", async (_req, res) => {
  const [cfg] = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.id, "singleton"));
  if (!cfg) { res.json({ id: "singleton", host: "", port: 587, secure: false, username: "", fromEmail: "noc@company.com", fromName: "NOC Platform", enabled: false }); return; }
  res.json({ ...cfg, password: cfg.password ? "••••••••" : null });
});

router.put("/integrations/smtp", async (req, res) => {
  const { host, port, secure, username, password, fromEmail, fromName, enabled } = req.body;
  const existing = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.id, "singleton"));
  if (existing.length === 0) {
    await db.insert(smtpConfigTable).values({ id: "singleton", host: host ?? "", port: port ?? 587, secure: secure ?? false, username: username ?? null, password: password ?? null, fromEmail: fromEmail ?? "noc@company.com", fromName: fromName ?? "NOC Platform", enabled: enabled ?? false });
  } else {
    const updates: any = { updatedAt: new Date() };
    if (host !== undefined) updates.host = host;
    if (port !== undefined) updates.port = port;
    if (secure !== undefined) updates.secure = secure;
    if (username !== undefined) updates.username = username;
    if (password !== undefined && password !== "••••••••") updates.password = password;
    if (fromEmail !== undefined) updates.fromEmail = fromEmail;
    if (fromName !== undefined) updates.fromName = fromName;
    if (enabled !== undefined) updates.enabled = enabled;
    await db.update(smtpConfigTable).set(updates).where(eq(smtpConfigTable.id, "singleton"));
  }
  const [cfg] = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.id, "singleton"));
  res.json({ ...cfg, password: cfg.password ? "••••••••" : null });
});

router.post("/integrations/smtp/test", async (req, res) => {
  const [smtp] = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.id, "singleton"));
  if (!smtp || !smtp.host) { res.status(400).json({ error: "SMTP not configured" }); return; }
  const testTo = req.body.to ?? smtp.fromEmail;
  try {
    await sendEmail(smtp, [testTo], "NOC Platform — SMTP Test", "<h2 style='color:#00cccc'>SMTP connection successful!</h2><p>Your NOC platform email integration is working correctly.</p>");
    res.json({ success: true, message: `Test email sent to ${testTo}` });
  } catch (err: any) { res.json({ success: false, error: err.message }); }
});

// ─── ITSM configs ─────────────────────────────────────────────────────────────

router.get("/integrations/itsm", async (_req, res) => {
  const configs = await db.select().from(itsmConfigsTable).orderBy(desc(itsmConfigsTable.createdAt));
  res.json(configs.map(c => ({ ...c, apiKey: c.apiKey ? "••••••••" : null, password: c.password ? "••••••••" : null })));
});

router.post("/integrations/itsm", async (req, res) => {
  const parsed = insertItsmConfigSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [cfg] = await db.insert(itsmConfigsTable).values(parsed.data).returning();
  res.status(201).json({ ...cfg, apiKey: cfg.apiKey ? "••••••••" : null, password: cfg.password ? "••••••••" : null });
});

router.put("/integrations/itsm/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const parsed = insertItsmConfigSchema.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [cfg] = await db.update(itsmConfigsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(itsmConfigsTable.id, id)).returning();
  if (!cfg) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ ...cfg, apiKey: cfg.apiKey ? "••••••••" : null, password: cfg.password ? "••••••••" : null });
});

router.delete("/integrations/itsm/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(itsmConfigsTable).where(eq(itsmConfigsTable.id, id));
  res.status(204).send();
});

router.post("/integrations/itsm/:id/test", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [itsm] = await db.select().from(itsmConfigsTable).where(eq(itsmConfigsTable.id, id));
  if (!itsm) { res.status(404).json({ error: "Not found" }); return; }
  try {
    const result = await createItsmTicket(itsm, "NOC Platform — Connectivity Test", `Test ticket created by NOC AI Agent Platform at ${new Date().toISOString()}`);
    await db.update(itsmConfigsTable).set({ status: result.success ? "connected" : "error", lastTestedAt: new Date(), updatedAt: new Date() }).where(eq(itsmConfigsTable.id, id));
    res.json(result);
  } catch (err: any) {
    await db.update(itsmConfigsTable).set({ status: "error", updatedAt: new Date() }).where(eq(itsmConfigsTable.id, id));
    res.json({ success: false, error: err.message });
  }
});

router.post("/integrations/itsm/:id/ticket", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [itsm] = await db.select().from(itsmConfigsTable).where(eq(itsmConfigsTable.id, id));
  if (!itsm) { res.status(404).json({ error: "Not found" }); return; }
  const { title = "NOC Incident", body = "" } = req.body;
  try {
    const result = await createItsmTicket(itsm, title, body);
    res.json(result);
  } catch (err: any) { res.json({ success: false, error: err.message }); }
});

export default router;
