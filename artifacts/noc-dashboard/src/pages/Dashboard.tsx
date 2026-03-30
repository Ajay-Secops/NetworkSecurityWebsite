import { useListDevices } from "@workspace/api-client-react";
import { Card, Badge } from "@/components/ui";
import { Activity, Server, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { motion } from "framer-motion";

export default function Dashboard() {
  const { data: devices = [], isLoading: loadingDev } = useListDevices();

  const onlineCount = devices.filter(d => d.status === 'online').length;
  const offlineCount = devices.filter(d => d.status === 'offline').length;
  const unknownCount = devices.filter(d => d.status === 'unknown').length;

  const typeData = devices.reduce((acc, dev) => {
    const existing = acc.find(item => item.name === dev.type);
    if (existing) { existing.value += 1; } 
    else { acc.push({ name: dev.type, value: 1 }); }
    return acc;
  }, [] as {name: string, value: number}[]);

  if (loadingDev) return <div className="flex h-64 items-center justify-center text-primary font-mono animate-pulse">LOADING_TELEMETRY...</div>;

  const statCards = [
    { title: "Total Devices", value: devices.length, icon: Server, color: "text-blue-400" },
    { title: "Online", value: onlineCount, icon: CheckCircle2, color: "text-green-400" },
    { title: "Offline / Critical", value: offlineCount, icon: XCircle, color: "text-red-400" },
    { title: "Unknown State", value: unknownCount, icon: AlertCircle, color: "text-yellow-400" },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <header className="mb-8">
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Activity className="text-primary" /> SYSTEM OVERVIEW
        </h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">Live telemetry and network status</p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, i) => (
          <Card key={i} className="p-6 flex items-center gap-4 glow-border">
            <div className={`p-3 rounded-xl bg-background border border-border ${stat.color}`}>
              <stat.icon size={24} />
            </div>
            <div>
              <p className="text-sm font-mono text-muted-foreground">{stat.title}</p>
              <p className="text-3xl font-display font-bold">{stat.value}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <Card className="p-6 lg:col-span-2 glow-border">
          <h3 className="text-lg font-display font-bold mb-6 flex items-center gap-2">
            <Server className="text-primary" size={18}/> DEVICE DISTRIBUTION BY TYPE
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip 
                  cursor={{ fill: 'rgba(0,255,255,0.05)' }}
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: '#fff', borderRadius: '8px' }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {typeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={`hsl(180, 100%, ${30 + (index * 10)}%)`} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-0 overflow-hidden flex flex-col glow-border">
          <div className="p-4 border-b border-border bg-black/20">
            <h3 className="text-lg font-display font-bold flex items-center gap-2">
              <AlertCircle className="text-warning" size={18}/> ATTENTION REQUIRED
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {offlineCount === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground font-mono text-sm p-8 text-center opacity-50">
                <CheckCircle2 size={40} className="mb-2 text-success" />
                ALL SYSTEMS NOMINAL
              </div>
            ) : (
              <ul className="space-y-2">
                {devices.filter(d => d.status !== 'online').map(d => (
                  <li key={d.id} className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{d.name}</p>
                      <p className="text-xs font-mono text-muted-foreground">{d.ipAddress}</p>
                    </div>
                    <Badge variant="destructive">{d.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </motion.div>
  );
}
