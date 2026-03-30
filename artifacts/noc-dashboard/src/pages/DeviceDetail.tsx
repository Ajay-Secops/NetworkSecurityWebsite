import { useState } from "react";
import { useRoute } from "wouter";
import { useGetDevice, useGetDeviceStatus, useRunDeviceCommand } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, Button, Input, Badge } from "@/components/ui";
import { Server, Activity, Terminal as TerminalIcon, ShieldAlert, Cpu, MemoryStick, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { formatDate } from "@/lib/utils";

export default function DeviceDetail() {
  const [, params] = useRoute("/devices/:id");
  const id = parseInt(params?.id || "0");
  
  const { data: device, isLoading } = useGetDevice(id);
  const { data: status } = useGetDeviceStatus(id);
  
  const runMutation = useRunDeviceCommand();
  const queryClient = useQueryClient();
  const [command, setCommand] = useState("");

  if (isLoading) return <div className="p-8 text-primary font-mono animate-pulse">ACCESSING_NODE_DATA...</div>;
  if (!device) return <div className="p-8 text-destructive font-mono">NODE_NOT_FOUND</div>;

  const handleRunCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    try {
      await runMutation.mutateAsync({ id, data: { command } });
      setCommand("");
      queryClient.invalidateQueries({ queryKey: [`/api/devices/${id}`] });
    } catch(e) {
      alert("Command execution failed");
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-display font-bold text-foreground">{device.name}</h1>
            <Badge variant={device.status === 'online' ? 'success' : 'destructive'} className="uppercase font-mono text-[10px] tracking-wider">
              {device.status}
            </Badge>
          </div>
          <p className="text-muted-foreground font-mono text-sm">{device.ipAddress} • {device.type.replace('_', ' ')}</p>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-5 flex flex-col gap-2">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-2"><Activity size={14}/> SYSTEM STATUS</span>
          <span className={`text-xl font-bold font-mono ${status?.status === 'online' ? 'text-success' : 'text-destructive'}`}>
            {status?.status?.toUpperCase() || 'UNKNOWN'}
          </span>
        </Card>
        <Card className="p-5 flex flex-col gap-2">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-2"><Cpu size={14}/> CPU LOAD</span>
          <span className="text-xl font-bold font-mono text-foreground">{status?.cpuPercent !== undefined ? `${status.cpuPercent}%` : 'N/A'}</span>
        </Card>
        <Card className="p-5 flex flex-col gap-2">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-2"><MemoryStick size={14}/> MEMORY</span>
          <span className="text-xl font-bold font-mono text-foreground">{status?.memoryPercent !== undefined ? `${status.memoryPercent}%` : 'N/A'}</span>
        </Card>
        <Card className="p-5 flex flex-col gap-2">
          <span className="text-xs font-mono text-muted-foreground flex items-center gap-2"><Clock size={14}/> UPTIME</span>
          <span className="text-xl font-bold font-mono text-foreground">
            {status?.uptimeSeconds ? `${Math.floor(status.uptimeSeconds / 86400)}d ${Math.floor((status.uptimeSeconds % 86400)/3600)}h` : 'N/A'}
          </span>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Terminal Panel */}
        <Card className="glow-border flex flex-col h-[500px]">
          <div className="p-3 border-b border-border bg-black/40 flex justify-between items-center">
            <h3 className="font-display font-bold text-primary flex items-center gap-2"><TerminalIcon size={16}/> SECURE SHELL</h3>
            <span className="text-[10px] font-mono text-muted-foreground">{device.protocol.toUpperCase()} port {device.port}</span>
          </div>
          
          <div className="flex-1 terminal-panel rounded-none border-none m-0 flex flex-col-reverse">
            <div className="space-y-4">
              {device.recentCommands?.slice(0, 5).reverse().map((cmd, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span className="text-green-500">root@{device.name}:~#</span>
                    <span className="text-white">{cmd.command}</span>
                  </div>
                  <pre className="text-cyan-400 whitespace-pre-wrap font-mono text-xs opacity-80">{cmd.output}</pre>
                </div>
              ))}
              <div className="flex items-center gap-2 text-muted-foreground mt-4">
                <span className="text-green-500">root@{device.name}:~#</span>
                {runMutation.isPending && <span className="animate-pulse">_</span>}
              </div>
            </div>
          </div>

          <form onSubmit={handleRunCommand} className="p-2 border-t border-border bg-black/60 flex gap-2">
            <Input 
              className="font-mono bg-transparent border-none focus-visible:ring-0 text-primary h-8" 
              placeholder="Enter command..."
              value={command}
              onChange={e => setCommand(e.target.value)}
              disabled={runMutation.isPending}
            />
            <Button size="sm" type="submit" isLoading={runMutation.isPending}>EXECUTE</Button>
          </form>
        </Card>

        {/* Interfaces / Routing / Info */}
        <Card className="p-6">
          <h3 className="text-lg font-display font-bold mb-4 flex items-center gap-2"><Server size={18} className="text-primary"/> NETWORK INTERFACES</h3>
          {status?.interfaces && status.interfaces.length > 0 ? (
            <div className="space-y-2">
              {status.interfaces.map((iface, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded bg-secondary/50 border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${iface.status === 'up' ? 'bg-success' : 'bg-destructive'}`} />
                    <span className="font-mono text-sm font-bold text-foreground">{iface.name}</span>
                  </div>
                  <div className="flex gap-4 font-mono text-xs text-muted-foreground">
                    <span>{iface.ipAddress || 'UNASSIGNED'}</span>
                    <span>{iface.speed || 'AUTO'}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground font-mono text-sm">NO_INTERFACE_DATA_AVAILABLE</div>
          )}
        </Card>
      </div>
    </motion.div>
  );
}
