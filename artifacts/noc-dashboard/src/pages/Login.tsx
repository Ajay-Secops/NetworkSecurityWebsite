import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "@/components/ui";
import { ShieldAlert, Terminal, Lock, Activity } from "lucide-react";
import { motion } from "framer-motion";

export default function Login() {
  const { login } = useAuth();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center relative overflow-hidden">
      {/* Matrix-like background effect */}
      <div className="absolute inset-0 opacity-10 font-mono text-[10px] text-primary whitespace-pre overflow-hidden select-none pointer-events-none" aria-hidden="true">
        {Array.from({ length: 50 }).map((_, i) => (
          <div key={i} className="animate-pulse" style={{ animationDelay: `${Math.random() * 2}s`, animationDuration: `${3 + Math.random() * 5}s` }}>
            {Array.from({ length: 100 }).map(() => Math.random() > 0.5 ? '1' : '0').join(' ')}
          </div>
        ))}
      </div>

      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md z-10 p-4"
      >
        <div className="glass-panel p-8 rounded-2xl glow-border">
          <div className="flex flex-col items-center text-center mb-10">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(0,255,255,0.2)] relative">
              <div className="absolute inset-0 bg-primary/20 rounded-2xl animate-ping" style={{ animationDuration: '3s' }} />
              <ShieldAlert size={40} className="text-primary" />
            </div>
            <h1 className="text-4xl font-display font-bold text-foreground tracking-tight mb-2">NOC SECURE</h1>
            <p className="text-muted-foreground font-mono text-sm">NETWORK OPERATIONS CENTER</p>
          </div>

          <div className="space-y-6">
            <div className="bg-black/50 border border-border rounded-lg p-4 font-mono text-xs text-muted-foreground space-y-2">
              <div className="flex items-center gap-2"><Terminal size={14} className="text-primary" /> <span>INITIALIZING SECURE CONNECTION...</span></div>
              <div className="flex items-center gap-2"><Activity size={14} className="text-primary" /> <span>VERIFYING ENCRYPTION PROTOCOLS...</span></div>
              <div className="flex items-center gap-2"><Lock size={14} className="text-primary" /> <span>AWAITING OPERATOR AUTHENTICATION...</span></div>
            </div>

            <Button onClick={login} className="w-full h-12 text-lg font-display tracking-widest relative group overflow-hidden">
              <span className="relative z-10 flex items-center gap-2">
                <Lock size={18} /> INITIATE LOGIN
              </span>
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
