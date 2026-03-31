import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, Play, Mail, Ticket, ChevronDown, ChevronUp, CheckCircle2, XCircle, Clock, Settings, X, Loader2, Download, AlertCircle, RefreshCcw } from "lucide-react";

const API = import.meta.env.BASE_URL.replace(/\/$/, "");
const f = (url: string, opts?: any) => fetch(`${API}${url}`, { credentials: "include", ...opts });

const REPORT_TYPES = [
  { id: "device_summary", label: "Device Summary", desc: "All devices with status and info" },
  { id: "network_metrics", label: "Network Metrics", desc: "CPU, memory, bandwidth — 24h" },
  { id: "command_audit", label: "Command Audit", desc: "All executed commands log" },
  { id: "security_events", label: "Security Events", desc: "Failed commands and anomalies" },
  { id: "full_inventory", label: "Full Inventory", desc: "Complete device inventory" },
  { id: "compliance", label: "Compliance", desc: "Compliance status summary" },
];

const ITSM_PROVIDERS = [
  { id: "servicenow", label: "ServiceNow" },
  { id: "jira", label: "Jira" },
  { id: "pagerduty", label: "PagerDuty" },
  { id: "zendesk", label: "Zendesk" },
  { id: "freshservice", label: "Freshservice" },
  { id: "opsgenie", label: "OpsGenie" },
  { id: "bmc_remedy", label: "BMC Remedy" },
];

function Modal({ title, onClose, children }: any) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 border border-cyan-700/40 rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="text-lg font-bold text-cyan-400 font-mono">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">{children}</div>
      </motion.div>
    </div>
  );
}

function Input({ label, ...props }: any) {
  return (
    <div>
      {label && <label className="block text-xs text-slate-400 mb-1 font-mono">{label}</label>}
      <input className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600 placeholder-slate-600" {...props} />
    </div>
  );
}

function Select({ label, children, ...props }: any) {
  return (
    <div>
      {label && <label className="block text-xs text-slate-400 mb-1 font-mono">{label}</label>}
      <select className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600" {...props}>{children}</select>
    </div>
  );
}

