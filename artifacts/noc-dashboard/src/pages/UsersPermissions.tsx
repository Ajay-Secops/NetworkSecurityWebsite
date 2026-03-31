import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, Shield, User, Trash2, ChevronDown, Crown, Eye, Edit2 } from "lucide-react";
import { Button, Badge, Card } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@workspace/replit-auth-web";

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

interface NOCUser {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  role: "admin" | "operator" | "viewer";
  authSource: "replit" | "ad";
  createdAt: string;
}

const ROLE_META = {
  admin: { label: "Admin", icon: Crown, color: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10", desc: "Full access — manage devices, users, and settings" },
  operator: { label: "Operator", icon: Edit2, color: "text-primary border-primary/30 bg-primary/10", desc: "Can manage devices and run automation" },
  viewer: { label: "Viewer", icon: Eye, color: "text-muted-foreground border-border bg-secondary", desc: "Read-only access" },
};

function RoleDropdown({ userId, currentRole, currentUserId }: { userId: string; currentRole: NOCUser["role"]; currentUserId: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  const mut = useMutation({
    mutationFn: (role: string) => apiFetch(`/users/${userId}/role`, { method: "PATCH", body: JSON.stringify({ role }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["noc-users"] }); toast({ title: "Role updated" }); setOpen(false); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const meta = ROLE_META[currentRole];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        disabled={userId === currentUserId}
        className={cn(
          "flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-full border transition-colors",
          meta.color,
          userId === currentUserId ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:opacity-80"
        )}
      >
        <meta.icon size={12} />
        {meta.label}
        {userId !== currentUserId && <ChevronDown size={11} />}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-20 bg-card border border-border rounded-lg shadow-xl overflow-hidden w-48">
            {(Object.entries(ROLE_META) as [NOCUser["role"], typeof ROLE_META["admin"]][]).map(([role, rm]) => (
              <button
                key={role}
                disabled={mut.isPending}
                onClick={() => mut.mutate(role)}
                className={cn(
                  "w-full flex items-center gap-2 px-3 py-2.5 text-left text-xs hover:bg-secondary transition-colors",
                  role === currentRole && "bg-secondary"
                )}
              >
                <rm.icon size={13} className={cn(ROLE_META[role].color.split(" ")[0])} />
                <div>
                  <p className="font-medium">{rm.label}</p>
                  <p className="text-muted-foreground">{rm.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function UsersPermissions() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user: me } = useAuth();
  const currentUserId = (me as any)?.id ?? "";

  const { data: users = [], isLoading } = useQuery<NOCUser[]>({
    queryKey: ["noc-users"],
    queryFn: () => apiFetch("/users"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["noc-users"] }); toast({ title: "User removed" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const admins = users.filter(u => u.role === "admin").length;
  const operators = users.filter(u => u.role === "operator").length;
  const viewers = users.filter(u => u.role === "viewer").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-display font-bold text-foreground">Users & Permissions</h2>
        <p className="text-muted-foreground text-sm mt-1 font-mono">Manage access control · Assign roles · Review audit trail</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Users", value: users.length, icon: Users, color: "text-primary" },
          { label: "Admins", value: admins, icon: Crown, color: "text-yellow-400" },
          { label: "Operators", value: operators, icon: Edit2, color: "text-primary" },
          { label: "Viewers", value: viewers, icon: Eye, color: "text-muted-foreground" },
        ].map(stat => (
          <Card key={stat.label} className="p-4 bg-card/50 border-border">
            <div className="flex items-center gap-3">
              <stat.icon size={18} className={stat.color} />
              <div>
                <p className="text-2xl font-display font-bold">{stat.value}</p>
                <p className="text-xs text-muted-foreground font-mono">{stat.label}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Role legend */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(ROLE_META).map(([role, rm]) => (
          <div key={role} className={cn("flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-full border", rm.color)}>
            <rm.icon size={12} /> {rm.label} — {rm.desc}
          </div>
        ))}
      </div>

      {/* Users Table */}
      <Card className="overflow-hidden border-border bg-card/50">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono text-muted-foreground uppercase tracking-wider">
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Email</th>
                <th className="px-6 py-4">Auth Source</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Joined</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-primary font-mono animate-pulse">LOADING_USERS...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-muted-foreground font-mono">NO_USERS_FOUND</td></tr>
              ) : (
                users.map((u, i) => (
                  <motion.tr
                    key={u.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="border-b border-border/50 hover:bg-white/[0.02] transition-colors group"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {u.profileImageUrl ? (
                          <img src={u.profileImageUrl} alt="" className="w-8 h-8 rounded-full border border-border" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold">
                            {u.firstName?.[0] ?? u.email?.[0] ?? <User size={14} />}
                          </div>
                        )}
                        <div>
                          <p className="font-medium">{u.firstName} {u.lastName}</p>
                          {u.id === currentUserId && <span className="text-xs text-primary font-mono">(you)</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-muted-foreground text-xs">{u.email ?? "—"}</td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className={u.authSource === "ad" ? "border-blue-400/30 text-blue-400" : ""}>
                        {u.authSource === "ad" ? "Active Directory" : "Replit Auth"}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <RoleDropdown userId={u.id} currentRole={u.role} currentUserId={currentUserId} />
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground font-mono">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {u.id !== currentUserId && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => { if (confirm(`Remove ${u.firstName ?? u.email}?`)) deleteMut.mutate(u.id); }}
                        >
                          <Trash2 size={15} />
                        </Button>
                      )}
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Info box */}
      <div className="border border-primary/20 bg-primary/5 rounded-lg p-4 flex gap-3">
        <Shield size={18} className="text-primary flex-shrink-0 mt-0.5" />
        <div className="text-sm text-muted-foreground">
          <p className="font-medium text-foreground mb-1">Role-based Access Control</p>
          <p><strong className="text-yellow-400">Admin</strong> — full platform access including this page and AD settings.</p>
          <p><strong className="text-primary">Operator</strong> — can manage devices, run automation, and use the AI agent.</p>
          <p><strong className="text-muted-foreground">Viewer</strong> — read-only access to dashboards and device status.</p>
        </div>
      </div>
    </div>
  );
}
