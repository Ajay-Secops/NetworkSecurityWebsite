import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Activity, Cpu, MemoryStick, Wifi, Server, TrendingUp, RefreshCcw, Sprout, AlertTriangle, CheckCircle2, WifiOff, HelpCircle } from "lucide-react";

const API = import.meta.env.BASE_URL.replace(/\/$/, "");

function useApi(url: string, opts?: any) {
  return useQuery({ queryKey: [url], queryFn: async () => { const r = await fetch(`${API}${url}`, { credentials: "include" }); if (!r.ok) throw new Error(await r.text()); return r.json(); }, refetchInterval: 30000, ...opts });
}

const COLORS = ["#00cccc", "#6366f1", "#f59e0b", "#22c55e", "#ef4444", "#a855f7", "#14b8a6", "#f97316"];

const STATUS_ICON: Record<string, any> = { online: <CheckCircle2 size={14} className="text-green-400" />, offline: <WifiOff size={14} className="text-red-400" />, unknown: <HelpCircle size={14} className="text-yellow-400" />, critical: <AlertTriangle size={14} className="text-red-500" /> };
const METRIC_COLORS: Record<string, string> = { cpu: "#ef4444", memory: "#f59e0b", bandwidth_in: "#00cccc", bandwidth_out: "#6366f1", latency: "#22c55e", packet_loss: "#f97316", connections: "#a855f7" };