export default function Reports() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"reports" | "smtp" | "itsm">("reports");
  const [showAdd, setShowAdd] = useState(false);
  const [showAddItsm, setShowAddItsm] = useState(false);
  const [expandedRun, setExpandedRun] = useState<number | null>(null);
  const [runResults, setRunResults] = useState<Record<number, any>>({});
  const [runningIds, setRunningIds] = useState<Set<number>>(new Set());
  const [itsmTestResults, setItsmTestResults] = useState<Record<number, any>>({});

  const [reportForm, setReportForm] = useState({ name: "", type: "device_summary", format: "json", schedule: "manual", recipients: "", sendEmail: false, createTicket: false, itsmConfigId: "" });
  const [smtpForm, setSmtpForm] = useState({ host: "", port: "587", secure: false, username: "", password: "", fromEmail: "noc@company.com", fromName: "NOC Platform", enabled: true });
  const [itsmForm, setItsmForm] = useState({ name: "", provider: "servicenow", baseUrl: "", apiKey: "", username: "", password: "", projectKey: "", defaultPriority: "medium" });
  const [smtpDirty, setSmtpDirty] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<any>(null);

  const { data: reports = [] } = useQuery({ queryKey: ["/api/reports"], queryFn: () => f("/api/reports").then(r => r.json()) });
  const { data: smtp } = useQuery({ queryKey: ["/api/integrations/smtp"], queryFn: () => f("/api/integrations/smtp").then(r => r.json()), onSuccess: (d: any) => { if (!smtpDirty) setSmtpForm({ host: d.host ?? "", port: String(d.port ?? 587), secure: d.secure ?? false, username: d.username ?? "", password: "", fromEmail: d.fromEmail ?? "noc@company.com", fromName: d.fromName ?? "NOC Platform", enabled: d.enabled ?? true }); } } as any);
  const { data: itsmConfigs = [] } = useQuery({ queryKey: ["/api/integrations/itsm"], queryFn: () => f("/api/integrations/itsm").then(r => r.json()) });

  const createReport = useMutation({ mutationFn: (d: any) => f("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/reports"] }); setShowAdd(false); } });
  const removeReport = useMutation({ mutationFn: (id: number) => f(`/api/reports/${id}`, { method: "DELETE" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/reports"] }) });
  const saveSMTP = useMutation({ mutationFn: (d: any) => f("/api/integrations/smtp", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/integrations/smtp"] }); setSmtpDirty(false); } });
  const createItsm = useMutation({ mutationFn: (d: any) => f("/api/integrations/itsm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/integrations/itsm"] }); setShowAddItsm(false); } });
  const removeItsm = useMutation({ mutationFn: (id: number) => f(`/api/integrations/itsm/${id}`, { method: "DELETE" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/integrations/itsm"] }) });

  const runReport = async (id: number) => {
    setRunningIds(prev => new Set(prev).add(id));
    try {
      const r = await f(`/api/reports/${id}/run`, { method: "POST" }).then(r => r.json());
      setRunResults(prev => ({ ...prev, [id]: r }));
      qc.invalidateQueries({ queryKey: ["/api/reports"] });
    } finally {
      setRunningIds(prev => { const n = new Set(prev); n.delete(id); return n; });
    }
  };

  const testSmtp = async () => {
    const r = await f("/api/integrations/smtp/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).then(r => r.json());
    setSmtpTestResult(r);
  };

  const testItsm = async (id: number) => {
    setItsmTestResults(p => ({ ...p, [id]: { loading: true } }));
    const r = await f(`/api/integrations/itsm/${id}/test`, { method: "POST" }).then(r => r.json());
    setItsmTestResults(p => ({ ...p, [id]: r }));
    qc.invalidateQueries({ queryKey: ["/api/integrations/itsm"] });
  };

  const downloadResult = (rr: any) => {
    const blob = new Blob([JSON.stringify(rr.report, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = rr.filename ?? "report.json"; a.click();
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: "Rajdhani, sans-serif", color: "#00cccc" }}>REPORTS & DELIVERY</h1>
          <p className="text-slate-400 text-sm mt-1">Generate reports and deliver via SMTP email or ITSM ticketing systems</p>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-slate-800">
        {(["reports", "smtp", "itsm"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium uppercase tracking-wide transition-colors border-b-2 -mb-px ${tab === t ? "border-cyan-500 text-cyan-400" : "border-transparent text-slate-400 hover:text-slate-200"}`}>{t === "smtp" ? "SMTP Config" : t === "itsm" ? "ITSM Integrations" : "Reports"}</button>
        ))}
      </div>

      {/* ── REPORTS TAB ── */}
      {tab === "reports" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold transition-colors">
              <Plus size={15} /> New Report
            </button>
          </div>

          {reports.length === 0 && (
            <div className="rounded-xl border border-slate-700/40 bg-slate-900/20 p-12 text-center text-slate-500">No reports configured. Create one to generate device reports.</div>
          )}

          {reports.map((report: any) => {
            const rr = runResults[report.id];
            return (
              <div key={report.id} className="rounded-xl border border-slate-700/40 bg-slate-900/40 overflow-hidden">
                <div className="flex items-center gap-4 px-5 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-200 font-mono">{report.name}</span>
                      <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded">{REPORT_TYPES.find(r => r.id === report.type)?.label ?? report.type}</span>
                      <span className="text-xs bg-slate-800 text-cyan-500 px-2 py-0.5 rounded font-mono">{report.format.toUpperCase()}</span>
                      <span className="text-xs bg-slate-800 text-slate-500 px-2 py-0.5 rounded">{report.schedule}</span>
                      {report.sendEmail && <span className="text-xs flex items-center gap-0.5 text-indigo-400"><Mail size={10} />Email</span>}
                      {report.createTicket && <span className="text-xs flex items-center gap-0.5 text-purple-400"><Ticket size={10} />Ticket</span>}
                    </div>
                    {report.lastRunAt && <div className="text-xs text-slate-500 font-mono mt-1">Last run: {new Date(report.lastRunAt).toLocaleString()}</div>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => runReport(report.id)} disabled={runningIds.has(report.id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors disabled:opacity-50">
                      {runningIds.has(report.id) ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Run
                    </button>
                    {rr?.success && <button onClick={() => downloadResult(rr)} className="p-1.5 rounded-lg text-cyan-400 hover:text-cyan-300 hover:bg-cyan-900/20" title="Download"><Download size={15} /></button>}
                    <button onClick={() => removeReport.mutate(report.id)} className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-900/20"><Trash2 size={15} /></button>
                  </div>
                </div>

                {rr && (
                  <div className={`mx-5 mb-4 rounded-lg border px-4 py-3 text-xs font-mono ${rr.success ? "bg-green-900/20 border-green-700/30" : "bg-red-900/20 border-red-700/30"}`}>
                    {rr.success ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-green-400"><CheckCircle2 size={12} /> Report generated — {rr.report?.count ?? "—"} records</div>
                        <div className="flex gap-4 text-slate-400">
                          {rr.emailSent && <span className="text-indigo-400"><Mail size={10} className="inline mr-1" />Email sent</span>}
                          {rr.ticketCreated && <span className="text-purple-400"><Ticket size={10} className="inline mr-1" />Ticket: {rr.ticketId ?? "created"}</span>}
                        </div>
                        <button onClick={() => setExpandedRun(expandedRun === report.id ? null : report.id)} className="text-cyan-400 flex items-center gap-1">
                          {expandedRun === report.id ? <ChevronUp size={11} /> : <ChevronDown size={11} />} Preview data
                        </button>
                        <AnimatePresence>
                          {expandedRun === report.id && (
                            <motion.pre initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="text-slate-400 text-xs overflow-auto max-h-48 mt-2 bg-black/30 rounded p-3">
                              {JSON.stringify(rr.report, null, 2)}
                            </motion.pre>
                          )}
                        </AnimatePresence>
                      </div>
                    ) : (
                      <span className="text-red-400"><XCircle size={12} className="inline mr-1" />Error: {rr.error}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── SMTP TAB ── */}
      {tab === "smtp" && (
        <div className="max-w-xl space-y-4">
          <div className="rounded-xl border border-slate-700/40 bg-slate-900/40 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-cyan-400 font-mono flex items-center gap-2"><Mail size={14} /> SMTP CONFIGURATION</h3>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Input label="SMTP HOST" placeholder="smtp.gmail.com" value={smtpForm.host} onChange={(e: any) => { setSmtpForm(p => ({ ...p, host: e.target.value })); setSmtpDirty(true); }} /></div>
              <Input label="PORT" placeholder="587" value={smtpForm.port} onChange={(e: any) => { setSmtpForm(p => ({ ...p, port: e.target.value })); setSmtpDirty(true); }} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="USERNAME / EMAIL" value={smtpForm.username} onChange={(e: any) => { setSmtpForm(p => ({ ...p, username: e.target.value })); setSmtpDirty(true); }} />
              <Input label="PASSWORD / APP KEY" type="password" placeholder="••••••••" value={smtpForm.password} onChange={(e: any) => { setSmtpForm(p => ({ ...p, password: e.target.value })); setSmtpDirty(true); }} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="FROM EMAIL" value={smtpForm.fromEmail} onChange={(e: any) => { setSmtpForm(p => ({ ...p, fromEmail: e.target.value })); setSmtpDirty(true); }} />
              <Input label="FROM NAME" value={smtpForm.fromName} onChange={(e: any) => { setSmtpForm(p => ({ ...p, fromName: e.target.value })); setSmtpDirty(true); }} />
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={smtpForm.secure} onChange={e => { setSmtpForm(p => ({ ...p, secure: e.target.checked })); setSmtpDirty(true); }} />
                <span className="text-sm text-slate-300">TLS/SSL (port 465)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer ml-4">
                <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={smtpForm.enabled} onChange={e => { setSmtpForm(p => ({ ...p, enabled: e.target.checked })); setSmtpDirty(true); }} />
                <span className="text-sm text-slate-300">Enabled</span>
              </label>
            </div>
            {smtpTestResult && (
              <div className={`rounded-lg px-4 py-2 text-xs font-mono border ${smtpTestResult.success ? "bg-green-900/20 border-green-700/30 text-green-400" : "bg-red-900/20 border-red-700/30 text-red-400"}`}>
                {smtpTestResult.success ? <><CheckCircle2 size={12} className="inline mr-1" />{smtpTestResult.message}</> : <><XCircle size={12} className="inline mr-1" />{smtpTestResult.error}</>}
              </div>
            )}
            <div className="flex gap-3 pt-2">
              <button onClick={() => saveSMTP.mutate({ ...smtpForm, port: parseInt(smtpForm.port) })} disabled={saveSMTP.isPending} className="flex-1 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm transition-colors disabled:opacity-50">
                {saveSMTP.isPending ? "Saving..." : "Save SMTP Config"}
              </button>
              <button onClick={testSmtp} className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 text-sm hover:text-white hover:border-slate-600 transition-colors">
                Test Connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ITSM TAB ── */}
      {tab === "itsm" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowAddItsm(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold transition-colors">
              <Plus size={15} /> Add ITSM Integration
            </button>
          </div>

          {itsmConfigs.length === 0 && (
            <div className="rounded-xl border border-slate-700/40 bg-slate-900/20 p-12 text-center text-slate-500">No ITSM integrations. Add one to enable ticket creation for reports.</div>
          )}

          {itsmConfigs.map((itsm: any) => {
            const tr = itsmTestResults[itsm.id];
            return (
              <div key={itsm.id} className="rounded-xl border border-slate-700/40 bg-slate-900/40 px-5 py-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-200 font-mono">{itsm.name}</span>
                    <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded">{ITSM_PROVIDERS.find(p => p.id === itsm.provider)?.label ?? itsm.provider}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${itsm.status === "connected" ? "bg-green-900/30 text-green-400" : itsm.status === "error" ? "bg-red-900/30 text-red-400" : "bg-slate-800 text-yellow-500"}`}>{itsm.status}</span>
                    {itsm.projectKey && <span className="text-xs text-slate-500 font-mono">{itsm.projectKey}</span>}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">{itsm.baseUrl}</div>
                  {tr && !tr.loading && (
                    <div className={`mt-2 text-xs font-mono ${tr.success ? "text-green-400" : "text-red-400"}`}>
                      {tr.success ? <><CheckCircle2 size={11} className="inline mr-1" />Connected (HTTP {tr.status})</> : <><XCircle size={11} className="inline mr-1" />{tr.error ?? `HTTP ${tr.status}`}</>}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => testItsm(itsm.id)} disabled={tr?.loading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 text-xs hover:text-white hover:border-slate-600 transition-colors disabled:opacity-50">
                    {tr?.loading ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Test
                  </button>
                  <button onClick={() => removeItsm.mutate(itsm.id)} className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-900/20 ml-1"><Trash2 size={15} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Report Modal */}
      {showAdd && (
        <Modal title="New Report" onClose={() => setShowAdd(false)}>
          <Input label="REPORT NAME" placeholder="Weekly Device Summary" value={reportForm.name} onChange={(e: any) => setReportForm(p => ({ ...p, name: e.target.value }))} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="TYPE" value={reportForm.type} onChange={(e: any) => setReportForm(p => ({ ...p, type: e.target.value }))}>
              {REPORT_TYPES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </Select>
            <Select label="FORMAT" value={reportForm.format} onChange={(e: any) => setReportForm(p => ({ ...p, format: e.target.value }))}>
              <option value="json">JSON</option><option value="csv">CSV</option><option value="html">HTML</option>
            </Select>
          </div>
          <Select label="SCHEDULE" value={reportForm.schedule} onChange={(e: any) => setReportForm(p => ({ ...p, schedule: e.target.value }))}>
            <option value="manual">Manual</option><option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </Select>
          <div className="space-y-3 rounded-lg border border-slate-800 p-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={reportForm.sendEmail} onChange={e => setReportForm(p => ({ ...p, sendEmail: e.target.checked }))} />
              <span className="text-sm text-slate-300 flex items-center gap-1"><Mail size={13} className="text-indigo-400" /> Send via Email</span>
            </label>
            {reportForm.sendEmail && <Input label="RECIPIENTS (comma-separated)" placeholder="ops@company.com, noc@company.com" value={reportForm.recipients} onChange={(e: any) => setReportForm(p => ({ ...p, recipients: e.target.value }))} />}
          </div>
          {itsmConfigs.length > 0 && (
            <div className="space-y-3 rounded-lg border border-slate-800 p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={reportForm.createTicket} onChange={e => setReportForm(p => ({ ...p, createTicket: e.target.checked }))} />
                <span className="text-sm text-slate-300 flex items-center gap-1"><Ticket size={13} className="text-purple-400" /> Create ITSM Ticket</span>
              </label>
              {reportForm.createTicket && (
                <Select label="ITSM SYSTEM" value={reportForm.itsmConfigId} onChange={(e: any) => setReportForm(p => ({ ...p, itsmConfigId: e.target.value }))}>
                  <option value="">Select...</option>
                  {itsmConfigs.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              )}
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button onClick={() => createReport.mutate({ ...reportForm, itsmConfigId: reportForm.itsmConfigId ? parseInt(reportForm.itsmConfigId) : null, sendEmail: reportForm.sendEmail, createTicket: reportForm.createTicket })} disabled={!reportForm.name || createReport.isPending} className="flex-1 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm transition-colors disabled:opacity-50">
              {createReport.isPending ? "Creating..." : "Create Report"}
            </button>
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-slate-700 text-slate-400 text-sm hover:text-slate-200">Cancel</button>
          </div>
        </Modal>
      )}

      {/* Add ITSM Modal */}
      {showAddItsm && (
        <Modal title="Add ITSM Integration" onClose={() => setShowAddItsm(false)}>
          <Input label="NAME" placeholder="Production ServiceNow" value={itsmForm.name} onChange={(e: any) => setItsmForm(p => ({ ...p, name: e.target.value }))} />
          <Select label="PROVIDER" value={itsmForm.provider} onChange={(e: any) => setItsmForm(p => ({ ...p, provider: e.target.value }))}>
            {ITSM_PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
          <Input label="BASE URL" placeholder="https://instance.service-now.com" value={itsmForm.baseUrl} onChange={(e: any) => setItsmForm(p => ({ ...p, baseUrl: e.target.value }))} />
          <Input label="API KEY / TOKEN" type="password" placeholder="••••••••" value={itsmForm.apiKey} onChange={(e: any) => setItsmForm(p => ({ ...p, apiKey: e.target.value }))} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="USERNAME" value={itsmForm.username} onChange={(e: any) => setItsmForm(p => ({ ...p, username: e.target.value }))} />
            <Input label="PASSWORD" type="password" value={itsmForm.password} onChange={(e: any) => setItsmForm(p => ({ ...p, password: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="PROJECT KEY / QUEUE ID" placeholder="NOC" value={itsmForm.projectKey} onChange={(e: any) => setItsmForm(p => ({ ...p, projectKey: e.target.value }))} />
            <Select label="DEFAULT PRIORITY" value={itsmForm.defaultPriority} onChange={(e: any) => setItsmForm(p => ({ ...p, defaultPriority: e.target.value }))}>
              {["low", "medium", "high", "critical"].map(v => <option key={v} value={v}>{v}</option>)}
            </Select>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={() => createItsm.mutate(itsmForm)} disabled={!itsmForm.name || !itsmForm.baseUrl || createItsm.isPending} className="flex-1 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm transition-colors disabled:opacity-50">
              {createItsm.isPending ? "Adding..." : "Add Integration"}
            </button>
            <button onClick={() => setShowAddItsm(false)} className="px-4 py-2 rounded-lg border border-slate-700 text-slate-400 text-sm hover:text-slate-200">Cancel</button>
          </div>
        </Modal>
      )}
    </motion.div>
  );
}
