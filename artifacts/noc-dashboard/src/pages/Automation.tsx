import React, { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Play, Trash2, Pencil, CheckCircle, XCircle, Clock, ChevronRight, X, CloudOff, Cloud, Loader2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Playbook {
  id: number;
  name: string;
  description: string | null;
  commands: string[];
  createdAt: string;
  updatedAt: string;
}

interface PlaybookRun {
  id: number;
  playbookId: number;
  deviceId: number | null;
  status: "pending" | "running" | "success" | "failed";
  results: Array<{ command: string; output: string; exitCode: number }>;
  startedAt: string;
  completedAt: string | null;
}

interface Device {
  id: number;
  name: string;
  ipAddress: string;
  type: string;
  vendor: string | null;
  cloudProvider: string | null;
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}/api${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts?.headers ?? {}) },
    credentials: "include",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? "Request failed");
  }
  if (res.status === 204) return null;
  return res.json();
}

const EMPTY_FORM = { name: "", description: "", commands: [""] };

export default function Automation() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selected, setSelected] = useState<Playbook | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [runTarget, setRunTarget] = useState<{ playbookId: number; name: string } | null>(null);
  const [runDeviceId, setRunDeviceId] = useState<string>("");
  const [runResults, setRunResults] = useState<PlaybookRun | null>(null);
  const [expandedRun, setExpandedRun] = useState<number | null>(null);

  const { data: playbooks = [], isLoading } = useQuery<Playbook[]>({
    queryKey: ["playbooks"],
    queryFn: () => apiFetch("/automation/playbooks"),
  });

  const { data: devices = [] } = useQuery<Device[]>({
    queryKey: ["devices"],
    queryFn: () => apiFetch("/devices"),
  });

  const { data: recentRuns = [] } = useQuery<PlaybookRun[]>({
    queryKey: ["automation-runs"],
    queryFn: () => apiFetch("/automation/runs"),
    refetchInterval: 5000,
  });

  const createMut = useMutation({
    mutationFn: (body: object) => apiFetch("/automation/playbooks", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["playbooks"] }); setFormOpen(false); setForm(EMPTY_FORM); toast({ title: "Playbook created" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: number; body: object }) => apiFetch(`/automation/playbooks/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["playbooks"] }); setFormOpen(false); setEditMode(false); setForm(EMPTY_FORM); toast({ title: "Playbook updated" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => apiFetch(`/automation/playbooks/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["playbooks"] }); if (selected) setSelected(null); toast({ title: "Playbook deleted" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const runMut = useMutation({
    mutationFn: ({ id, deviceId }: { id: number; deviceId?: string }) =>
      apiFetch(`/automation/playbooks/${id}/run`, { method: "POST", body: JSON.stringify({ deviceId: deviceId || undefined }) }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["automation-runs"] });
      setRunResults(data.run);
      setRunTarget(null);
      toast({ title: "Playbook executed successfully" });
    },
    onError: (e: Error) => toast({ title: "Execution failed", description: e.message, variant: "destructive" }),
  });

  const openCreate = () => { setEditMode(false); setForm(EMPTY_FORM); setFormOpen(true); };
  const openEdit = (p: Playbook) => {
    setEditMode(true);
    setForm({ name: p.name, description: p.description ?? "", commands: p.commands.length ? p.commands : [""] });
    setFormOpen(true);
  };

  const handleSave = () => {
    const commands = form.commands.filter(c => c.trim());
    if (editMode && selected) {
      updateMut.mutate({ id: selected.id, body: { name: form.name, description: form.description || undefined, commands } });
    } else {
      createMut.mutate({ name: form.name, description: form.description || undefined, commands });
    }
  };

  const setCmd = (i: number, v: string) => setForm(f => { const cmds = [...f.commands]; cmds[i] = v; return { ...f, commands: cmds }; });
  const addCmd = () => setForm(f => ({ ...f, commands: [...f.commands, ""] }));
  const removeCmd = (i: number) => setForm(f => ({ ...f, commands: f.commands.filter((_, idx) => idx !== i) }));

  const statusIcon = (s: string) => {
    if (s === "success") return <CheckCircle size={14} className="text-green-400" />;
    if (s === "failed") return <XCircle size={14} className="text-red-400" />;
    return <Clock size={14} className="text-yellow-400" />;
  };

  const CLOUD_PROVIDERS = [
    "On-Premises",
    "Amazon Web Services (AWS)",
    "Microsoft Azure",
    "Google Cloud Platform (GCP)",
    "Oracle Cloud Infrastructure (OCI)",
    "IBM Cloud",
    "Alibaba Cloud",
    "Huawei Cloud",
    "DigitalOcean",
    "Linode (Akamai Cloud)",
    "Vultr",
    "Cloudflare",
    "Rackspace",
    "SAP Business Technology Platform",
    "VMware Cloud",
    "Equinix Metal",
    "OVHcloud",
    "Tencent Cloud",
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-display font-bold text-foreground">Automation</h2>
          <p className="text-muted-foreground text-sm mt-1 font-mono">Manage playbooks · Run automated sequences · Hybrid cloud coverage</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus size={16} /> New Playbook
        </Button>
      </div>

      {/* Cloud provider banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: "On-Premises", icon: CloudOff, color: "text-slate-400" },
          { label: "AWS", icon: Cloud, color: "text-orange-400" },
          { label: "Azure", icon: Cloud, color: "text-blue-400" },
          { label: "GCP", icon: Cloud, color: "text-green-400" },
          { label: "OCI", icon: Cloud, color: "text-red-400" },
          { label: "IBM Cloud", icon: Cloud, color: "text-blue-300" },
          { label: "Alibaba", icon: Cloud, color: "text-orange-300" },
          { label: "Huawei", icon: Cloud, color: "text-red-300" },
          { label: "DigitalOcean", icon: Cloud, color: "text-cyan-400" },
          { label: "Tencent", icon: Cloud, color: "text-sky-400" },
          { label: "OVHcloud", icon: Cloud, color: "text-blue-500" },
          { label: "Cloudflare", icon: Cloud, color: "text-yellow-400" },
        ].map(({ label, icon: Icon, color }) => (
          <div key={label} className="flex items-center gap-2 bg-card/60 border border-border rounded-lg px-3 py-2">
            <Icon size={14} className={color} />
            <span className="text-xs font-mono text-muted-foreground truncate">{label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Playbook List */}
        <div className="lg:col-span-1 space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-widest text-primary mb-2">Playbooks</h3>
          {isLoading && <p className="text-sm text-muted-foreground font-mono animate-pulse">Loading...</p>}
          {!isLoading && playbooks.length === 0 && (
            <div className="border border-dashed border-border rounded-lg p-8 text-center">
              <p className="text-sm text-muted-foreground">No playbooks yet.</p>
              <Button variant="ghost" size="sm" className="mt-2 gap-1" onClick={openCreate}><Plus size={14} /> Create one</Button>
            </div>
          )}
          {playbooks.map(pb => (
            <motion.div
              key={pb.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "group relative border rounded-lg p-4 cursor-pointer transition-all",
                selected?.id === pb.id ? "border-primary/50 bg-primary/5" : "border-border bg-card/50 hover:border-primary/30"
              )}
              onClick={() => setSelected(pb)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{pb.name}</p>
                  {pb.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{pb.description}</p>}
                  <p className="text-xs text-primary/70 font-mono mt-2">{pb.commands.length} command{pb.commands.length !== 1 ? "s" : ""}</p>
                </div>
                <ChevronRight size={16} className={cn("mt-1 text-muted-foreground transition-transform", selected?.id === pb.id && "rotate-90 text-primary")} />
              </div>
              <div className="mt-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1 border-primary/40 text-primary hover:bg-primary/10"
                  onClick={e => { e.stopPropagation(); setRunTarget({ playbookId: pb.id, name: pb.name }); setRunDeviceId(""); setRunResults(null); }}>
                  <Play size={12} /> Run
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1"
                  onClick={e => { e.stopPropagation(); setSelected(pb); openEdit(pb); }}>
                  <Pencil size={12} /> Edit
                </Button>
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs border-red-500/30 text-red-400 hover:bg-red-500/10"
                  onClick={e => { e.stopPropagation(); deleteMut.mutate(pb.id); }}>
                  <Trash2 size={12} />
                </Button>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Detail / Form Panel */}
        <div className="lg:col-span-2 space-y-4">
          <AnimatePresence mode="wait">
            {/* Create/Edit Form */}
            {formOpen && (
              <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                className="border border-primary/30 bg-card/60 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-primary">{editMode ? "Edit Playbook" : "New Playbook"}</h3>
                  <Button variant="ghost" size="icon" onClick={() => setFormOpen(false)}><X size={18} /></Button>
                </div>
                <div>
                  <label className="text-xs font-mono text-primary mb-1 block">NAME</label>
                  <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Firewall Health Check" />
                </div>
                <div>
                  <label className="text-xs font-mono text-primary mb-1 block">DESCRIPTION</label>
                  <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Optional description" />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-mono text-primary">COMMANDS</label>
                    <Button variant="ghost" size="sm" className="h-6 text-xs gap-1" onClick={addCmd}><Plus size={12} /> Add</Button>
                  </div>
                  <div className="space-y-2">
                    {form.commands.map((cmd, i) => (
                      <div key={i} className="flex gap-2 items-center">
                        <span className="text-xs font-mono text-muted-foreground w-6 text-right flex-shrink-0">{i + 1}.</span>
                        <Input
                          className="font-mono text-xs"
                          value={cmd}
                          onChange={e => setCmd(i, e.target.value)}
                          placeholder="e.g. show interfaces"
                        />
                        {form.commands.length > 1 && (
                          <Button variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-red-400" onClick={() => removeCmd(i)}>
                            <X size={14} />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <Button onClick={handleSave} disabled={!form.name.trim() || createMut.isPending || updateMut.isPending} className="gap-2">
                    {(createMut.isPending || updateMut.isPending) && <Loader2 size={14} className="animate-spin" />}
                    {editMode ? "Save Changes" : "Create Playbook"}
                  </Button>
                  <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
                </div>
              </motion.div>
            )}

            {/* Run Panel */}
            {runTarget && !formOpen && (
              <motion.div key="run" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                className="border border-green-500/30 bg-card/60 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg text-green-400 flex items-center gap-2"><Play size={18} /> Run: {runTarget.name}</h3>
                  <Button variant="ghost" size="icon" onClick={() => setRunTarget(null)}><X size={18} /></Button>
                </div>
                <div>
                  <label className="text-xs font-mono text-primary mb-1 block">TARGET DEVICE (optional)</label>
                  <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm"
                    value={runDeviceId} onChange={e => setRunDeviceId(e.target.value)}>
                    <option value="">No device (dry run)</option>
                    {(devices as Device[]).map(d => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name} — {d.ipAddress} {d.cloudProvider && d.cloudProvider !== "On-Premises" ? `[${d.cloudProvider}]` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                  disabled={runMut.isPending}
                  onClick={() => runMut.mutate({ id: runTarget.playbookId, deviceId: runDeviceId || undefined })}
                >
                  {runMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                  {runMut.isPending ? "Executing..." : "Execute Playbook"}
                </Button>
              </motion.div>
            )}

            {/* Run Results */}
            {runResults && !runTarget && !formOpen && (
              <motion.div key="results" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="border border-green-500/20 bg-card/60 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg flex items-center gap-2">
                    <CheckCircle size={18} className="text-green-400" /> Execution Results
                  </h3>
                  <Button variant="ghost" size="icon" onClick={() => setRunResults(null)}><X size={18} /></Button>
                </div>
                <div className="space-y-3">
                  {(runResults.results as PlaybookRun["results"]).map((r, i) => (
                    <div key={i} className="bg-background/60 rounded-lg p-3 border border-border">
                      <p className="text-xs font-mono text-primary mb-2">$ {r.command}</p>
                      <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap leading-relaxed">{r.output}</pre>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Playbook Detail View */}
            {selected && !formOpen && !runTarget && !runResults && (
              <motion.div key={`detail-${selected.id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="border border-border bg-card/60 rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display font-bold text-xl">{selected.name}</h3>
                    {selected.description && <p className="text-sm text-muted-foreground mt-1">{selected.description}</p>}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="gap-1 text-xs" onClick={() => { setRunTarget({ playbookId: selected.id, name: selected.name }); setRunDeviceId(""); }}>
                      <Play size={12} /> Run
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => openEdit(selected)}>
                      <Pencil size={12} /> Edit
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-mono text-primary mb-2 uppercase tracking-wider">Command Sequence</p>
                  <div className="space-y-2">
                    {selected.commands.map((cmd, i) => (
                      <div key={i} className="flex items-center gap-3 bg-background/60 rounded-md px-3 py-2 border border-border">
                        <span className="text-xs font-mono text-primary/50 w-4">{i + 1}</span>
                        <code className="text-xs font-mono text-foreground">{cmd}</code>
                      </div>
                    ))}
                    {selected.commands.length === 0 && <p className="text-xs text-muted-foreground italic">No commands defined.</p>}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Empty state */}
            {!selected && !formOpen && !runTarget && !runResults && (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="border border-dashed border-border rounded-xl p-16 flex flex-col items-center justify-center text-center">
                <Play size={32} className="text-muted-foreground mb-4" />
                <p className="text-muted-foreground text-sm">Select a playbook or create a new one to get started.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Recent Runs */}
      <div>
        <h3 className="text-xs font-mono uppercase tracking-widest text-primary mb-3">Recent Executions</h3>
        {recentRuns.length === 0 && (
          <p className="text-sm text-muted-foreground font-mono">No executions yet.</p>
        )}
        <div className="space-y-2">
          {(recentRuns as PlaybookRun[]).map(run => {
            const pb = playbooks.find(p => p.id === run.playbookId);
            return (
              <div key={run.id} className="border border-border bg-card/40 rounded-lg overflow-hidden">
                <button
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-secondary/30 transition-colors"
                  onClick={() => setExpandedRun(expandedRun === run.id ? null : run.id)}
                >
                  {statusIcon(run.status)}
                  <span className="text-sm font-medium flex-1">{pb?.name ?? `Playbook #${run.playbookId}`}</span>
                  <span className="text-xs font-mono text-muted-foreground">
                    {new Date(run.startedAt).toLocaleString()}
                  </span>
                  <span className={cn("text-xs font-mono px-2 py-0.5 rounded-full border",
                    run.status === "success" ? "text-green-400 border-green-400/30 bg-green-400/10" :
                    run.status === "failed" ? "text-red-400 border-red-400/30 bg-red-400/10" :
                    "text-yellow-400 border-yellow-400/30 bg-yellow-400/10"
                  )}>{run.status.toUpperCase()}</span>
                  <ChevronRight size={14} className={cn("text-muted-foreground transition-transform", expandedRun === run.id && "rotate-90")} />
                </button>
                <AnimatePresence>
                  {expandedRun === run.id && (
                    <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                      <div className="px-4 pb-4 space-y-2 border-t border-border pt-3">
                        {(run.results as PlaybookRun["results"]).map((r, i) => (
                          <div key={i} className="bg-background/60 rounded p-3 border border-border">
                            <p className="text-xs font-mono text-primary mb-1">$ {r.command}</p>
                            <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap">{r.output}</pre>
                          </div>
                        ))}
                        {run.results.length === 0 && <p className="text-xs text-muted-foreground italic">No output recorded.</p>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
