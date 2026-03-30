import { useState } from "react";
import { Link } from "wouter";
import { useListDevices, useCreateDevice, useDeleteDevice, type CreateDeviceBodyType, type CreateDeviceBodyProtocol } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, Button, Input, Badge } from "@/components/ui";
import { Server, Plus, Search, Trash2, Edit, ChevronRight, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function Devices() {
  const { data: devices = [], isLoading } = useListDevices();
  const deleteMutation = useDeleteDevice();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const filteredDevices = devices.filter(d => 
    d.name.toLowerCase().includes(search.toLowerCase()) || 
    d.ipAddress.includes(search)
  );

  const handleDelete = async (id: number) => {
    if (confirm("Are you sure you want to remove this device from inventory?")) {
      await deleteMutation.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
            <Server className="text-primary" /> DEVICE INVENTORY
          </h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">Manage network security infrastructure</p>
        </div>
        <Button onClick={() => setShowAdd(!showAdd)}>
          <Plus size={16} className="mr-2" /> ADD DEVICE
        </Button>
      </div>

      <AnimatePresence>
        {showAdd && <AddDeviceForm onClose={() => setShowAdd(false)} />}
      </AnimatePresence>

      <Card className="glow-border overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-black/20 flex items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
            <Input 
              placeholder="Search by name or IP..." 
              className="pl-10 bg-background/50 border-primary/20 focus-visible:ring-primary/50 font-mono"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="outline" size="icon" onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/devices'] })}>
            <RefreshCw size={16} />
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs font-mono uppercase bg-secondary/50 text-muted-foreground border-b border-border">
              <tr>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">IP Address</th>
                <th className="px-6 py-4">Type / Protocol</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-primary font-mono animate-pulse">FETCHING_INVENTORY...</td></tr>
              ) : filteredDevices.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-muted-foreground font-mono">NO_DEVICES_FOUND</td></tr>
              ) : (
                filteredDevices.map((device) => (
                  <tr key={device.id} className="border-b border-border/50 hover:bg-white/[0.02] transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${
                          device.status === 'online' ? 'bg-success shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 
                          device.status === 'offline' ? 'bg-destructive shadow-[0_0_8px_rgba(239,68,68,0.6)]' : 'bg-warning'
                        }`} />
                        <span className="font-mono text-xs uppercase">{device.status}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-foreground">{device.name}</td>
                    <td className="px-6 py-4 font-mono text-muted-foreground">{device.ipAddress}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{device.type}</Badge>
                        <span className="text-muted-foreground font-mono text-xs">{device.protocol}:{device.port}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Link href={`/devices/${device.id}`}>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:text-primary"><ChevronRight size={16}/></Button>
                        </Link>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(device.id)}><Trash2 size={16}/></Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}

function AddDeviceForm({ onClose }: { onClose: () => void }) {
  const createMutation = useCreateDevice();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    name: "", ipAddress: "", type: "firewall" as CreateDeviceBodyType, protocol: "ssh" as CreateDeviceBodyProtocol, port: "22", username: "", password: ""
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMutation.mutateAsync({
        data: { ...formData, port: parseInt(formData.port) }
      });
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
      onClose();
    } catch (e) {
      alert("Failed to create device");
    }
  };

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden mb-6">
      <Card className="p-6 border-primary/50 shadow-[0_0_30px_rgba(0,255,255,0.1)]">
        <h3 className="text-lg font-display font-bold mb-4">INITIALIZE NEW DEVICE NODE</h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="text-xs font-mono text-primary mb-1 block">NODE NAME</label><Input required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} placeholder="fw-edge-01" /></div>
          <div><label className="text-xs font-mono text-primary mb-1 block">IP ADDRESS</label><Input required value={formData.ipAddress} onChange={e=>setFormData({...formData, ipAddress: e.target.value})} placeholder="10.0.0.1" /></div>
          <div>
            <label className="text-xs font-mono text-primary mb-1 block">DEVICE TYPE</label>
            <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.type} onChange={e=>setFormData({...formData, type: e.target.value as CreateDeviceBodyType})}>
              <option value="firewall">Firewall</option>
              <option value="router">Router</option>
              <option value="switch">Switch</option>
              <option value="load_balancer">Load Balancer</option>
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-xs font-mono text-primary mb-1 block">PROTOCOL</label>
              <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.protocol} onChange={e=>setFormData({...formData, protocol: e.target.value as CreateDeviceBodyProtocol})}>
                <option value="ssh">SSH</option>
                <option value="api">API</option>
                <option value="telnet">Telnet</option>
              </select>
            </div>
            <div className="w-24">
              <label className="text-xs font-mono text-primary mb-1 block">PORT</label>
              <Input required type="number" value={formData.port} onChange={e=>setFormData({...formData, port: e.target.value})} />
            </div>
          </div>
          <div><label className="text-xs font-mono text-primary mb-1 block">USERNAME</label><Input value={formData.username} onChange={e=>setFormData({...formData, username: e.target.value})} /></div>
          <div><label className="text-xs font-mono text-primary mb-1 block">PASSWORD / TOKEN</label><Input type="password" value={formData.password} onChange={e=>setFormData({...formData, password: e.target.value})} /></div>
          
          <div className="col-span-1 md:col-span-2 flex justify-end gap-3 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>CANCEL</Button>
            <Button type="submit" isLoading={createMutation.isPending}>INITIALIZE</Button>
          </div>
        </form>
      </Card>
    </motion.div>
  );
}
