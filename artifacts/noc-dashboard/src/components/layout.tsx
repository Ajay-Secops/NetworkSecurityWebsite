import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity, Server, MessageSquare, Terminal, LogOut, Menu, X,
  ShieldAlert, Zap, Users, Settings, Palette, ChevronDown, GitBranch, Database,
  BarChart3, Radio, FileText
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "./ui";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme, THEMES } from "@/contexts/ThemeContext";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  const isAdmin = user?.role === "admin";

  const navItems = [
    { href: "/", icon: Activity, label: "Dashboard" },
    { href: "/devices", icon: Server, label: "Network Devices" },
    { href: "/ddi", icon: Database, label: "DDI Solutions" },
    { href: "/automation", icon: Zap, label: "Automation" },
    { href: "/workflows", icon: GitBranch, label: "Workflow Builder" },
    { href: "/ai-agent", icon: MessageSquare, label: "AI Operator" },
    { href: "/analytics", icon: BarChart3, label: "Analytics" },
    { href: "/log-forwarding", icon: Radio, label: "Log Forwarding" },
    { href: "/reports", icon: FileText, label: "Reports" },
    { href: "/commands", icon: Terminal, label: "Command Logs" },
  ];

  const adminNavItems = [
    { href: "/admin/users", icon: Users, label: "Users & Permissions" },
    { href: "/admin/settings", icon: Settings, label: "Admin Settings" },
  ];

  const currentTheme = THEMES.find(t => t.id === theme) ?? THEMES[0];

  const SidebarContent = () => (
    <>
      <div className="p-6 flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/20 border border-primary/50 flex items-center justify-center text-primary shadow-[0_0_15px_rgba(0,255,255,0.2)]">
          <ShieldAlert size={24} />
        </div>
        <div>
          <h1 className="text-xl font-display font-bold text-foreground leading-none">NOC</h1>
          <p className="text-[10px] uppercase tracking-widest text-primary font-mono">Agent Platform</p>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-1 mt-2 overflow-y-auto">
        {/* Main nav */}
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground px-4 mb-2 mt-2">Operations</p>
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className={cn(
              "flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all duration-200 group relative overflow-hidden",
              isActive ? "text-primary bg-primary/10 border border-primary/20" : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}>
              {isActive && (
                <motion.div layoutId="nav-indicator" className="absolute left-0 top-0 w-1 h-full bg-primary shadow-[0_0_10px_rgba(0,255,255,0.8)]" />
              )}
              <item.icon size={17} className={cn(isActive ? "text-primary" : "text-muted-foreground group-hover:text-primary transition-colors")} />
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}

        {/* Admin nav */}
        {isAdmin && (
          <>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground px-4 mb-2 mt-4">Administration</p>
            {adminNavItems.map((item) => {
              const isActive = location.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className={cn(
                  "flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all duration-200 group relative overflow-hidden",
                  isActive ? "text-yellow-400 bg-yellow-400/10 border border-yellow-400/20" : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}>
                  {isActive && (
                    <motion.div layoutId={`admin-indicator-${item.href}`} className="absolute left-0 top-0 w-1 h-full bg-yellow-400" />
                  )}
                  <item.icon size={17} className={cn(isActive ? "text-yellow-400" : "text-muted-foreground group-hover:text-yellow-400 transition-colors")} />
                  <span className="font-medium">{item.label}</span>
                </Link>
              );
            })}
          </>
        )}
      </nav>

      <div className="p-4 mt-auto border-t border-border space-y-3">
        {/* Theme Picker */}
        <div className="relative">
          <button
            onClick={() => setThemeOpen(o => !o)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-border hover:border-primary/30 hover:bg-secondary transition-colors text-sm text-muted-foreground"
          >
            <Palette size={14} />
            <span className="flex-1 text-left text-xs font-mono">{currentTheme.label}</span>
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: currentTheme.color }} />
            <ChevronDown size={12} className={cn("transition-transform", themeOpen && "rotate-180")} />
          </button>
          <AnimatePresence>
            {themeOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setThemeOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute bottom-full left-0 right-0 mb-1 z-20 bg-card border border-border rounded-lg shadow-xl overflow-hidden"
                >
                  {THEMES.map(t => (
                    <button
                      key={t.id}
                      onClick={() => { setTheme(t.id); setThemeOpen(false); }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-secondary transition-colors",
                        theme === t.id && "bg-secondary"
                      )}
                    >
                      <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: t.color }} />
                      <div>
                        <p className="text-xs font-medium">{t.label}</p>
                        <p className="text-[10px] text-muted-foreground">{t.description}</p>
                      </div>
                      {theme === t.id && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />}
                    </button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        {/* User info */}
        <div className="flex items-center gap-3 px-2">
          {user?.profileImageUrl ? (
            <img src={user.profileImageUrl} alt={user.firstName || 'User'} className="w-8 h-8 rounded-full border border-border flex-shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-xs font-bold border border-border flex-shrink-0">
              {user?.firstName?.[0] || 'U'}
            </div>
          )}
          <div className="overflow-hidden flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{user?.firstName} {user?.lastName}</p>
            <div className="flex items-center gap-1.5">
              <span className={cn("text-[10px] font-mono uppercase",
                user?.role === "admin" ? "text-yellow-400" :
                user?.role === "operator" ? "text-primary" : "text-muted-foreground"
              )}>{user?.role ?? "viewer"}</span>
            </div>
          </div>
        </div>

        <Button variant="outline" className="w-full justify-start text-muted-foreground hover:text-destructive hover:border-destructive/50 hover:bg-destructive/10" onClick={logout}>
          <LogOut size={16} className="mr-2" />
          Disconnect
        </Button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row overflow-hidden relative">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 flex-col bg-card/50 backdrop-blur-xl border-r border-border z-10 relative">
        <SidebarContent />
      </aside>

      {/* Mobile Header & Menu */}
      <div className="md:hidden flex items-center justify-between p-4 bg-card/80 backdrop-blur-md border-b border-border z-20">
        <div className="flex items-center gap-2">
          <ShieldAlert className="text-primary" size={20} />
          <h1 className="text-lg font-display font-bold">NOC Platform</h1>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
          {mobileMenuOpen ? <X /> : <Menu />}
        </Button>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", bounce: 0, duration: 0.3 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-xl flex flex-col pt-16 md:hidden border-r border-border w-4/5 shadow-2xl"
          >
            <Button variant="ghost" size="icon" className="absolute top-4 right-4" onClick={() => setMobileMenuOpen(false)}>
              <X />
            </Button>
            <SidebarContent />
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative z-0">
        <div className="p-4 md:p-8 max-w-[1600px] mx-auto min-h-full">
          {children}
        </div>
      </main>
    </div>
  );
}
