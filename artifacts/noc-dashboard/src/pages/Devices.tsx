import { useState } from "react";
import { Link } from "wouter";
import { useListDevices, useCreateDevice, useDeleteDevice, useUpdateDevice, type CreateDeviceBodyType, type CreateDeviceBodyProtocol, type Device } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, Button, Input, Badge } from "@/components/ui";
import { Server, Plus, Search, Trash2, Edit, ChevronRight, RefreshCw, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type DeviceFormData = {
  name: string;
  ipAddress: string;
  type: CreateDeviceBodyType;
  protocol: CreateDeviceBodyProtocol;
  port: string;
  username: string;
  password: string;
  vendor: string;
  model: string;
  location: string;
  cloudProvider: string;
};

const defaultFormData: DeviceFormData = {
  name: "", ipAddress: "", type: "firewall", protocol: "ssh", port: "22",
  username: "", password: "", vendor: "Palo Alto Networks", model: "", location: "",
  cloudProvider: "On-Premises",
};

export default function Devices() {
  const { data: devices = [], isLoading } = useListDevices();
  const deleteMutation = useDeleteDevice();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editDevice, setEditDevice] = useState<Device | null>(null);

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

  const handleEditClick = (device: Device) => {
    setShowAdd(false);
    setEditDevice(device);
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
        <Button onClick={() => { setShowAdd(!showAdd); setEditDevice(null); }}>
          <Plus size={16} className="mr-2" /> ADD DEVICE
        </Button>
      </div>

      <AnimatePresence>
        {showAdd && <AddDeviceForm onClose={() => setShowAdd(false)} />}
        {editDevice && (
          <EditDeviceForm 
            key={editDevice.id}
            device={editDevice} 
            onClose={() => setEditDevice(null)} 
          />
        )}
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
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={() => handleEditClick(device)}><Edit size={16}/></Button>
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

function DeviceFormFields({ formData, setFormData }: { formData: DeviceFormData; setFormData: React.Dispatch<React.SetStateAction<DeviceFormData>> }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div><label className="text-xs font-mono text-primary mb-1 block">NODE NAME</label><Input required value={formData.name} onChange={e=>setFormData(f=>({...f, name: e.target.value}))} placeholder="fw-edge-01" /></div>
      <div><label className="text-xs font-mono text-primary mb-1 block">IP ADDRESS</label><Input required value={formData.ipAddress} onChange={e=>setFormData(f=>({...f, ipAddress: e.target.value}))} placeholder="10.0.0.1" /></div>
      <div>
        <label className="text-xs font-mono text-primary mb-1 block">DEVICE TYPE</label>
        <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.type} onChange={e=>setFormData(f=>({...f, type: e.target.value as CreateDeviceBodyType}))}>
          <option value="firewall">Firewall</option>
          <option value="router">Router</option>
          <option value="switch">Switch</option>
          <option value="load_balancer">Load Balancer</option>
          <option value="access_point">Access Point</option>
          <option value="ids_ips">IDS/IPS</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="text-xs font-mono text-primary mb-1 block">PROTOCOL</label>
          <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.protocol} onChange={e=>setFormData(f=>({...f, protocol: e.target.value as CreateDeviceBodyProtocol}))}>
            <option value="ssh">SSH</option>
            <option value="api">API</option>
            <option value="telnet">Telnet</option>
            <option value="snmp">SNMP</option>
          </select>
        </div>
        <div className="w-24">
          <label className="text-xs font-mono text-primary mb-1 block">PORT</label>
          <Input required type="number" value={formData.port} onChange={e=>setFormData(f=>({...f, port: e.target.value}))} />
        </div>
      </div>
      <div><label className="text-xs font-mono text-primary mb-1 block">USERNAME</label><Input value={formData.username} onChange={e=>setFormData(f=>({...f, username: e.target.value}))} /></div>
      <div><label className="text-xs font-mono text-primary mb-1 block">PASSWORD / TOKEN</label><Input type="password" value={formData.password} onChange={e=>setFormData(f=>({...f, password: e.target.value}))} placeholder="Leave blank to keep current" /></div>
      <div>
        <label className="text-xs font-mono text-primary mb-1 block">VENDOR</label>
        <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.vendor} onChange={e=>setFormData(f=>({...f, vendor: e.target.value}))}>
          <optgroup label="Firewall / NGFW">
            <option value="Palo Alto Networks">Palo Alto Networks</option>
            <option value="Fortinet">Fortinet</option>
            <option value="Check Point">Check Point</option>
            <option value="Cisco">Cisco</option>
            <option value="Juniper Networks">Juniper Networks</option>
            <option value="SonicWall">SonicWall</option>
            <option value="WatchGuard">WatchGuard</option>
            <option value="Sophos">Sophos</option>
            <option value="Barracuda Networks">Barracuda Networks</option>
            <option value="Stormshield">Stormshield</option>
          </optgroup>
          <optgroup label="Router / Switching">
            <option value="Cisco">Cisco</option>
            <option value="Juniper Networks">Juniper Networks</option>
            <option value="Arista Networks">Arista Networks</option>
            <option value="HPE / Aruba">HPE / Aruba</option>
            <option value="Extreme Networks">Extreme Networks</option>
            <option value="MikroTik">MikroTik</option>
            <option value="Ubiquiti">Ubiquiti</option>
            <option value="Huawei">Huawei</option>
            <option value="Nokia">Nokia</option>
            <option value="Netgear">Netgear</option>
          </optgroup>
          <optgroup label="Load Balancer / ADC">
            <option value="F5 Networks">F5 Networks</option>
            <option value="Citrix (NetScaler)">Citrix (NetScaler)</option>
            <option value="A10 Networks">A10 Networks</option>
            <option value="Radware">Radware</option>
            <option value="Kemp Technologies">Kemp Technologies</option>
            <option value="HAProxy">HAProxy</option>
          </optgroup>
          <optgroup label="IDS / IPS">
            <option value="Snort / Cisco Firepower">Snort / Cisco Firepower</option>
            <option value="Suricata">Suricata</option>
            <option value="Palo Alto Networks">Palo Alto Networks</option>
            <option value="Trend Micro TippingPoint">Trend Micro TippingPoint</option>
            <option value="IBM QRadar">IBM QRadar</option>
            <option value="McAfee / Trellix">McAfee / Trellix</option>
          </optgroup>
          <optgroup label="Wireless / Access Point">
            <option value="Cisco Meraki">Cisco Meraki</option>
            <option value="HPE / Aruba">HPE / Aruba</option>
            <option value="Ubiquiti UniFi">Ubiquiti UniFi</option>
            <option value="Ruckus (CommScope)">Ruckus (CommScope)</option>
            <option value="Fortinet FortiAP">Fortinet FortiAP</option>
            <option value="Extreme Networks">Extreme Networks</option>
          </optgroup>
          <optgroup label="Other">
            <option value="Generic">Generic</option>
            <option value="Other">Other</option>
          </optgroup>
        </select>
      </div>
      <div><label className="text-xs font-mono text-primary mb-1 block">MODEL</label><Input value={formData.model} onChange={e=>setFormData(f=>({...f, model: e.target.value}))} placeholder="ASA 5516-X, SRX300..." /></div>
      <div>
        <label className="text-xs font-mono text-primary mb-1 block">CLOUD / DEPLOYMENT</label>
        <select className="flex h-10 w-full rounded-md border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" value={formData.cloudProvider} onChange={e=>setFormData(f=>({...f, cloudProvider: e.target.value}))}>
          <optgroup label="On-Premises">
            <option value="On-Premises">On-Premises</option>
          </optgroup>
          <optgroup label="Public Cloud — Americas">
            <option value="Amazon Web Services (AWS)">Amazon Web Services (AWS)</option>
            <option value="Microsoft Azure">Microsoft Azure</option>
            <option value="Google Cloud Platform (GCP)">Google Cloud Platform (GCP)</option>
            <option value="Oracle Cloud Infrastructure (OCI)">Oracle Cloud Infrastructure (OCI)</option>
            <option value="IBM Cloud">IBM Cloud</option>
          </optgroup>
          <optgroup label="Public Cloud — Asia-Pacific">
            <option value="Alibaba Cloud">Alibaba Cloud</option>
            <option value="Huawei Cloud">Huawei Cloud</option>
            <option value="Tencent Cloud">Tencent Cloud</option>
            <option value="Baidu AI Cloud">Baidu AI Cloud</option>
            <option value="NTT Cloud (Japan)">NTT Cloud (Japan)</option>
            <option value="Naver Cloud (Korea)">Naver Cloud (Korea)</option>
          </optgroup>
          <optgroup label="Public Cloud — EMEA">
            <option value="OVHcloud">OVHcloud</option>
            <option value="Deutsche Telekom (OTC)">Deutsche Telekom (OTC)</option>
            <option value="SAP Business Technology Platform">SAP Business Technology Platform</option>
            <option value="Hetzner Cloud">Hetzner Cloud</option>
          </optgroup>
          <optgroup label="Developer / Edge Cloud">
            <option value="DigitalOcean">DigitalOcean</option>
            <option value="Linode (Akamai Cloud)">Linode (Akamai Cloud)</option>
            <option value="Vultr">Vultr</option>
            <option value="Cloudflare">Cloudflare</option>
            <option value="Fastly">Fastly</option>
          </optgroup>
          <optgroup label="Enterprise / Private Cloud">
            <option value="VMware Cloud">VMware Cloud</option>
            <option value="Equinix Metal">Equinix Metal</option>
            <option value="Rackspace">Rackspace</option>
            <option value="Nutanix Cloud">Nutanix Cloud</option>
            <option value="Red Hat OpenShift / Hybrid">Red Hat OpenShift / Hybrid</option>
          </optgroup>
          <optgroup label="Telecoms / Carrier Cloud">
            <option value="AT&T Synaptic Cloud">AT&T Synaptic Cloud</option>
            <option value="Verizon Edge Compute">Verizon Edge Compute</option>
            <option value="AWS Outposts">AWS Outposts</option>
            <option value="Azure Arc">Azure Arc</option>
            <option value="GCP Anthos">GCP Anthos</option>
          </optgroup>
        </select>
      </div>
      <div className="md:col-span-2"><label className="text-xs font-mono text-primary mb-1 block">LOCATION</label><Input value={formData.location} onChange={e=>setFormData(f=>({...f, location: e.target.value}))} placeholder="DC1-Rack-12A / us-east-1 / westeurope" /></div>
    </div>
  );
}

