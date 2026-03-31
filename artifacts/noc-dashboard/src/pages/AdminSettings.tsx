import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings, Server, Shield, CheckCircle, XCircle, Loader2, Save, TestTube, Info } from "lucide-react";
import { Button, Input, Card } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useTheme, THEMES } from "@/contexts/ThemeContext";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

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
  return res.json();
}

interface AdConfig {
  id?: string;
  server: string;
  port: string;
  baseDn: string;
  bindDn: string;
  bindPassword: string;
  useTls: string;
  enabled: string;
}

const emptyConfig: AdConfig = {
  server: "", port: "389", baseDn: "", bindDn: "",
  bindPassword: "", useTls: "false", enabled: "false",
};

export default function AdminSettings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { theme, setTheme, themes } = useTheme();

  const [cfg, setCfg] = useState<AdConfig | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const { isLoading } = useQuery<AdConfig>({
    queryKey: ["ad-config"],
    queryFn: () => apiFetch("/admin/ad-config"),
    onSuccess: (data: AdConfig) => setCfg(data),
  } as any);

  const saveMut = useMutation({
    mutationFn: (body: AdConfig) => apiFetch("/admin/ad-config", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: (data: AdConfig) => {
      setCfg(data);
      qc.invalidateQueries({ queryKey: ["ad-config"] });
      toast({ title: "Active Directory settings saved" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const testMut = useMutation({
    mutationFn: (body: AdConfig) => apiFetch("/admin/ad-config/test", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (data: { success: boolean; message: string }) => {
      setTestResult(data);
      toast({ title: data.success ? "Connection successful" : "Connection failed", variant: data.success ? "default" : "destructive" });
    },
    onError: (e: Error) => {
      setTestResult({ success: false, message: e.message });
      toast({ title: "Test failed", description: e.message, variant: "destructive" });
    },
  });

  const update = (k: keyof AdConfig, v: string) => setCfg(c => c ? { ...c, [k]: v } : c);

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="text-3xl font-display font-bold text-foreground">Admin Settings</h2>
        <p className="text-muted-foreground text-sm mt-1 font-mono">System configuration · Active Directory · Appearance</p>
      </div>

      {/* ─── Theme Selector ─── */}
      <Card className="p-6 bg-card/50 border-border">
        <div className="flex items-center gap-3 mb-5">
          <Settings size={20} className="text-primary" />
          <h3 className="font-display font-bold text-lg">Color Theme</h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {themes.map(t => (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={cn(
                "relative flex items-center gap-3 p-3 rounded-lg border text-left transition-all",
                theme === t.id
                  ? "border-primary/50 bg-primary/10 shadow-[0_0_10px_rgba(0,255,255,0.1)]"
                  : "border-border bg-secondary/30 hover:border-primary/20"
              )}
            >
              <div className="w-8 h-8 rounded-full border-2 border-white/20 flex-shrink-0" style={{ backgroundColor: t.color }} />
              <div>
                <p className="text-sm font-medium">{t.label}</p>
                <p className="text-xs text-muted-foreground">{t.description}</p>
              </div>
              {theme === t.id && (
                <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary" />
              )}
            </button>
          ))}
        </div>
      </Card>

      {/* ─── Active Directory ─── */}
      <Card className="p-6 bg-card/50 border-border">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <Server size={20} className="text-primary" />
            <div>
              <h3 className="font-display font-bold text-lg">Active Directory / LDAP</h3>
              <p className="text-xs text-muted-foreground font-mono">Allow users to authenticate via your corporate AD/LDAP server</p>
            </div>
          </div>
          {cfg && (
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-mono text-muted-foreground">Enable</span>
              <div
                onClick={() => update("enabled", cfg.enabled === "true" ? "false" : "true")}
                className={cn(
                  "relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer",
                  cfg.enabled === "true" ? "bg-primary" : "bg-secondary"
                )}
              >
                <span className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  cfg.enabled === "true" ? "translate-x-6" : "translate-x-1"
                )} />
              </div>
            </label>
          )}
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground font-mono animate-pulse">Loading configuration...</p>
        ) : cfg ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-mono text-primary mb-1 block">LDAP SERVER</label>
                <Input value={cfg.server} onChange={e => update("server", e.target.value)} placeholder="ldap.company.com" />
              </div>
              <div>
                <label className="text-xs font-mono text-primary mb-1 block">PORT</label>
                <Input value={cfg.port} onChange={e => update("port", e.target.value)} placeholder="389 (LDAP) / 636 (LDAPS)" />
              </div>
              <div>
                <label className="text-xs font-mono text-primary mb-1 block">BASE DN</label>
                <Input value={cfg.baseDn} onChange={e => update("baseDn", e.target.value)} placeholder="dc=company,dc=com" className="font-mono text-xs" />
              </div>
              <div>
                <label className="text-xs font-mono text-primary mb-1 block">BIND DN (service account)</label>
                <Input value={cfg.bindDn} onChange={e => update("bindDn", e.target.value)} placeholder="cn=svc-noc,dc=company,dc=com" className="font-mono text-xs" />
              </div>
              <div>
                <label className="text-xs font-mono text-primary mb-1 block">BIND PASSWORD</label>
                <Input type="password" value={cfg.bindPassword} onChange={e => update("bindPassword", e.target.value)} placeholder="Service account password" />
              </div>
              <div className="flex items-center gap-4 pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <div
                    onClick={() => update("useTls", cfg.useTls === "true" ? "false" : "true")}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer",
                      cfg.useTls === "true" ? "bg-primary" : "bg-secondary"
                    )}
                  >
                    <span className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                      cfg.useTls === "true" ? "translate-x-6" : "translate-x-1"
                    )} />
                  </div>
                  <span className="text-sm font-mono">Use TLS / LDAPS</span>
                </label>
              </div>
            </div>

            {/* Test result */}
            {testResult && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border text-sm",
                  testResult.success
                    ? "border-green-500/30 bg-green-500/10 text-green-400"
                    : "border-red-500/30 bg-red-500/10 text-red-400"
                )}
              >
                {testResult.success ? <CheckCircle size={16} className="mt-0.5 flex-shrink-0" /> : <XCircle size={16} className="mt-0.5 flex-shrink-0" />}
                <p className="font-mono text-xs">{testResult.message}</p>
              </motion.div>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                onClick={() => saveMut.mutate(cfg)}
                disabled={saveMut.isPending}
                className="gap-2"
              >
                {saveMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save Settings
              </Button>
              <Button
                variant="outline"
                onClick={() => { setTestResult(null); testMut.mutate(cfg); }}
                disabled={testMut.isPending || !cfg.server || !cfg.bindDn}
                className="gap-2 border-primary/30 text-primary hover:bg-primary/10"
              >
                {testMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <TestTube size={14} />}
                Test Connection
              </Button>
            </div>
          </motion.div>
        ) : null}
      </Card>

      {/* ─── Info block ─── */}
      <div className="border border-primary/20 bg-primary/5 rounded-lg p-4 flex gap-3">
        <Info size={18} className="text-primary flex-shrink-0 mt-0.5" />
        <div className="text-sm text-muted-foreground space-y-1">
          <p className="font-medium text-foreground">Active Directory Integration Notes</p>
          <p>• Supports LDAP (port 389) and LDAPS/TLS (port 636)</p>
          <p>• Uses a service account (Bind DN) to search and authenticate users</p>
          <p>• Users are provisioned automatically on first successful AD login</p>
          <p>• AD users are created with <strong className="text-foreground">Operator</strong> role by default — promote to Admin via Users &amp; Permissions</p>
          <p>• Passwords are never stored — authentication is validated directly against the AD server each time</p>
        </div>
      </div>

      {/* ─── Security Settings ─── */}
      <Card className="p-6 bg-card/50 border-border">
        <div className="flex items-center gap-3 mb-5">
          <Shield size={20} className="text-primary" />
          <h3 className="font-display font-bold text-lg">Security</h3>
        </div>
        <div className="space-y-3 text-sm">
          {[
            { label: "Session Timeout", value: "7 days" },
            { label: "Authentication", value: "Replit OIDC + PKCE" },
            { label: "Transport", value: "HTTPS / mTLS enforced" },
            { label: "Passwords at rest", value: "Not stored (OIDC) / AD-verified (LDAP)" },
          ].map(item => (
            <div key={item.label} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
              <span className="text-muted-foreground font-mono">{item.label}</span>
              <span className="font-medium text-foreground">{item.value}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
