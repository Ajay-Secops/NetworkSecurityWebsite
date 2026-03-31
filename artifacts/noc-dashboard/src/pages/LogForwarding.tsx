import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, Play, Send, ChevronDown, ChevronUp, CheckCircle2, XCircle, AlertTriangle, Loader2, X, Clock, Zap, Database, ToggleLeft, ToggleRight } from "lucide-react";

const API = import.meta.env.BASE_URL.replace(/\/$/, "");
const f = (url: string, opts?: any) => fetch(`${API}${url}`, { credentials: "include", ...opts });

const PROVIDERS = [
  { id: "elasticsearch", label: "Elasticsearch", color: "#f59e0b", desc: "ELK Stack / OpenSearch", authTypes: ["apikey", "basic"] },
  { id: "splunk", label: "Splunk HEC", color: "#ef4444", desc: "Splunk HTTP Event Collector", authTypes: ["apikey"] },
  { id: "datadog", label: "Datadog", color: "#6366f1", desc: "Datadog Log Management", authTypes: ["apikey"] },
  { id: "sentinel", label: "Microsoft Sentinel", color: "#0ea5e9", desc: "Azure Sentinel / Log Analytics", authTypes: ["apikey"] },
  { id: "sumo_logic", label: "Sumo Logic", color: "#22c55e", desc: "Sumo Logic HTTPS Source", authTypes: ["apikey"] },
  { id: "graylog", label: "Graylog", color: "#a855f7", desc: "Graylog GELF HTTP Input", authTypes: ["basic"] },
  { id: "qradar", label: "IBM QRadar", color: "#f97316", desc: "IBM QRadar SIEM", authTypes: ["apikey", "basic"] },
  { id: "logrhythm", label: "LogRhythm", color: "#14b8a6", desc: "LogRhythm SIEM Platform", authTypes: ["apikey", "basic"] },
  { id: "arcsight", label: "ArcSight", color: "#ec4899", desc: "Micro Focus ArcSight ESM", authTypes: ["apikey", "basic"] },
  { id: "syslog", label: "Syslog", color: "#64748b", desc: "RFC 5424 Syslog (TCP/UDP)", authTypes: [] },
  { id: "http", label: "Generic HTTP", color: "#94a3b8", desc: "Custom HTTP/HTTPS endpoint", authTypes: ["apikey", "basic"] },
];

const STATUS_BADGE: Record<string, JSX.Element> = {
  active: <span className="flex items-center gap-1 text-xs text-green-400"><CheckCircle2 size={11} />Active</span>,
  error: <span className="flex items-center gap-1 text-xs text-red-400"><XCircle size={11} />Error</span>,
  disabled: <span className="flex items-center gap-1 text-xs text-slate-500"><AlertTriangle size={11} />Disabled</span>,
  untested: <span className="flex items-center gap-1 text-xs text-yellow-500"><Clock size={11} />Untested</span>,
};

function Modal({ title, onClose, children }: any) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 border border-cyan-700/40 rounded-2xl shadow-2xl w-full max-w-xl mx-4 max-h-[90vh] overflow-y-auto">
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