function AddDeviceForm({ onClose }: { onClose: () => void }) {
  const createMutation = useCreateDevice();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState<DeviceFormData>(defaultFormData);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMutation.mutateAsync({
        data: {
          name: formData.name,
          ipAddress: formData.ipAddress,
          type: formData.type,
          protocol: formData.protocol,
          port: parseInt(formData.port),
          username: formData.username || undefined,
          password: formData.password || undefined,
          vendor: formData.vendor || undefined,
          model: formData.model || undefined,
          location: formData.location || undefined,
          cloudProvider: formData.cloudProvider || undefined,
        } as any
      });
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
      onClose();
    } catch {
      alert("Failed to create device");
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mb-6">
      <Card className="p-6 border-primary/50 shadow-[0_0_30px_rgba(0,255,255,0.1)]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-display font-bold">INITIALIZE NEW DEVICE NODE</h3>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}><X size={16}/></Button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DeviceFormFields formData={formData} setFormData={setFormData} />
          <div className="flex justify-end gap-3 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>CANCEL</Button>
            <Button type="submit" isLoading={createMutation.isPending}>INITIALIZE</Button>
          </div>
        </form>
      </Card>
    </motion.div>
  );
}

function EditDeviceForm({ device, onClose }: { device: Device; onClose: () => void }) {
  const updateMutation = useUpdateDevice();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState<DeviceFormData>({
    name: device.name,
    ipAddress: device.ipAddress,
    type: device.type as CreateDeviceBodyType,
    protocol: device.protocol as CreateDeviceBodyProtocol,
    port: String(device.port),
    username: device.username ?? "",
    password: "",
    vendor: device.vendor ?? "Palo Alto Networks",
    model: device.model ?? "",
    location: device.location ?? "",
    cloudProvider: (device as any).cloudProvider ?? "On-Premises",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateMutation.mutateAsync({
        id: device.id,
        data: {
          name: formData.name,
          ipAddress: formData.ipAddress,
          type: formData.type,
          protocol: formData.protocol,
          port: parseInt(formData.port),
          username: formData.username || undefined,
          ...(formData.password ? { password: formData.password } : {}),
          vendor: formData.vendor || undefined,
          model: formData.model || undefined,
          location: formData.location || undefined,
          cloudProvider: formData.cloudProvider || undefined,
        } as any
      });
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
      onClose();
    } catch {
      alert("Failed to update device");
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="mb-6">
      <Card className="p-6 border-yellow-500/50 shadow-[0_0_30px_rgba(255,200,0,0.1)]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-display font-bold text-yellow-400">MODIFY DEVICE: <span className="text-foreground">{device.name}</span></h3>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}><X size={16}/></Button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DeviceFormFields formData={formData} setFormData={setFormData} />
          <div className="flex justify-end gap-3 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>CANCEL</Button>
            <Button type="submit" className="border-yellow-500/50 hover:bg-yellow-500/20" isLoading={updateMutation.isPending}>UPDATE DEVICE</Button>
          </div>
        </form>
      </Card>
    </motion.div>
  );
}