function StatCard({ icon, label, value, sub, color = "cyan" }: { icon: any; label: string; value: string | number; sub?: string; color?: string }) {
  const colors: Record<string, string> = { cyan: "from-cyan-900/30 to-cyan-800/10 border-cyan-700/40", green: "from-green-900/30 to-green-800/10 border-green-700/40", red: "from-red-900/30 to-red-800/10 border-red-700/40", yellow: "from-yellow-900/30 to-yellow-800/10 border-yellow-700/40", purple: "from-purple-900/30 to-purple-800/10 border-purple-700/40" };
  return (
    <div className={`rounded-xl border bg-gradient-to-br ${colors[color] ?? colors.cyan} p-5 flex items-center gap-4`}>
      <div className="rounded-lg bg-black/30 p-3">{icon}</div>
      <div><div className="text-2xl font-bold font-mono" style={{ color: color === "cyan" ? "#00cccc" : undefined }}>{value}</div><div className="text-sm text-slate-400">{label}</div>{sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}</div>
    </div>
  );
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-cyan-700/40 bg-slate-900/95 p-3 text-xs font-mono shadow-xl">
      <p className="text-cyan-400 mb-1">{label}</p>
      {payload.map((p: any, i: number) => <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-bold">{typeof p.value === "number" ? p.value.toFixed(1) : p.value}</span></p>)}
    </div>
  );
}

export default function Analytics() {
  const qc = useQueryClient();
  const [activeDevice, setActiveDevice] = useState<number | null>(null);
  const [metricType, setMetricType] = useState("cpu");
  const [tab, setTab] = useState<"overview" | "devices" | "metrics">("overview");

  const { data: overview } = useApi("/api/analytics/overview");
  const { data: deviceStats } = useApi("/api/analytics/metrics/devices");
  const { data: metrics } = useApi(`/api/analytics/metrics?${activeDevice ? `deviceId=${activeDevice}&` : ""}type=${metricType}&hours=24`);

  const seed = useMutation({
    mutationFn: async () => { const r = await fetch(`${API}/api/analytics/seed`, { method: "POST", credentials: "include" }); return r.json(); },
    onSuccess: () => qc.invalidateQueries(),
  });

  const timeSeriesData = (() => {
    if (!metrics?.length) return [];
    const buckets: Record<string, { hour: string; values: number[] }> = {};
    metrics.forEach((m: any) => { const h = new Date(m.recordedAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }); if (!buckets[h]) buckets[h] = { hour: h, values: [] }; buckets[h].values.push(m.value); });
    return Object.values(buckets).slice(-24).map(b => ({ hour: b.hour, value: parseFloat((b.values.reduce((s: number, v: number) => s + v, 0) / b.values.length).toFixed(2)) }));
  })();

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: "Rajdhani, sans-serif", color: "#00cccc" }}>ANALYTICS</h1>
          <p className="text-slate-400 text-sm mt-1">Real-time metrics and performance analytics across all devices</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => seed.mutate()} disabled={seed.isPending} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-cyan-700/40 bg-cyan-900/20 text-cyan-400 text-sm hover:bg-cyan-800/30 transition-colors disabled:opacity-50">
            <Sprout size={14} />{seed.isPending ? "Seeding..." : "Seed Demo Data"}
          </button>
          <button onClick={() => qc.invalidateQueries()} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 text-sm hover:bg-slate-700 transition-colors">
            <RefreshCcw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Stat cards */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={<Server size={20} className="text-cyan-400" />} label="Total Devices" value={overview.devices.total ?? 0} color="cyan" />
          <StatCard icon={<CheckCircle2 size={20} className="text-green-400" />} label="Online" value={overview.devices.online ?? 0} sub={`${overview.totalCommands} commands run`} color="green" />
          <StatCard icon={<WifiOff size={20} className="text-red-400" />} label="Offline / Critical" value={(overview.devices.offline ?? 0) + (overview.devices.critical ?? 0)} color="red" />
          <StatCard icon={<Cpu size={20} className="text-yellow-400" />} label="Avg CPU / Memory" value={`${overview.avgCpu ?? 0}% / ${overview.avgMemory ?? 0}%`} sub={`${overview.metricsCount ?? 0} data points (24h)`} color="yellow" />
        </div>
      )}

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-slate-800">
        {(["overview", "devices", "metrics"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${tab === t ? "border-cyan-500 text-cyan-400" : "border-transparent text-slate-400 hover:text-slate-200"}`}>{t}</button>
        ))}
      </div>

      {/* Overview tab */}
      {tab === "overview" && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Device type distribution */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-5">
            <h3 className="text-sm font-semibold text-cyan-400 mb-4 font-mono">DEVICE TYPE DISTRIBUTION</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={overview.typeDist} dataKey="count" nameKey="type" cx="50%" cy="50%" outerRadius={80} label={({ type, percent }) => `${type} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {overview.typeDist.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Commands by hour */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-5">
            <h3 className="text-sm font-semibold text-cyan-400 mb-4 font-mono">COMMAND ACTIVITY (24H)</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={overview.commandsByHour}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 10 }} tickFormatter={h => `${h}h`} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" fill="#00cccc" radius={[3, 3, 0, 0]} name="Commands" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Vendor distribution */}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold text-cyan-400 mb-4 font-mono">VENDOR DISTRIBUTION</h3>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={overview.vendorDist} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis type="category" dataKey="vendor" tick={{ fill: "#94a3b8", fontSize: 11 }} width={90} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" fill="#6366f1" radius={[0, 3, 3, 0]} name="Devices" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Devices tab */}
      {tab === "devices" && (
        <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                {["Device", "Type", "Status", "Vendor", "IP", "CPU %", "Memory %", "Latency", "BW In", "BW Out"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-mono text-cyan-400/70">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(deviceStats ?? []).map((d: any) => (
                <tr key={d.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer" onClick={() => { setActiveDevice(d.id); setTab("metrics"); }}>
                  <td className="px-4 py-3 font-mono font-medium text-slate-200">{d.name}</td>
                  <td className="px-4 py-3 text-slate-400 capitalize">{d.type}</td>
                  <td className="px-4 py-3"><span className="flex items-center gap-1">{STATUS_ICON[d.status] ?? STATUS_ICON.unknown}<span className="text-xs capitalize text-slate-300">{d.status}</span></span></td>
                  <td className="px-4 py-3 text-slate-400">{d.vendor}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{d.ipAddress}</td>
                  <td className="px-4 py-3"><MetricBar value={d.cpu} color="#ef4444" /></td>
                  <td className="px-4 py-3"><MetricBar value={d.memory} color="#f59e0b" /></td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{d.latency != null ? `${d.latency.toFixed(1)} ms` : "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-400">{d.bandwidthIn != null ? `${d.bandwidthIn.toFixed(0)} Mbps` : "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-indigo-400">{d.bandwidthOut != null ? `${d.bandwidthOut.toFixed(0)} Mbps` : "—"}</td>
                </tr>
              ))}
              {!deviceStats?.length && <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-500 text-sm">No data — click "Seed Demo Data" to populate metrics</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Metrics tab */}
      {tab === "metrics" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center">
            <select value={activeDevice ?? ""} onChange={e => setActiveDevice(e.target.value ? parseInt(e.target.value) : null)} className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-600">
              <option value="">All Devices</option>
              {(deviceStats ?? []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <div className="flex gap-1 flex-wrap">
              {Object.keys(METRIC_COLORS).map(mt => (
                <button key={mt} onClick={() => setMetricType(mt)} className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${metricType === mt ? "text-white border" : "text-slate-400 border border-slate-700 hover:border-slate-600"}`} style={metricType === mt ? { background: METRIC_COLORS[mt] + "33", borderColor: METRIC_COLORS[mt] } : undefined}>{mt.replace(/_/g, " ")}</button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-5">
            <h3 className="text-sm font-semibold mb-4 font-mono" style={{ color: METRIC_COLORS[metricType] }}>{metricType.replace(/_/g, " ").toUpperCase()} — 24H TREND</h3>
            {timeSeriesData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={timeSeriesData}>
                  <defs>
                    <linearGradient id="metricGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={METRIC_COLORS[metricType]} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={METRIC_COLORS[metricType]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="value" stroke={METRIC_COLORS[metricType]} fill="url(#metricGrad)" strokeWidth={2} name={metricType.replace(/_/g, " ")} dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500 text-sm">No metrics available — seed demo data first</div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}

function MetricBar({ value, color }: { value: number | null; color: string }) {
  if (value == null) return <span className="text-slate-600 font-mono text-xs">—</span>;
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, opacity: 0.8 }} />
      </div>
      <span className="text-xs font-mono text-slate-300">{value.toFixed(0)}%</span>
    </div>
  );
}