export default function LogForwarding() {
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("elasticsearch");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedEvents, setExpandedEvents] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", host: "", port: "", protocol: "https", apiKey: "", username: "", password: "", indexName: "", sourcetype: "_json", notes: "" });
  const [testResults, setTestResults] = useState<Record<number, any>>({});
  const [sendForm, setSendForm] = useState<Record<number, { message: string; severity: string; eventType: string }>>({});

  const { data: forwarders = [] } = useQuery({ queryKey: ["/api/log-forwarders"], queryFn: () => f("/api/log-forwarders").then(r => r.json()), refetchInterval: 20000 });

  const { data: events = [] } = useQuery({ queryKey: ["/api/log-forwarders", expandedEvents, "events"], queryFn: () => f(`/api/log-forwarders/${expandedEvents}/events`).then(r => r.json()), enabled: !!expandedEvents, refetchInterval: 10000 });

  const create = useMutation({ mutationFn: (data: any) => f("/api/log-forwarders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/log-forwarders"] }); setShowAdd(false); } });
  const remove = useMutation({ mutationFn: (id: number) => f(`/api/log-forwarders/${id}`, { method: "DELETE" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/log-forwarders"] }) });
  const toggle = useMutation({ mutationFn: ({ id, enabled }: any) => f(`/api/log-forwarders/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) }).then(r => r.json()), onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/log-forwarders"] }) });

  const testConn = async (id: number) => {
    setTestResults(p => ({ ...p, [id]: { loading: true } }));
    const r = await f(`/api/log-forwarders/${id}/test`, { method: "POST" }).then(r => r.json());
    setTestResults(p => ({ ...p, [id]: r }));
    qc.invalidateQueries({ queryKey: ["/api/log-forwarders"] });
  };

  const sendEvent = async (id: number) => {
    const ef = sendForm[id] ?? { message: "Test event from NOC Platform", severity: "info", eventType: "manual" };
    await f(`/api/log-forwarders/${id}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ef) });
    qc.invalidateQueries({ queryKey: ["/api/log-forwarders"] });
    if (expandedEvents === id) qc.invalidateQueries({ queryKey: ["/api/log-forwarders", id, "events"] });
  };

  const prov = PROVIDERS.find(p => p.id === selectedProvider)!;

  const handleCreate = () => {
    create.mutate({ name: form.name, provider: selectedProvider, host: form.host, port: form.port ? parseInt(form.port) : null, protocol: form.protocol, apiKey: form.apiKey || null, username: form.username || null, password: form.password || null, indexName: form.indexName || null, sourcetype: form.sourcetype || null, notes: form.notes || null });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: "Rajdhani, sans-serif", color: "#00cccc" }}>LOG FORWARDING</h1>
          <p className="text-slate-400 text-sm mt-1">Forward device logs and events to external SIEM and log management systems</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold transition-colors">
          <Plus size={15} /> Add Forwarder
        </button>
      </div>

      {/* Provider cards */}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        {PROVIDERS.map(p => {
          const count = forwarders.filter((f: any) => f.provider === p.id).length;
          return (
            <div key={p.id} className="rounded-lg border border-slate-700/40 bg-slate-900/40 p-3 text-center">
              <div className="w-3 h-3 rounded-full mx-auto mb-1" style={{ background: p.color }} />
              <div className="text-xs font-mono font-medium text-slate-300">{p.label}</div>
              {count > 0 && <div className="text-xs text-slate-500 mt-0.5">{count} config{count > 1 ? "s" : ""}</div>}
            </div>
          );
        })}
      </div>

      {/* Forwarder list */}
      <div className="space-y-3">
        {forwarders.length === 0 && (
          <div className="rounded-xl border border-slate-700/40 bg-slate-900/20 p-12 text-center text-slate-500">No log forwarders configured. Add one to start forwarding events to your SIEM.</div>
        )}
        {forwarders.map((fwd: any) => {
          const pInfo = PROVIDERS.find(p => p.id === fwd.provider);
          const tr = testResults[fwd.id];
          const isExpanded = expandedId === fwd.id;
          const sf = sendForm[fwd.id] ?? { message: "Test event from NOC Platform", severity: "info", eventType: "manual" };

          return (
            <div key={fwd.id} className="rounded-xl border border-slate-700/40 bg-slate-900/40 overflow-hidden">
              <div className="flex items-center gap-4 px-5 py-4">
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: pInfo?.color ?? "#64748b" }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-200 font-mono">{fwd.name}</span>
                    <span className="text-xs text-slate-500 bg-slate-800 px-2 py-0.5 rounded">{pInfo?.label ?? fwd.provider}</span>
                    {STATUS_BADGE[fwd.status] ?? STATUS_BADGE.untested}
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">{fwd.protocol}://{fwd.host}{fwd.port ? `:${fwd.port}` : ""}{fwd.indexName ? ` / ${fwd.indexName}` : ""}</div>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 flex-shrink-0">
                  <span><Zap size={11} className="inline mr-0.5 text-cyan-500" />{fwd.totalForwarded} sent</span>
                  {fwd.errorCount > 0 && <span className="text-red-400"><XCircle size={11} className="inline mr-0.5" />{fwd.errorCount} errors</span>}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => toggle.mutate({ id: fwd.id, enabled: !fwd.enabled })} className={`p-1.5 rounded-lg transition-colors ${fwd.enabled ? "text-cyan-400 hover:text-cyan-300" : "text-slate-600 hover:text-slate-400"}`} title={fwd.enabled ? "Disable" : "Enable"}>
                    {fwd.enabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                  </button>
                  <button onClick={() => testConn(fwd.id)} disabled={tr?.loading} className="p-1.5 rounded-lg text-emerald-400 hover:text-emerald-300 hover:bg-emerald-900/20 transition-colors" title="Test connection">
                    {tr?.loading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                  </button>
                  <button onClick={() => { setExpandedEvents(expandedEvents === fwd.id ? null : fwd.id); setExpandedId(null); }} className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors" title="View events">
                    <Database size={15} />
                  </button>
                  <button onClick={() => setExpandedId(isExpanded ? null : fwd.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors" title="Send event">
                    <Send size={15} />
                  </button>
                  <button onClick={() => remove.mutate(fwd.id)} className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-900/20 transition-colors" title="Delete"><Trash2 size={15} /></button>
                </div>
              </div>

              {/* Test result */}
              {tr && !tr.loading && (
                <div className={`mx-5 mb-3 rounded-lg px-4 py-2 text-xs font-mono border ${tr.success ? "bg-green-900/20 border-green-700/30 text-green-400" : "bg-red-900/20 border-red-700/30 text-red-400"}`}>
                  {tr.success ? <><CheckCircle2 size={12} className="inline mr-1" />Connected! HTTP {tr.statusCode} in {tr.responseTimeMs}ms</> : <><XCircle size={12} className="inline mr-1" />Failed: {tr.error ?? `HTTP ${tr.statusCode}`}</>}
                </div>
              )}

              {/* Send event panel */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-slate-800 overflow-hidden">
                    <div className="p-5 grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="text-xs text-slate-400 font-mono">Message</label>
                        <input className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600 mt-1" value={sf.message} onChange={e => setSendForm(p => ({ ...p, [fwd.id]: { ...sf, message: e.target.value } }))} />
                      </div>
                      <div>
                        <label className="text-xs text-slate-400 font-mono">Severity</label>
                        <select className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600 mt-1" value={sf.severity} onChange={e => setSendForm(p => ({ ...p, [fwd.id]: { ...sf, severity: e.target.value } }))}>
                          {["debug", "info", "warning", "error", "critical"].map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-slate-400 font-mono">Event Type</label>
                        <input className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600 mt-1" value={sf.eventType} onChange={e => setSendForm(p => ({ ...p, [fwd.id]: { ...sf, eventType: e.target.value } }))} />
                      </div>
                      <div className="col-span-2 flex items-end">
                        <button onClick={() => sendEvent(fwd.id)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-sm font-semibold transition-colors">
                          <Send size={13} /> Send Event
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Event history */}
              <AnimatePresence>
                {expandedEvents === fwd.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-slate-800 overflow-hidden">
                    <div className="p-4">
                      <h4 className="text-xs font-mono text-cyan-400 mb-3">EVENT HISTORY ({events.length})</h4>
                      {events.length === 0 ? (
                        <p className="text-slate-500 text-xs text-center py-4">No events forwarded yet</p>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                          {events.map((ev: any) => (
                            <div key={ev.id} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-mono border ${ev.success ? "bg-green-900/10 border-green-900/30" : "bg-red-900/10 border-red-900/30"}`}>
                              {ev.success ? <CheckCircle2 size={11} className="text-green-400 flex-shrink-0" /> : <XCircle size={11} className="text-red-400 flex-shrink-0" />}
                              <span className="text-slate-400 flex-shrink-0">{new Date(ev.sentAt).toLocaleTimeString()}</span>
                              <span className={`px-1.5 py-0.5 rounded text-xs flex-shrink-0 ${ev.severity === "error" || ev.severity === "critical" ? "bg-red-900/30 text-red-400" : ev.severity === "warning" ? "bg-yellow-900/30 text-yellow-400" : "bg-slate-800 text-slate-400"}`}>{ev.severity}</span>
                              <span className="text-slate-300 truncate">{ev.message}</span>
                              {ev.responseCode && <span className="text-slate-500 flex-shrink-0 ml-auto">HTTP {ev.responseCode}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Add modal */}
      {showAdd && (
        <Modal title="Add Log Forwarder" onClose={() => setShowAdd(false)}>
          <div>
            <label className="block text-xs text-slate-400 mb-2 font-mono">PROVIDER</label>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map(p => (
                <button key={p.id} onClick={() => setSelectedProvider(p.id)} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-colors ${selectedProvider === p.id ? "border-cyan-600 bg-cyan-900/20" : "border-slate-700 bg-slate-800/50 hover:border-slate-600"}`}>
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.color }} />
                  <div><div className="text-xs font-mono font-medium text-slate-200">{p.label}</div><div className="text-xs text-slate-500">{p.desc}</div></div>
                </button>
              ))}
            </div>
          </div>
          <Input label="NAME" placeholder="e.g. Production SIEM" value={form.name} onChange={(e: any) => setForm(p => ({ ...p, name: e.target.value }))} />
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><Input label="HOST / URL" placeholder="logs.company.com" value={form.host} onChange={(e: any) => setForm(p => ({ ...p, host: e.target.value }))} /></div>
            <Input label="PORT" placeholder="9200" value={form.port} onChange={(e: any) => setForm(p => ({ ...p, port: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1 font-mono">PROTOCOL</label>
              <select className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600" value={form.protocol} onChange={e => setForm(p => ({ ...p, protocol: e.target.value }))}>
                {["https", "http", "tcp", "udp", "tls"].map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <Input label="INDEX / SOURCE CATEGORY" placeholder="noc-logs" value={form.indexName} onChange={(e: any) => setForm(p => ({ ...p, indexName: e.target.value }))} />
          </div>
          {(prov.authTypes.includes("apikey")) && <Input label="API KEY / TOKEN" type="password" placeholder="••••••••" value={form.apiKey} onChange={(e: any) => setForm(p => ({ ...p, apiKey: e.target.value }))} />}
          {(prov.authTypes.includes("basic")) && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="USERNAME" value={form.username} onChange={(e: any) => setForm(p => ({ ...p, username: e.target.value }))} />
              <Input label="PASSWORD" type="password" value={form.password} onChange={(e: any) => setForm(p => ({ ...p, password: e.target.value }))} />
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button onClick={handleCreate} disabled={!form.name || !form.host || create.isPending} className="flex-1 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm transition-colors disabled:opacity-50">
              {create.isPending ? "Adding..." : "Add Forwarder"}
            </button>
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-slate-700 text-slate-400 text-sm hover:text-slate-200">Cancel</button>
          </div>
        </Modal>
      )}
    </motion.div>
  );
}
