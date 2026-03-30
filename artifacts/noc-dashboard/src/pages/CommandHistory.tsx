import { useListDevices, useListDeviceCommands } from "@workspace/api-client-react";
import { Card, Badge } from "@/components/ui";
import { Terminal, CheckCircle2, XCircle, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { formatDate } from "@/lib/utils";
import { useState } from "react";

function DeviceCommandList({ deviceId, deviceName }: { deviceId: number; deviceName: string }) {
  const { data: commands = [], isLoading } = useListDeviceCommands(deviceId);

  if (isLoading) return <div className="p-4 text-xs font-mono text-muted-foreground animate-pulse">FETCHING_LOGS...</div>;
  if (commands.length === 0) return null;

  return (
    <div className="space-y-2">
      {commands.map((cmd) => (
        <div key={cmd.id} className="border border-border rounded-lg bg-black/30 hover:border-primary/30 transition-colors overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-2 border-b border-border/50 flex-wrap">
            <span className="text-xs font-mono text-muted-foreground">{deviceName}</span>
            <span className="text-xs font-mono text-primary">&gt; {cmd.command}</span>
            <div className="ml-auto flex items-center gap-2">
              {cmd.exitCode === 0 ? (
                <Badge variant="success" className="text-[10px] px-1.5 py-0.5 gap-1"><CheckCircle2 size={10} /> OK</Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px] px-1.5 py-0.5 gap-1"><XCircle size={10} /> ERR</Badge>
              )}
              <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                <Clock size={10} /> {formatDate(cmd.executedAt)}
              </span>
            </div>
          </div>
          {cmd.output && (
            <pre className="terminal-panel rounded-none border-0 text-[11px] text-green-400 max-h-32 overflow-y-auto whitespace-pre-wrap">
              {cmd.output}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}

export default function CommandHistory() {
  const { data: devices = [], isLoading } = useListDevices();
  const [expandedDevices, setExpandedDevices] = useState<Set<number>>(new Set());

  const toggleDevice = (id: number) => {
    setExpandedDevices(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <header className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Terminal className="text-primary" /> GLOBAL COMMAND LOGS
        </h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">Immutable audit trail of all executed commands</p>
      </header>

      {isLoading ? (
        <div className="text-primary font-mono animate-pulse">LOADING_AUDIT_DATA...</div>
      ) : devices.length === 0 ? (
        <Card className="p-12 text-center glow-border">
          <p className="text-muted-foreground font-mono">No devices registered. Add devices to start tracking commands.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {devices.map(device => (
            <Card key={device.id} className="glow-border overflow-hidden">
              <button
                onClick={() => toggleDevice(device.id)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/30 transition-colors text-left"
              >
                <Terminal size={16} className="text-primary shrink-0" />
                <span className="font-mono text-sm font-medium">{device.name}</span>
                <span className="text-xs text-muted-foreground font-mono">{device.ipAddress}</span>
                <Badge variant={device.status === 'online' ? 'success' : 'destructive'} className="text-[10px] ml-auto">
                  {device.status}
                </Badge>
              </button>
              {expandedDevices.has(device.id) && (
                <div className="border-t border-border bg-black/20 p-4">
                  <DeviceCommandList deviceId={device.id} deviceName={device.name} />
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </motion.div>
  );
}
