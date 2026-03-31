import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe, Network, Server, Plus, Trash2, Edit2, X, Check,
  ChevronRight, ChevronDown, Database, Wifi, AlertCircle,
  RefreshCw, Search, Filter, Copy, ExternalLink,
  Link2, PlayCircle, Clock, CheckCircle, XCircle, Eye, EyeOff,
  Send, Terminal, Plug, Settings2, ChevronUp
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const api = (path: string) => `${BASE}${path}`;

type Tab = "dns" | "dhcp" | "ipam" | "api";

// ─── shared helpers ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: { label: string; value: number | string; sub?: string; color?: string }) {
  return (
    <div className="glass-panel p-4 rounded-xl border border-border/50">
      <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
      <p className={cn("text-2xl font-display font-bold", color ?? "text-primary")}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

function Badge({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium", color ?? "bg-primary/10 text-primary border border-primary/20")}>
      {children}
    </span>
  );
}

function statusColor(status: string) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
    disabled: "bg-muted/50 text-muted-foreground border border-border",
    error: "bg-red-500/10 text-red-400 border border-red-500/20",
    exhausted: "bg-amber-500/10 text-amber-400 border border-amber-500/20",
    reserved: "bg-blue-500/10 text-blue-400 border border-blue-500/20",
    planning: "bg-purple-500/10 text-purple-400 border border-purple-500/20",
    deprecated: "bg-muted/50 text-muted-foreground border border-border",
    dynamic: "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20",
    reservation: "bg-violet-500/10 text-violet-400 border border-violet-500/20",
    primary: "bg-primary/10 text-primary border border-primary/20",
    secondary: "bg-blue-500/10 text-blue-400 border border-blue-500/20",
    stub: "bg-amber-500/10 text-amber-400 border border-amber-500/20",
    forward: "bg-purple-500/10 text-purple-400 border border-purple-500/20",
  };
  return map[status] ?? "bg-muted/50 text-muted-foreground border border-border";
}

function UtilBar({ used, total }: { used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const color = pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-primary";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-mono text-muted-foreground w-10 text-right">{pct}%</span>
    </div>
  );
}

// ─── modal helper ─────────────────────────────────────────────────────────────

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative z-10 w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl p-6 mx-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-display font-bold text-lg text-foreground">{title}</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded"><X size={18} /></button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-2 bg-secondary border border-border rounded-lg text-sm font-mono text-foreground focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/50";
const selectCls = "w-full px-3 py-2 bg-secondary border border-border rounded-lg text-sm font-mono text-foreground focus:outline-none focus:border-primary/50";

// ─── DNS Tab ──────────────────────────────────────────────────────────────────

function DnsTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [selectedZone, setSelectedZone] = useState<number | null>(null);
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [editZone, setEditZone] = useState<Record<string, string> | null>(null);
  const [editRecord, setEditRecord] = useState<Record<string, string> | null>(null);
  const [zoneForm, setZoneForm] = useState({ name: "", type: "primary", primaryNs: "", adminEmail: "", ttl: "300", notes: "" });
  const [recordForm, setRecordForm] = useState({ name: "", type: "A", value: "", ttl: "300", priority: "", comment: "" });

  const { data: zones = [], isLoading } = useQuery<any[]>({ queryKey: ["/ddi/dns/zones"], queryFn: () => fetch(api("/api/ddi/dns/zones"), { credentials: "include" }).then(r => r.json()) });
  const { data: zoneDetail } = useQuery<any>({ queryKey: ["/ddi/dns/zones", selectedZone], enabled: !!selectedZone, queryFn: () => fetch(api(`/api/ddi/dns/zones/${selectedZone}`), { credentials: "include" }).then(r => r.json()) });

  const createZone = useMutation({ mutationFn: (data: object) => fetch(api("/api/ddi/dns/zones"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dns/zones"] }); setShowZoneModal(false); toast({ title: "Zone created" }); } });
  const deleteZone = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/dns/zones/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dns/zones"] }); setSelectedZone(null); } });
  const createRecord = useMutation({ mutationFn: (data: object) => fetch(api(`/api/ddi/dns/zones/${selectedZone}/records`), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dns/zones", selectedZone] }); setShowRecordModal(false); toast({ title: "Record added" }); } });
  const deleteRecord = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/dns/records/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dns/zones", selectedZone] }); } });

  const filtered = zones.filter(z => z.name.toLowerCase().includes(search.toLowerCase()));

  const recordTypes = ["A", "AAAA", "CNAME", "MX", "PTR", "TXT", "NS", "SRV", "SOA", "CAA"];

  return (
    <div className="flex gap-4 h-full">
      {/* Zone list */}
      <div className="w-72 flex-shrink-0 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input placeholder="Search zones..." value={search} onChange={e => setSearch(e.target.value)} className={cn(inputCls, "pl-8 text-xs")} />
          </div>
          <button onClick={() => setShowZoneModal(true)} className="flex items-center gap-1 px-3 py-2 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
            <Plus size={13} /> Add
          </button>
        </div>
        {isLoading ? (
          <div className="text-center text-muted-foreground text-sm font-mono py-8 animate-pulse">LOADING...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm font-mono py-8">No zones found</div>
        ) : (
          filtered.map(zone => (
            <button key={zone.id} onClick={() => setSelectedZone(zone.id)} className={cn("w-full text-left p-3 rounded-xl border transition-all", selectedZone === zone.id ? "border-primary/50 bg-primary/5" : "border-border/50 bg-card hover:border-primary/30")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-sm text-foreground truncate">{zone.name}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Badge color={statusColor(zone.type)}>{zone.type}</Badge>
                    <Badge color={statusColor(zone.status)}>{zone.status}</Badge>
                  </div>
                </div>
                <button onClick={e => { e.stopPropagation(); deleteZone.mutate(zone.id); }} className="text-muted-foreground hover:text-red-400 mt-0.5 flex-shrink-0"><Trash2 size={13} /></button>
              </div>
              <p className="text-xs text-muted-foreground font-mono mt-1">Serial: {zone.serial}</p>
            </button>
          ))
        )}
      </div>

      {/* Zone detail / records */}
      <div className="flex-1 min-w-0">
        {!selectedZone ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Globe size={40} className="opacity-30" />
            <p className="font-mono text-sm">Select a zone to manage its records</p>
          </div>
        ) : !zoneDetail ? (
          <div className="text-center font-mono text-muted-foreground animate-pulse py-16">LOADING_RECORDS...</div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-foreground">{zoneDetail.name}</h3>
                <p className="text-xs font-mono text-muted-foreground">{zoneDetail.records?.length ?? 0} records · TTL {zoneDetail.ttl}s</p>
              </div>
              <button onClick={() => setShowRecordModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
                <Plus size={13} /> Add Record
              </button>
            </div>

            <div className="glass-panel rounded-xl border border-border/50 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50">
                    {["Name", "Type", "Value", "TTL", ""].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-mono uppercase text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(zoneDetail.records ?? []).length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-8 text-muted-foreground text-sm font-mono">No records — add one above</td></tr>
                  ) : (zoneDetail.records ?? []).map((rec: any) => (
                    <tr key={rec.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-foreground">{rec.name}</td>
                      <td className="px-4 py-2.5"><Badge>{rec.type}</Badge></td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground max-w-[200px] truncate">{rec.value}</td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground">{rec.ttl}s</td>
                      <td className="px-4 py-2.5 text-right">
                        <button onClick={() => deleteRecord.mutate(rec.id)} className="text-muted-foreground hover:text-red-400 transition-colors"><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showZoneModal && (
          <Modal title="Add DNS Zone" onClose={() => setShowZoneModal(false)}>
            <div className="space-y-4">
              <Field label="Zone Name"><input className={inputCls} placeholder="example.com" value={zoneForm.name} onChange={e => setZoneForm(f => ({ ...f, name: e.target.value }))} /></Field>
              <Field label="Type">
                <select className={selectCls} value={zoneForm.type} onChange={e => setZoneForm(f => ({ ...f, type: e.target.value }))}>
                  {["primary", "secondary", "stub", "forward"].map(t => <option key={t}>{t}</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Primary NS"><input className={inputCls} placeholder="ns1.example.com" value={zoneForm.primaryNs} onChange={e => setZoneForm(f => ({ ...f, primaryNs: e.target.value }))} /></Field>
                <Field label="Admin Email"><input className={inputCls} placeholder="admin@example.com" value={zoneForm.adminEmail} onChange={e => setZoneForm(f => ({ ...f, adminEmail: e.target.value }))} /></Field>
              </div>
              <Field label="Default TTL (s)"><input className={inputCls} type="number" value={zoneForm.ttl} onChange={e => setZoneForm(f => ({ ...f, ttl: e.target.value }))} /></Field>
              <Field label="Notes"><textarea className={cn(inputCls, "resize-none h-16")} value={zoneForm.notes} onChange={e => setZoneForm(f => ({ ...f, notes: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowZoneModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm hover:bg-muted transition-colors">Cancel</button>
                <button onClick={() => createZone.mutate({ name: zoneForm.name, type: zoneForm.type, primaryNs: zoneForm.primaryNs || null, adminEmail: zoneForm.adminEmail || null, ttl: parseInt(zoneForm.ttl), notes: zoneForm.notes || null })} disabled={!zoneForm.name || createZone.isPending} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold hover:bg-primary/80 transition-colors disabled:opacity-50">
                  {createZone.isPending ? "Creating..." : "Create Zone"}
                </button>
              </div>
            </div>
          </Modal>
        )}
        {showRecordModal && (
          <Modal title="Add DNS Record" onClose={() => setShowRecordModal(false)}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name"><input className={inputCls} placeholder="@ or subdomain" value={recordForm.name} onChange={e => setRecordForm(f => ({ ...f, name: e.target.value }))} /></Field>
                <Field label="Type">
                  <select className={selectCls} value={recordForm.type} onChange={e => setRecordForm(f => ({ ...f, type: e.target.value }))}>
                    {recordTypes.map(t => <option key={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Value"><input className={inputCls} placeholder="192.168.1.1 or target hostname" value={recordForm.value} onChange={e => setRecordForm(f => ({ ...f, value: e.target.value }))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="TTL (s)"><input className={inputCls} type="number" value={recordForm.ttl} onChange={e => setRecordForm(f => ({ ...f, ttl: e.target.value }))} /></Field>
                {["MX", "SRV"].includes(recordForm.type) && (
                  <Field label="Priority"><input className={inputCls} type="number" placeholder="10" value={recordForm.priority} onChange={e => setRecordForm(f => ({ ...f, priority: e.target.value }))} /></Field>
                )}
              </div>
              <Field label="Comment"><input className={inputCls} placeholder="Optional" value={recordForm.comment} onChange={e => setRecordForm(f => ({ ...f, comment: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowRecordModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm hover:bg-muted transition-colors">Cancel</button>
                <button onClick={() => createRecord.mutate({ name: recordForm.name, type: recordForm.type, value: recordForm.value, ttl: parseInt(recordForm.ttl), priority: recordForm.priority ? parseInt(recordForm.priority) : null, comment: recordForm.comment || null })} disabled={!recordForm.name || !recordForm.value || createRecord.isPending} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold hover:bg-primary/80 transition-colors disabled:opacity-50">
                  {createRecord.isPending ? "Adding..." : "Add Record"}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── DHCP Tab ─────────────────────────────────────────────────────────────────

function DhcpTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedScope, setSelectedScope] = useState<number | null>(null);
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [showLeaseModal, setShowLeaseModal] = useState(false);
  const [scopeForm, setScopeForm] = useState({ name: "", subnet: "", subnetMask: "255.255.255.0", rangeStart: "", rangeEnd: "", gateway: "", dnsServers: "", domainName: "", leaseTime: "86400", description: "" });
  const [leaseForm, setLeaseForm] = useState({ ipAddress: "", macAddress: "", hostname: "", type: "reservation", description: "" });

  const { data: scopes = [], isLoading } = useQuery<any[]>({ queryKey: ["/ddi/dhcp/scopes"], queryFn: () => fetch(api("/api/ddi/dhcp/scopes"), { credentials: "include" }).then(r => r.json()) });
  const { data: scopeDetail } = useQuery<any>({ queryKey: ["/ddi/dhcp/scopes", selectedScope], enabled: !!selectedScope, queryFn: () => fetch(api(`/api/ddi/dhcp/scopes/${selectedScope}`), { credentials: "include" }).then(r => r.json()) });

  const createScope = useMutation({ mutationFn: (data: object) => fetch(api("/api/ddi/dhcp/scopes"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dhcp/scopes"] }); setShowScopeModal(false); toast({ title: "DHCP scope created" }); } });
  const deleteScope = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/dhcp/scopes/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dhcp/scopes"] }); setSelectedScope(null); } });
  const createLease = useMutation({ mutationFn: (data: object) => fetch(api(`/api/ddi/dhcp/scopes/${selectedScope}/leases`), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dhcp/scopes", selectedScope] }); setShowLeaseModal(false); toast({ title: "Lease added" }); } });
  const deleteLease = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/dhcp/leases/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/dhcp/scopes", selectedScope] }); } });

  function ipToInt(ip: string) { return ip.split(".").reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0; }
  function scopeCapacity(scope: any) {
    try {
      const total = (ipToInt(scope.rangeEnd) - ipToInt(scope.rangeStart)) + 1;
      return { total, used: scope.leaseCount ?? 0 };
    } catch { return { total: 0, used: 0 }; }
  }

  return (
    <div className="flex gap-4 h-full">
      {/* Scope list */}
      <div className="w-80 flex-shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Scopes ({scopes.length})</p>
          <button onClick={() => setShowScopeModal(true)} className="flex items-center gap-1 px-3 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
            <Plus size={13} /> New
          </button>
        </div>
        {isLoading ? (
          <div className="text-center text-muted-foreground text-sm font-mono py-8 animate-pulse">LOADING...</div>
        ) : scopes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <Wifi size={28} className="opacity-30" />
            <p className="text-sm font-mono">No DHCP scopes</p>
          </div>
        ) : (
          scopes.map((scope: any) => {
            const { total, used } = scopeCapacity(scope);
            return (
              <button key={scope.id} onClick={() => setSelectedScope(scope.id)} className={cn("w-full text-left p-3 rounded-xl border transition-all", selectedScope === scope.id ? "border-primary/50 bg-primary/5" : "border-border/50 bg-card hover:border-primary/30")}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <p className="font-mono text-sm text-foreground">{scope.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{scope.subnet}/{scope.subnetMask}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge color={statusColor(scope.status)}>{scope.status}</Badge>
                    <button onClick={e => { e.stopPropagation(); deleteScope.mutate(scope.id); }} className="text-muted-foreground hover:text-red-400"><Trash2 size={12} /></button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground font-mono mb-1.5">{scope.rangeStart} – {scope.rangeEnd}</p>
                <UtilBar used={used} total={total} />
                <p className="text-xs text-muted-foreground mt-1">{used}/{total} leases</p>
              </button>
            );
          })
        )}
      </div>

      {/* Scope detail */}
      <div className="flex-1 min-w-0">
        {!selectedScope ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Wifi size={40} className="opacity-30" />
            <p className="font-mono text-sm">Select a scope to manage leases</p>
          </div>
        ) : !scopeDetail ? (
          <div className="text-center font-mono text-muted-foreground animate-pulse py-16">LOADING_LEASES...</div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-foreground">{scopeDetail.name}</h3>
                <div className="flex items-center gap-3 mt-1 text-xs font-mono text-muted-foreground">
                  <span>Subnet: {scopeDetail.subnet}</span>
                  <span>Range: {scopeDetail.rangeStart} – {scopeDetail.rangeEnd}</span>
                  {scopeDetail.gateway && <span>GW: {scopeDetail.gateway}</span>}
                </div>
              </div>
              <button onClick={() => setShowLeaseModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
                <Plus size={13} /> Add Reservation
              </button>
            </div>

            {scopeDetail.dnsServers && (
              <div className="glass-panel rounded-lg border border-border/50 p-3 text-xs font-mono text-muted-foreground">
                DNS: {scopeDetail.dnsServers} · Domain: {scopeDetail.domainName ?? "—"} · Lease: {scopeDetail.leaseTime}s
              </div>
            )}

            <div className="glass-panel rounded-xl border border-border/50 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50">
                    {["IP Address", "MAC Address", "Hostname", "Type", "Expires", ""].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-mono uppercase text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(scopeDetail.leases ?? []).length === 0 ? (
                    <tr><td colSpan={6} className="text-center py-8 text-muted-foreground text-sm font-mono">No leases — add a reservation above</td></tr>
                  ) : (scopeDetail.leases ?? []).map((lease: any) => (
                    <tr key={lease.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-primary">{lease.ipAddress}</td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground text-xs">{lease.macAddress}</td>
                      <td className="px-4 py-2.5 font-mono text-foreground">{lease.hostname ?? "—"}</td>
                      <td className="px-4 py-2.5"><Badge color={statusColor(lease.type)}>{lease.type}</Badge></td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground text-xs">{lease.expiresAt ? new Date(lease.expiresAt).toLocaleDateString() : "∞"}</td>
                      <td className="px-4 py-2.5 text-right"><button onClick={() => deleteLease.mutate(lease.id)} className="text-muted-foreground hover:text-red-400"><Trash2 size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showScopeModal && (
          <Modal title="New DHCP Scope" onClose={() => setShowScopeModal(false)}>
            <div className="space-y-3">
              <Field label="Name"><input className={inputCls} placeholder="Corporate LAN" value={scopeForm.name} onChange={e => setScopeForm(f => ({ ...f, name: e.target.value }))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Subnet"><input className={inputCls} placeholder="192.168.1.0" value={scopeForm.subnet} onChange={e => setScopeForm(f => ({ ...f, subnet: e.target.value }))} /></Field>
                <Field label="Subnet Mask"><input className={inputCls} placeholder="255.255.255.0" value={scopeForm.subnetMask} onChange={e => setScopeForm(f => ({ ...f, subnetMask: e.target.value }))} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Range Start"><input className={inputCls} placeholder="192.168.1.10" value={scopeForm.rangeStart} onChange={e => setScopeForm(f => ({ ...f, rangeStart: e.target.value }))} /></Field>
                <Field label="Range End"><input className={inputCls} placeholder="192.168.1.254" value={scopeForm.rangeEnd} onChange={e => setScopeForm(f => ({ ...f, rangeEnd: e.target.value }))} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Default Gateway"><input className={inputCls} placeholder="192.168.1.1" value={scopeForm.gateway} onChange={e => setScopeForm(f => ({ ...f, gateway: e.target.value }))} /></Field>
                <Field label="Lease Time (s)"><input className={inputCls} type="number" value={scopeForm.leaseTime} onChange={e => setScopeForm(f => ({ ...f, leaseTime: e.target.value }))} /></Field>
              </div>
              <Field label="DNS Servers"><input className={inputCls} placeholder="8.8.8.8, 8.8.4.4" value={scopeForm.dnsServers} onChange={e => setScopeForm(f => ({ ...f, dnsServers: e.target.value }))} /></Field>
              <Field label="Domain Name"><input className={inputCls} placeholder="corp.local" value={scopeForm.domainName} onChange={e => setScopeForm(f => ({ ...f, domainName: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowScopeModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm">Cancel</button>
                <button disabled={!scopeForm.name || !scopeForm.subnet || !scopeForm.rangeStart || createScope.isPending} onClick={() => createScope.mutate({ name: scopeForm.name, subnet: scopeForm.subnet, subnetMask: scopeForm.subnetMask, rangeStart: scopeForm.rangeStart, rangeEnd: scopeForm.rangeEnd, gateway: scopeForm.gateway || null, dnsServers: scopeForm.dnsServers || null, domainName: scopeForm.domainName || null, leaseTime: parseInt(scopeForm.leaseTime) })} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold disabled:opacity-50">
                  {createScope.isPending ? "Creating..." : "Create Scope"}
                </button>
              </div>
            </div>
          </Modal>
        )}
        {showLeaseModal && (
          <Modal title="Add Reservation / Lease" onClose={() => setShowLeaseModal(false)}>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="IP Address"><input className={inputCls} placeholder="192.168.1.50" value={leaseForm.ipAddress} onChange={e => setLeaseForm(f => ({ ...f, ipAddress: e.target.value }))} /></Field>
                <Field label="MAC Address"><input className={inputCls} placeholder="AA:BB:CC:DD:EE:FF" value={leaseForm.macAddress} onChange={e => setLeaseForm(f => ({ ...f, macAddress: e.target.value }))} /></Field>
              </div>
              <Field label="Hostname"><input className={inputCls} placeholder="workstation-01" value={leaseForm.hostname} onChange={e => setLeaseForm(f => ({ ...f, hostname: e.target.value }))} /></Field>
              <Field label="Type">
                <select className={selectCls} value={leaseForm.type} onChange={e => setLeaseForm(f => ({ ...f, type: e.target.value }))}>
                  <option value="reservation">Reservation (static)</option>
                  <option value="dynamic">Dynamic</option>
                </select>
              </Field>
              <Field label="Description"><input className={inputCls} placeholder="Optional" value={leaseForm.description} onChange={e => setLeaseForm(f => ({ ...f, description: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowLeaseModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm">Cancel</button>
                <button disabled={!leaseForm.ipAddress || !leaseForm.macAddress || createLease.isPending} onClick={() => createLease.mutate({ ipAddress: leaseForm.ipAddress, macAddress: leaseForm.macAddress, hostname: leaseForm.hostname || null, type: leaseForm.type, description: leaseForm.description || null })} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold disabled:opacity-50">
                  {createLease.isPending ? "Adding..." : "Add Lease"}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── IPAM Tab ─────────────────────────────────────────────────────────────────

function IpamTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showSubnetModal, setShowSubnetModal] = useState(false);
  const [blockForm, setBlockForm] = useState({ name: "", cidr: "", description: "", location: "", rir: "" });
  const [subnetForm, setSubnetForm] = useState({ name: "", cidr: "", gateway: "", vlan: "", site: "", role: "", description: "", usedIps: "0" });

  const { data: blocks = [], isLoading: loadingBlocks } = useQuery<any[]>({ queryKey: ["/ddi/ipam/blocks"], queryFn: () => fetch(api("/api/ddi/ipam/blocks"), { credentials: "include" }).then(r => r.json()) });
  const { data: subnets = [], isLoading: loadingSubnets } = useQuery<any[]>({ queryKey: ["/ddi/ipam/subnets", selectedBlock], queryFn: () => fetch(api(`/api/ddi/ipam/subnets?blockId=${selectedBlock}`), { credentials: "include" }).then(r => r.json()), enabled: !!selectedBlock });
  const { data: allSubnets = [] } = useQuery<any[]>({ queryKey: ["/ddi/ipam/subnets"], queryFn: () => fetch(api("/api/ddi/ipam/subnets"), { credentials: "include" }).then(r => r.json()), enabled: !selectedBlock });

  const createBlock = useMutation({ mutationFn: (data: object) => fetch(api("/api/ddi/ipam/blocks"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/ipam/blocks"] }); setShowBlockModal(false); toast({ title: "IP block created" }); } });
  const deleteBlock = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/ipam/blocks/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/ipam/blocks"] }); setSelectedBlock(null); } });
  const createSubnet = useMutation({ mutationFn: (data: object) => fetch(api("/api/ddi/ipam/subnets"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/ipam/subnets", selectedBlock] }); qc.invalidateQueries({ queryKey: ["/ddi/ipam/subnets"] }); setShowSubnetModal(false); toast({ title: "Subnet added" }); } });
  const deleteSubnet = useMutation({ mutationFn: (id: number) => fetch(api(`/api/ddi/ipam/subnets/${id}`), { method: "DELETE", credentials: "include" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/ipam/subnets", selectedBlock] }); qc.invalidateQueries({ queryKey: ["/ddi/ipam/subnets"] }); } });

  const displayedSubnets = selectedBlock ? subnets : allSubnets;

  const subnetRoles = ["Server Farm", "Management", "DMZ", "Guest", "IoT", "Production", "Development", "Storage", "Voice", "Video", "Other"];

  return (
    <div className="flex gap-4 h-full">
      {/* IP Blocks */}
      <div className="w-64 flex-shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Blocks ({blocks.length})</p>
          <button onClick={() => setShowBlockModal(true)} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
            <Plus size={12} /> New
          </button>
        </div>
        <button onClick={() => setSelectedBlock(null)} className={cn("w-full text-left px-3 py-2 rounded-lg border text-xs font-mono transition-all", !selectedBlock ? "border-primary/50 bg-primary/5 text-primary" : "border-border/50 text-muted-foreground hover:border-border")}>
          All Subnets
        </button>
        {loadingBlocks ? (
          <div className="text-center text-muted-foreground text-xs font-mono animate-pulse py-4">LOADING...</div>
        ) : blocks.map((block: any) => (
          <button key={block.id} onClick={() => setSelectedBlock(block.id)} className={cn("w-full text-left p-3 rounded-xl border transition-all", selectedBlock === block.id ? "border-primary/50 bg-primary/5" : "border-border/50 bg-card hover:border-primary/30")}>
            <div className="flex items-start justify-between gap-1 mb-1">
              <p className="font-mono text-xs text-foreground font-bold">{block.cidr}</p>
              <button onClick={e => { e.stopPropagation(); deleteBlock.mutate(block.id); }} className="text-muted-foreground hover:text-red-400"><Trash2 size={11} /></button>
            </div>
            <p className="text-xs text-muted-foreground truncate">{block.name}</p>
            <div className="flex items-center gap-1.5 mt-1.5">
              <Badge color={statusColor(block.status)}>{block.status}</Badge>
              {block.rir && <span className="text-[10px] font-mono text-muted-foreground">{block.rir}</span>}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{block.subnetCount} subnets</p>
          </button>
        ))}
      </div>

      {/* Subnet grid */}
      <div className="flex-1 min-w-0 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-mono text-sm text-muted-foreground">{displayedSubnets.length} subnets{selectedBlock ? ` in block` : " total"}</p>
          <button onClick={() => setShowSubnetModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
            <Plus size={13} /> Add Subnet
          </button>
        </div>

        {loadingSubnets ? (
          <div className="text-center font-mono text-muted-foreground animate-pulse py-12">LOADING_SUBNETS...</div>
        ) : displayedSubnets.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
            <Network size={40} className="opacity-30" />
            <p className="font-mono text-sm">No subnets — add one above</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {displayedSubnets.map((subnet: any) => (
              <div key={subnet.id} className="glass-panel rounded-xl border border-border/50 p-4 hover:border-primary/30 transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-sm font-bold text-primary">{subnet.cidr}</p>
                      {subnet.vlan && <span className="text-xs font-mono text-muted-foreground bg-secondary px-1.5 py-0.5 rounded">VLAN {subnet.vlan}</span>}
                    </div>
                    <p className="text-xs text-foreground mt-0.5">{subnet.name}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge color={statusColor(subnet.status)}>{subnet.status}</Badge>
                    <button onClick={() => deleteSubnet.mutate(subnet.id)} className="text-muted-foreground hover:text-red-400"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="mb-2">
                  <UtilBar used={subnet.usedIps} total={subnet.totalIps} />
                  <p className="text-xs text-muted-foreground mt-1 font-mono">{subnet.usedIps}/{subnet.totalIps} IPs used</p>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground font-mono">
                  {subnet.gateway && <span>GW: {subnet.gateway}</span>}
                  {subnet.site && <span>Site: {subnet.site}</span>}
                  {subnet.role && <span>Role: {subnet.role}</span>}
                </div>
                {subnet.description && <p className="text-xs text-muted-foreground mt-2 border-t border-border/30 pt-2">{subnet.description}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {showBlockModal && (
          <Modal title="New IP Block" onClose={() => setShowBlockModal(false)}>
            <div className="space-y-3">
              <Field label="Name"><input className={inputCls} placeholder="Corporate Supernet" value={blockForm.name} onChange={e => setBlockForm(f => ({ ...f, name: e.target.value }))} /></Field>
              <Field label="CIDR"><input className={inputCls} placeholder="10.0.0.0/8" value={blockForm.cidr} onChange={e => setBlockForm(f => ({ ...f, cidr: e.target.value }))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Location"><input className={inputCls} placeholder="HQ / DC1" value={blockForm.location} onChange={e => setBlockForm(f => ({ ...f, location: e.target.value }))} /></Field>
                <Field label="RIR"><input className={inputCls} placeholder="ARIN / RIPE" value={blockForm.rir} onChange={e => setBlockForm(f => ({ ...f, rir: e.target.value }))} /></Field>
              </div>
              <Field label="Description"><textarea className={cn(inputCls, "resize-none h-16")} value={blockForm.description} onChange={e => setBlockForm(f => ({ ...f, description: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowBlockModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm">Cancel</button>
                <button disabled={!blockForm.name || !blockForm.cidr || createBlock.isPending} onClick={() => createBlock.mutate({ name: blockForm.name, cidr: blockForm.cidr, description: blockForm.description || null, location: blockForm.location || null, rir: blockForm.rir || null })} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold disabled:opacity-50">
                  {createBlock.isPending ? "Creating..." : "Create Block"}
                </button>
              </div>
            </div>
          </Modal>
        )}
        {showSubnetModal && (
          <Modal title="Add Subnet" onClose={() => setShowSubnetModal(false)}>
            <div className="space-y-3">
              <Field label="Name"><input className={inputCls} placeholder="Server VLAN" value={subnetForm.name} onChange={e => setSubnetForm(f => ({ ...f, name: e.target.value }))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="CIDR"><input className={inputCls} placeholder="10.1.0.0/24" value={subnetForm.cidr} onChange={e => setSubnetForm(f => ({ ...f, cidr: e.target.value }))} /></Field>
                <Field label="Gateway"><input className={inputCls} placeholder="10.1.0.1" value={subnetForm.gateway} onChange={e => setSubnetForm(f => ({ ...f, gateway: e.target.value }))} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="VLAN ID"><input className={inputCls} type="number" placeholder="100" value={subnetForm.vlan} onChange={e => setSubnetForm(f => ({ ...f, vlan: e.target.value }))} /></Field>
                <Field label="Used IPs"><input className={inputCls} type="number" placeholder="0" value={subnetForm.usedIps} onChange={e => setSubnetForm(f => ({ ...f, usedIps: e.target.value }))} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Site"><input className={inputCls} placeholder="HQ / Branch" value={subnetForm.site} onChange={e => setSubnetForm(f => ({ ...f, site: e.target.value }))} /></Field>
                <Field label="Role">
                  <select className={selectCls} value={subnetForm.role} onChange={e => setSubnetForm(f => ({ ...f, role: e.target.value }))}>
                    <option value="">— Select —</option>
                    {subnetRoles.map(r => <option key={r}>{r}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Description"><textarea className={cn(inputCls, "resize-none h-16")} value={subnetForm.description} onChange={e => setSubnetForm(f => ({ ...f, description: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowSubnetModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm">Cancel</button>
                <button disabled={!subnetForm.name || !subnetForm.cidr || createSubnet.isPending} onClick={() => createSubnet.mutate({ name: subnetForm.name, cidr: subnetForm.cidr, blockId: selectedBlock, gateway: subnetForm.gateway || null, vlan: subnetForm.vlan ? parseInt(subnetForm.vlan) : null, site: subnetForm.site || null, role: subnetForm.role || null, description: subnetForm.description || null, usedIps: parseInt(subnetForm.usedIps) || 0 })} className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold disabled:opacity-50">
                  {createSubnet.isPending ? "Adding..." : "Add Subnet"}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── DDI API Tab ──────────────────────────────────────────────────────────────

const PROVIDERS: { id: string; label: string; color: string; desc: string; docsUrl: string; defaultEndpoints: string[] }[] = [
  { id: "infoblox", label: "Infoblox NIOS", color: "text-blue-400", desc: "WAPI v2.x REST API", docsUrl: "https://ipam.phenixid.se/wapidoc/", defaultEndpoints: ["wapi/v2.1/record:a", "wapi/v2.1/network", "wapi/v2.1/zone_auth", "wapi/v2.1/fixedaddress"] },
  { id: "phpipam", label: "phpIPAM", color: "text-green-400", desc: "phpIPAM REST API", docsUrl: "https://phpipam.net/api/api_documentation/", defaultEndpoints: ["api/subnets/", "api/addresses/", "api/vlans/", "api/sections/"] },
  { id: "powerdns", label: "PowerDNS", color: "text-orange-400", desc: "PowerDNS Authoritative API", docsUrl: "https://doc.powerdns.com/authoritative/http-api/", defaultEndpoints: ["api/v1/servers", "api/v1/servers/localhost/zones", "api/v1/servers/localhost/statistics"] },
  { id: "bluecat", label: "BlueCat BAM", color: "text-cyan-400", desc: "BlueCat Address Manager", docsUrl: "https://docs.bluecatnetworks.com/", defaultEndpoints: ["Services/REST/v1/", "Services/REST/v1/getSystemInfo"] },
  { id: "netbox", label: "NetBox", color: "text-purple-400", desc: "NetBox IPAM/DCIM API", docsUrl: "https://netboxlabs.com/docs/netbox/en/stable/integrations/rest-api/", defaultEndpoints: ["api/ipam/ip-addresses/", "api/ipam/prefixes/", "api/dcim/devices/", "api/dns/zones/"] },
  { id: "generic", label: "Generic REST", color: "text-muted-foreground", desc: "Custom REST API endpoint", docsUrl: "", defaultEndpoints: [] },
];

function providerMeta(id: string) { return PROVIDERS.find(p => p.id === id) ?? PROVIDERS[PROVIDERS.length - 1]; }

function ApiStatusBadge({ status }: { status: string }) {
  const map: Record<string, { color: string; icon: React.ElementType }> = {
    connected: { color: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20", icon: CheckCircle },
    disconnected: { color: "bg-muted/50 text-muted-foreground border border-border", icon: XCircle },
    error: { color: "bg-red-500/10 text-red-400 border border-red-500/20", icon: XCircle },
    untested: { color: "bg-amber-500/10 text-amber-400 border border-amber-500/20", icon: AlertCircle },
  };
  const { color, icon: Icon } = map[status] ?? map.untested;
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-medium", color)}>
      <Icon size={11} /> {status}
    </span>
  );
}

function DdiApiTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedConfig, setSelectedConfig] = useState<number | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [activePane, setActivePane] = useState<"builder" | "logs">("builder");
  const [configForm, setConfigForm] = useState({ name: "", provider: "infoblox", baseUrl: "", apiKey: "", username: "", password: "", version: "", notes: "" });
  const [reqMethod, setReqMethod] = useState("GET");
  const [reqEndpoint, setReqEndpoint] = useState("");
  const [reqBody, setReqBody] = useState("");
  const [reqHeaders, setReqHeaders] = useState("");
  const [response, setResponse] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);
  const [expandedLog, setExpandedLog] = useState<number | null>(null);

  const { data: configs = [], isLoading } = useQuery<any[]>({
    queryKey: ["/ddi/api-configs"],
    queryFn: () => fetch(api("/api/ddi/api-configs"), { credentials: "include" }).then(r => r.json()),
  });

  const { data: logs = [] } = useQuery<any[]>({
    queryKey: ["/ddi/api-logs", selectedConfig],
    enabled: !!selectedConfig && activePane === "logs",
    queryFn: () => fetch(api(`/api/ddi/api-configs/${selectedConfig}/logs`), { credentials: "include" }).then(r => r.json()),
    refetchInterval: 5000,
  });

  const createConfig = useMutation({
    mutationFn: (data: object) => fetch(api("/api/ddi/api-configs"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()),
    onSuccess: (data) => { qc.invalidateQueries({ queryKey: ["/ddi/api-configs"] }); setShowConfigModal(false); setSelectedConfig(data.id); toast({ title: "API provider added" }); },
  });

  const deleteConfig = useMutation({
    mutationFn: (id: number) => fetch(api(`/api/ddi/api-configs/${id}`), { method: "DELETE", credentials: "include" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/ddi/api-configs"] }); setSelectedConfig(null); },
  });

  const testConfig = useMutation({
    mutationFn: (id: number) => fetch(api(`/api/ddi/api-configs/${id}/test`), { method: "POST", credentials: "include" }).then(r => r.json()),
    onSuccess: (data, id) => {
      qc.invalidateQueries({ queryKey: ["/ddi/api-configs"] });
      qc.invalidateQueries({ queryKey: ["/ddi/api-logs", id] });
      setResponse(data);
      if (data.success) toast({ title: `Connected — ${data.responseTimeMs}ms` });
      else toast({ title: "Connection failed", description: data.error ?? `HTTP ${data.statusCode}`, variant: "destructive" });
    },
  });

  async function sendRequest() {
    if (!selectedConfig || !reqEndpoint) return;
    setIsSending(true);
    try {
      let parsedHeaders: Record<string, string> = {};
      if (reqHeaders.trim()) {
        try { parsedHeaders = JSON.parse(reqHeaders); } catch { /* ignore */ }
      }
      const res = await fetch(api(`/api/ddi/api-configs/${selectedConfig}/proxy`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: reqMethod, endpoint: reqEndpoint, body: reqBody || undefined, headers: parsedHeaders }),
      });
      const data = await res.json();
      setResponse(data);
      qc.invalidateQueries({ queryKey: ["/ddi/api-logs", selectedConfig] });
      if (!data.success) toast({ title: `Request failed`, description: data.error ?? `HTTP ${data.statusCode}`, variant: "destructive" });
    } catch (e: any) {
      setResponse({ success: false, error: e.message });
    } finally { setIsSending(false); }
  }

  const selectedCfg = configs.find((c: any) => c.id === selectedConfig);
  const providerInfo = selectedCfg ? providerMeta(selectedCfg.provider) : null;
  const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];
  const methodColor: Record<string, string> = { GET: "text-emerald-400", POST: "text-blue-400", PUT: "text-amber-400", PATCH: "text-purple-400", DELETE: "text-red-400" };

  return (
    <div className="flex gap-4 h-full min-h-0">
      {/* Left — provider list */}
      <div className="w-72 flex-shrink-0 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">API Providers ({configs.length})</p>
          <button onClick={() => setShowConfigModal(true)} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-black rounded-lg text-xs font-bold hover:bg-primary/80 transition-colors">
            <Plus size={12} /> Add
          </button>
        </div>

        {isLoading ? (
          <div className="text-center text-muted-foreground text-sm font-mono animate-pulse py-8">LOADING...</div>
        ) : configs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
            <Plug size={32} className="opacity-30" />
            <p className="text-sm font-mono text-center">No API providers configured</p>
            <button onClick={() => setShowConfigModal(true)} className="text-xs text-primary underline underline-offset-2">Add your first provider</button>
          </div>
        ) : (
          configs.map((cfg: any) => {
            const meta = providerMeta(cfg.provider);
            return (
              <button key={cfg.id} onClick={() => { setSelectedConfig(cfg.id); setResponse(null); }}
                className={cn("w-full text-left p-3 rounded-xl border transition-all", selectedConfig === cfg.id ? "border-primary/50 bg-primary/5" : "border-border/50 bg-card hover:border-primary/30")}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm text-foreground font-bold truncate">{cfg.name}</p>
                    <p className={cn("text-xs font-mono", meta.color)}>{meta.label}</p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={e => { e.stopPropagation(); testConfig.mutate(cfg.id); }} title="Test connection" className="text-muted-foreground hover:text-primary transition-colors p-0.5">
                      <PlayCircle size={14} />
                    </button>
                    <button onClick={e => { e.stopPropagation(); deleteConfig.mutate(cfg.id); }} className="text-muted-foreground hover:text-red-400 transition-colors p-0.5">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground font-mono truncate mb-1.5">{cfg.baseUrl}</p>
                <div className="flex items-center justify-between">
                  <ApiStatusBadge status={cfg.status} />
                  {cfg.lastTestedAt && <span className="text-[10px] text-muted-foreground font-mono">{new Date(cfg.lastTestedAt).toLocaleTimeString()}</span>}
                </div>
                {cfg.lastErrorMsg && <p className="text-[10px] text-red-400 font-mono mt-1 truncate">{cfg.lastErrorMsg}</p>}
              </button>
            );
          })
        )}
      </div>

      {/* Right — request builder / logs */}
      <div className="flex-1 min-w-0 flex flex-col gap-3">
        {!selectedConfig ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Link2 size={44} className="opacity-20" />
            <p className="font-mono text-sm">Select a provider to send requests</p>
            <p className="text-xs text-muted-foreground">or add a new provider from the list</p>
          </div>
        ) : (
          <>
            {/* Pane selector + provider header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {providerInfo && <span className={cn("font-display font-bold text-base", providerInfo.color)}>{providerInfo.label}</span>}
                <span className="text-xs text-muted-foreground font-mono">{selectedCfg?.baseUrl}</span>
                {providerInfo?.docsUrl && (
                  <a href={providerInfo.docsUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary transition-colors">
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
              <div className="flex gap-1 p-0.5 bg-secondary/50 rounded-lg border border-border/50">
                <button onClick={() => setActivePane("builder")} className={cn("px-3 py-1 rounded-md text-xs font-mono transition-all", activePane === "builder" ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground")}>
                  <Terminal size={11} className="inline mr-1" />Builder
                </button>
                <button onClick={() => setActivePane("logs")} className={cn("px-3 py-1 rounded-md text-xs font-mono transition-all", activePane === "logs" ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground")}>
                  <Clock size={11} className="inline mr-1" />History
                </button>
              </div>
            </div>

            {activePane === "builder" ? (
              <div className="flex flex-col gap-3 flex-1 min-h-0">
                {/* Quick endpoint buttons */}
                {providerInfo && providerInfo.defaultEndpoints.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <span className="text-xs text-muted-foreground font-mono self-center">Quick:</span>
                    {providerInfo.defaultEndpoints.map(ep => (
                      <button key={ep} onClick={() => { setReqEndpoint(ep); setReqMethod("GET"); }} className="text-xs font-mono px-2 py-0.5 bg-secondary border border-border rounded hover:border-primary/50 hover:text-primary transition-colors text-muted-foreground">
                        {ep}
                      </button>
                    ))}
                  </div>
                )}

                {/* Request bar */}
                <div className="flex gap-2">
                  <select value={reqMethod} onChange={e => setReqMethod(e.target.value)} className={cn("px-2 py-2 bg-secondary border border-border rounded-lg text-xs font-mono font-bold focus:outline-none focus:border-primary/50 w-24", methodColor[reqMethod])}>
                    {methods.map(m => <option key={m} className="text-foreground">{m}</option>)}
                  </select>
                  <input
                    className={cn(inputCls, "flex-1")}
                    placeholder={`${selectedCfg?.baseUrl?.replace(/\/$/, "") ?? "https://..."}/endpoint`}
                    value={reqEndpoint}
                    onChange={e => setReqEndpoint(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && sendRequest()}
                  />
                  <button onClick={sendRequest} disabled={!reqEndpoint || isSending} className="flex items-center gap-1.5 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold hover:bg-primary/80 transition-colors disabled:opacity-50 flex-shrink-0">
                    {isSending ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
                    {isSending ? "Sending..." : "Send"}
                  </button>
                </div>

                {/* Body + headers (for non-GET) */}
                {!["GET", "HEAD"].includes(reqMethod) && (
                  <div className="space-y-2">
                    <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Request Body (JSON)</label>
                    <textarea
                      className={cn(inputCls, "resize-none h-24 font-mono text-xs")}
                      placeholder='{"key": "value"}'
                      value={reqBody}
                      onChange={e => setReqBody(e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Extra Headers (JSON, optional)</label>
                  <input className={cn(inputCls, "text-xs")} placeholder='{"X-Custom": "value"}' value={reqHeaders} onChange={e => setReqHeaders(e.target.value)} />
                </div>

                {/* Response panel */}
                {response && (
                  <div className="flex-1 min-h-0 flex flex-col glass-panel rounded-xl border border-border/50 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2 border-b border-border/50">
                      <div className="flex items-center gap-3">
                        <span className={cn("text-xs font-mono font-bold", response.success ? "text-emerald-400" : "text-red-400")}>
                          {response.success ? "✓" : "✗"} {response.statusCode ? `HTTP ${response.statusCode}` : "Error"}
                        </span>
                        {response.responseTimeMs != null && <span className="text-xs font-mono text-muted-foreground">{response.responseTimeMs}ms</span>}
                      </div>
                      <button onClick={() => { navigator.clipboard.writeText(typeof response.data === "string" ? response.data : JSON.stringify(response.data, null, 2)); toast({ title: "Copied to clipboard" }); }} className="text-muted-foreground hover:text-primary transition-colors">
                        <Copy size={13} />
                      </button>
                    </div>
                    <pre className="flex-1 overflow-auto p-4 text-xs font-mono text-muted-foreground whitespace-pre-wrap break-all leading-relaxed">
                      {response.error
                        ? <span className="text-red-400">{response.error}</span>
                        : typeof response.data === "string"
                          ? response.data
                          : JSON.stringify(response.data, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              /* History tab */
              <div className="flex-1 min-h-0 overflow-auto space-y-2">
                {logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                    <Clock size={32} className="opacity-30" />
                    <p className="font-mono text-sm">No requests yet</p>
                  </div>
                ) : logs.map((log: any) => (
                  <div key={log.id} className="glass-panel rounded-xl border border-border/50 overflow-hidden">
                    <button className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/30 transition-colors text-left"
                      onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}>
                      <span className={cn("text-xs font-mono font-bold w-14 flex-shrink-0", methodColor[log.method] ?? "text-foreground")}>{log.method}</span>
                      <span className={cn("text-xs font-mono font-bold w-16 flex-shrink-0", log.error ? "text-red-400" : log.statusCode < 300 ? "text-emerald-400" : "text-amber-400")}>
                        {log.error ? "ERR" : `${log.statusCode}`}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground flex-1 truncate">{log.endpoint}</span>
                      <span className="text-xs font-mono text-muted-foreground flex-shrink-0">{log.responseTimeMs}ms</span>
                      <span className="text-xs text-muted-foreground flex-shrink-0">{new Date(log.createdAt).toLocaleTimeString()}</span>
                      {expandedLog === log.id ? <ChevronUp size={13} className="text-muted-foreground flex-shrink-0" /> : <ChevronDown size={13} className="text-muted-foreground flex-shrink-0" />}
                    </button>
                    <AnimatePresence>
                      {expandedLog === log.id && (
                        <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                          <div className="px-4 pb-3 space-y-2 border-t border-border/30">
                            {log.requestBody && (
                              <div>
                                <p className="text-[10px] font-mono uppercase text-muted-foreground mt-2 mb-1">Request Body</p>
                                <pre className="text-xs font-mono text-muted-foreground bg-secondary/50 rounded p-2 overflow-auto max-h-32 whitespace-pre-wrap">{log.requestBody}</pre>
                              </div>
                            )}
                            <div>
                              <p className="text-[10px] font-mono uppercase text-muted-foreground mt-2 mb-1">
                                {log.error ? "Error" : "Response Body"}
                              </p>
                              <pre className="text-xs font-mono text-muted-foreground bg-secondary/50 rounded p-2 overflow-auto max-h-48 whitespace-pre-wrap break-all">
                                {log.error ? <span className="text-red-400">{log.error}</span> : (log.responseBody || "—")}
                              </pre>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Add provider modal */}
      <AnimatePresence>
        {showConfigModal && (
          <Modal title="Add API Provider" onClose={() => setShowConfigModal(false)}>
            <div className="space-y-4">
              <Field label="Display Name"><input className={inputCls} placeholder="Production Infoblox" value={configForm.name} onChange={e => setConfigForm(f => ({ ...f, name: e.target.value }))} /></Field>
              <Field label="Provider">
                <div className="grid grid-cols-3 gap-2">
                  {PROVIDERS.map(p => (
                    <button key={p.id} onClick={() => setConfigForm(f => ({ ...f, provider: p.id }))}
                      className={cn("px-3 py-2 rounded-lg border text-xs font-mono text-center transition-all", configForm.provider === p.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary text-muted-foreground hover:border-primary/40")}>
                      <span className={cn("block font-bold", p.color)}>{p.label}</span>
                      <span className="text-[10px] text-muted-foreground">{p.desc}</span>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Base URL"><input className={inputCls} placeholder="https://infoblox.corp.local" value={configForm.baseUrl} onChange={e => setConfigForm(f => ({ ...f, baseUrl: e.target.value }))} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="API Key / Token">
                  <div className="relative">
                    <input className={cn(inputCls, "pr-8")} type={showSecret ? "text" : "password"} placeholder="••••••••" value={configForm.apiKey} onChange={e => setConfigForm(f => ({ ...f, apiKey: e.target.value }))} />
                    <button onClick={() => setShowSecret(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </Field>
                <Field label="Version / Path"><input className={inputCls} placeholder="v2.1" value={configForm.version} onChange={e => setConfigForm(f => ({ ...f, version: e.target.value }))} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Username (basic auth)"><input className={inputCls} placeholder="admin" value={configForm.username} onChange={e => setConfigForm(f => ({ ...f, username: e.target.value }))} /></Field>
                <Field label="Password">
                  <input className={inputCls} type="password" placeholder="••••••••" value={configForm.password} onChange={e => setConfigForm(f => ({ ...f, password: e.target.value }))} />
                </Field>
              </div>
              <Field label="Notes"><textarea className={cn(inputCls, "resize-none h-14")} placeholder="Optional" value={configForm.notes} onChange={e => setConfigForm(f => ({ ...f, notes: e.target.value }))} /></Field>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowConfigModal(false)} className="flex-1 px-4 py-2 bg-secondary border border-border rounded-lg text-sm">Cancel</button>
                <button
                  disabled={!configForm.name || !configForm.baseUrl || createConfig.isPending}
                  onClick={() => createConfig.mutate({ name: configForm.name, provider: configForm.provider, baseUrl: configForm.baseUrl, apiKey: configForm.apiKey || null, username: configForm.username || null, password: configForm.password || null, version: configForm.version || null, notes: configForm.notes || null })}
                  className="flex-1 px-4 py-2 bg-primary text-black rounded-lg text-sm font-bold disabled:opacity-50">
                  {createConfig.isPending ? "Adding..." : "Add Provider"}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main DDI Page ────────────────────────────────────────────────────────────

export default function DDI() {
  const [tab, setTab] = useState<Tab>("dns");

  const { data: stats } = useQuery<any>({
    queryKey: ["/ddi/stats"],
    queryFn: () => fetch(api("/api/ddi/stats"), { credentials: "include" }).then(r => r.json()),
    refetchInterval: 30000,
  });

  const tabs: { id: Tab; label: string; icon: React.ElementType; desc: string }[] = [
    { id: "dns", label: "DNS", icon: Globe, desc: "Domain Name System — zones and records" },
    { id: "dhcp", label: "DHCP", icon: Wifi, desc: "Dynamic Host Configuration — scopes and leases" },
    { id: "ipam", label: "IPAM", icon: Network, desc: "IP Address Management — blocks and subnets" },
    { id: "api", label: "API", icon: Link2, desc: "External DDI API integrations — Infoblox, phpIPAM, PowerDNS, BlueCat, NetBox" },
  ];

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground tracking-tight flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center text-primary">
            <Database size={18} />
          </div>
          DDI Solutions
        </h1>
        <p className="text-muted-foreground text-sm mt-1">DNS · DHCP · IP Address Management</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <StatCard label="DNS Zones" value={stats?.dns?.zones ?? 0} />
        <StatCard label="DNS Records" value={stats?.dns?.records ?? 0} />
        <StatCard label="DHCP Scopes" value={stats?.dhcp?.scopes ?? 0} color="text-cyan-400" />
        <StatCard label="DHCP Leases" value={stats?.dhcp?.leases ?? 0} color="text-cyan-400" />
        <StatCard label="IP Blocks" value={stats?.ipam?.blocks ?? 0} color="text-violet-400" />
        <StatCard label="IP Subnets" value={stats?.ipam?.subnets ?? 0} color="text-violet-400" />
        <StatCard
          label="IP Utilization"
          value={stats?.ipam?.totalIps > 0 ? `${Math.round((stats.ipam.usedIps / stats.ipam.totalIps) * 100)}%` : "—"}
          sub={stats?.ipam ? `${stats.ipam.usedIps}/${stats.ipam.totalIps}` : undefined}
          color="text-amber-400"
        />
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 bg-secondary/50 rounded-xl border border-border/50 w-fit">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all",
                tab === t.id ? "bg-primary text-black shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab description */}
      <p className="text-xs font-mono text-muted-foreground -mt-4">
        {tabs.find(t => t.id === tab)?.desc}
      </p>

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="h-full"
          >
            {tab === "dns" && <DnsTab />}
            {tab === "dhcp" && <DhcpTab />}
            {tab === "ipam" && <IpamTab />}
            {tab === "api" && <DdiApiTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
