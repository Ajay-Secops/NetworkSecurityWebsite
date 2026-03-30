import { db, devicesTable } from "@workspace/db";

const seedDevices = [
  {
    name: "FW-CORE-01",
    ipAddress: "192.168.1.1",
    port: 22,
    type: "firewall" as const,
    protocol: "ssh" as const,
    vendor: "Palo Alto Networks",
    model: "PA-5220",
    location: "DC1-Rack-A01",
    status: "online" as const,
    notes: "Primary perimeter firewall",
  },
  {
    name: "FW-CORE-02",
    ipAddress: "192.168.1.2",
    port: 22,
    type: "firewall" as const,
    protocol: "ssh" as const,
    vendor: "Fortinet",
    model: "FortiGate 600E",
    location: "DC1-Rack-A02",
    status: "online" as const,
    notes: "HA failover firewall",
  },
  {
    name: "RTR-EDGE-01",
    ipAddress: "10.0.0.1",
    port: 22,
    type: "router" as const,
    protocol: "ssh" as const,
    vendor: "Cisco",
    model: "ASR 9001",
    location: "DC1-Rack-B01",
    status: "online" as const,
    notes: "Edge BGP router",
  },
  {
    name: "SW-DIST-01",
    ipAddress: "10.1.1.1",
    port: 22,
    type: "switch" as const,
    protocol: "ssh" as const,
    vendor: "Cisco",
    model: "Catalyst 9300",
    location: "DC1-Rack-C01",
    status: "online" as const,
    notes: "Distribution layer switch",
  },
  {
    name: "SW-ACCESS-05",
    ipAddress: "10.1.2.5",
    port: 22,
    type: "switch" as const,
    protocol: "ssh" as const,
    vendor: "Juniper",
    model: "EX4300",
    location: "Floor-2-Rack-D05",
    status: "unknown" as const,
    notes: "Access switch - port 24 flapping",
  },
  {
    name: "IDS-SENSOR-01",
    ipAddress: "172.16.0.10",
    port: 443,
    type: "ids_ips" as const,
    protocol: "api" as const,
    vendor: "Snort",
    model: "IDS 4500",
    location: "DC1-Rack-E01",
    status: "online" as const,
    notes: "Inline IPS sensor",
  },
  {
    name: "LB-WEB-01",
    ipAddress: "192.168.2.100",
    port: 443,
    type: "load_balancer" as const,
    protocol: "api" as const,
    vendor: "F5 Networks",
    model: "BIG-IP 2200s",
    location: "DC1-Rack-F01",
    status: "online" as const,
    notes: "Web tier load balancer",
  },
  {
    name: "AP-OFFICE-12",
    ipAddress: "10.5.0.12",
    port: 22,
    type: "access_point" as const,
    protocol: "ssh" as const,
    vendor: "Cisco",
    model: "Catalyst 9130AX",
    location: "Office-Floor-3",
    status: "offline" as const,
    notes: "Offline - scheduled maintenance",
  },
];

export async function seedDatabase() {
  const existing = await db.select().from(devicesTable);
  if (existing.length > 0) {
    return;
  }
  
  await db.insert(devicesTable).values(seedDevices);
  console.log(`Seeded ${seedDevices.length} devices`);
}
