import type { Device } from "@workspace/db";

const DEVICE_COMMAND_OUTPUTS: Record<string, (device: Device) => string> = {
  "show version": (d) => `
${d.vendor ?? "Generic"} ${d.type.toUpperCase()} ${d.model ?? ""}
Software Version: 15.4(2)T1
IOS (tm) Software, Version 15.4(2)T1, RELEASE SOFTWARE
Copyright (c) 1986-2024 by ${d.vendor ?? "Generic Networks"} Systems, Inc.
Compiled Mon 28-Jan-24 09:34 by prod_rel_team
ROM: System Bootstrap, Version 15.1(4)M4
${d.name} uptime is 47 days, 3 hours, 22 minutes
System returned to ROM by reload at 12:34:55 UTC Fri Jan 12 2024
System image file is "flash:c2900-universalk9-mz.SPA.154-2.T1.bin"
Processor board ID ${Math.random().toString(36).substring(2, 10).toUpperCase()}
${d.type === "router" ? "2 FastEthernet interfaces\n4 GigabitEthernet interfaces" : "24 GigabitEthernet interfaces\n4 TenGigabitEthernet interfaces"}
512K bytes of non-volatile configuration memory.
4096K bytes of NVRAM.
255872K bytes of ATA Flash system (Read/Write)
Configuration register is 0x2102
`.trim(),

  "show interfaces": (d) => {
    const ifaces = d.type === "router"
      ? ["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2", "Loopback0"]
      : ["GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/3", "GigabitEthernet0/24", "TenGigabitEthernet0/1"];
    return ifaces.map((iface, i) => {
      const up = Math.random() > 0.15;
      return `${iface} is ${up ? "up" : "down"}, line protocol is ${up ? "up" : "down"}
  Hardware is Integrated Fabric Switch, address is ${generateMac()}
  Internet address is 10.${i + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}/24
  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec,
     reliability 255/255, txload 1/255, rxload 1/255
  ${up ? "5 minute input rate 12340 bits/sec, 14 packets/sec" : ""}
  ${up ? "5 minute output rate 98200 bits/sec, 120 packets/sec" : ""}`;
    }).join("\n\n");
  },

  "show ip route": (d) => `
Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       E1 - OSPF external type 1, E2 - OSPF external type 2
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2

Gateway of last resort is 192.168.1.1 to network 0.0.0.0
S*    0.0.0.0/0 [1/0] via 192.168.1.1
      10.0.0.0/8 is variably subnetted, 6 subnets, 2 masks
C        10.1.0.0/24 is directly connected, GigabitEthernet0/0
L        10.1.0.1/32 is directly connected, GigabitEthernet0/0
C        10.2.0.0/24 is directly connected, GigabitEthernet0/1
L        10.2.0.1/32 is directly connected, GigabitEthernet0/1
O        10.3.0.0/24 [110/2] via 10.1.0.2, 01:23:45, GigabitEthernet0/0
B        10.100.0.0/16 [200/0] via 192.168.50.1, 2d03h
      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.1.0/24 is directly connected, GigabitEthernet0/2
`.trim(),

  "show running-config": (d) => `
!
! Last configuration change at 14:32:01 UTC Mon Mar 18 2024
!
version 15.4
service timestamps debug datetime msec
service timestamps log datetime msec
no service password-encryption
!
hostname ${d.name}
!
ip domain-name noc.internal
!
interface GigabitEthernet0/0
 description WAN_UPLINK
 ip address 192.168.1.${Math.floor(Math.random() * 254) + 1} 255.255.255.0
 no shutdown
!
interface GigabitEthernet0/1
 description LAN_CORE
 ip address 10.1.0.1 255.255.255.0
 no shutdown
!
router ospf 1
 router-id 1.1.1.1
 network 10.0.0.0 0.255.255.255 area 0
!
ip access-list extended MGMT_ACL
 permit tcp 10.0.0.0 0.0.0.255 any eq 22
 deny   ip any any log
!
end`.trim(),

  "show cpu": (d) => {
    const cpu = (Math.random() * 40 + 2).toFixed(1);
    return `CPU utilization for five seconds: ${cpu}%/${(parseFloat(cpu) * 0.3).toFixed(1)}%; one minute: ${(parseFloat(cpu) * 1.1).toFixed(1)}%; five minutes: ${(parseFloat(cpu) * 0.9).toFixed(1)}%`;
  },

  "show memory": (d) => {
    const total = 524288;
    const used = Math.floor(Math.random() * 200000 + 100000);
    const free = total - used;
    return `
              Head    Total(b)     Used(b)     Free(b)   Lowest(b)  Largest(b)
Processor  7F4A0010   ${total}     ${used}     ${free}     ${free - 10000}     ${free - 5000}
I/O        7F200020    ${total / 4}      ${used / 4}      ${free / 4}       ${(free / 4) - 1000}      ${(free / 4) - 500}
`.trim();
  },

  "ping": (d) => `
Type escape sequence to abort.
Sending 5, 100-byte ICMP Echos to ${d.ipAddress}, timeout is 2 seconds:
!!!!!
Success rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms`.trim(),

  "show log": (d) => {
    const now = new Date();
    return [
      `*${formatDate(now)}: %SYS-5-CONFIG_I: Configured from console by admin on vty0 (${d.ipAddress})`,
      `*${formatDate(new Date(now.getTime() - 300000))}: %OSPF-5-ADJCHG: Process 1, Nbr 10.1.0.2 on GigabitEthernet0/0 from LOADING to FULL, Loading Done`,
      `*${formatDate(new Date(now.getTime() - 600000))}: %LINK-3-UPDOWN: Interface GigabitEthernet0/1, changed state to up`,
      `*${formatDate(new Date(now.getTime() - 900000))}: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to up`,
      `*${formatDate(new Date(now.getTime() - 3600000))}: %SYS-5-RELOAD: Reload commanded by console`,
    ].join("\n");
  },
};

function generateMac(): string {
  return Array.from({ length: 6 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, "0")).join(":");
}

function formatDate(d: Date): string {
  return d.toISOString().replace("T", " ").substring(0, 19) + " UTC";
}

export function simulateDeviceCommand(device: Device, command: string): string {
  const normalized = command.trim().toLowerCase();

  for (const [key, fn] of Object.entries(DEVICE_COMMAND_OUTPUTS)) {
    if (normalized === key || normalized.startsWith(key + " ") || normalized.startsWith(key)) {
      return fn(device);
    }
  }

  if (normalized.startsWith("show ")) {
    return `% Command '${command}' not recognized or not supported in simulation mode.`;
  }

  if (normalized.startsWith("ping ")) {
    const target = command.split(" ")[1];
    const success = Math.random() > 0.1;
    if (success) {
      return `Type escape sequence to abort.
Sending 5, 100-byte ICMP Echos to ${target}, timeout is 2 seconds:
!!!!!
Success rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms`;
    } else {
      return `Type escape sequence to abort.
Sending 5, 100-byte ICMP Echos to ${target}, timeout is 2 seconds:
.....
Success rate is 0 percent (0/5)`;
    }
  }

  if (normalized.startsWith("traceroute ")) {
    const target = command.split(" ")[1];
    return `Type escape sequence to abort.
Tracing the route to ${target} (${target})
VRF info: (vrf in name/id, vrf out name/id)
  1 10.1.0.1 1 msec 1 msec 1 msec
  2 192.168.1.1 2 msec 1 msec 2 msec
  3 ${target} 4 msec 3 msec 3 msec`;
  }

  return `% Unrecognized command: ${command}
% Type "?" for a list of available commands in simulation mode.`;
}

export function simulateDeviceStatus(device: Device): {
  deviceId: number;
  status: string;
  uptimeSeconds: number;
  cpuPercent: number;
  memoryPercent: number;
  interfaces: Array<{ name: string; status: string; ipAddress: string | null; speed: string | null }>;
  lastChecked: string;
} {
  const statusRoll = Math.random();
  const status = statusRoll > 0.1 ? "online" : statusRoll > 0.05 ? "unknown" : "offline";

  const ifaceCount = device.type === "switch" ? 8 : device.type === "router" ? 4 : 6;
  const interfaces = Array.from({ length: ifaceCount }, (_, i) => {
    const ifUp = Math.random() > 0.15;
    const names = device.type === "switch"
      ? ["GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/3", "GigabitEthernet0/4", "GigabitEthernet0/5", "GigabitEthernet0/6", "GigabitEthernet0/7", "GigabitEthernet0/8"]
      : ["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2", "GigabitEthernet0/3", "Management0", "Loopback0"];
    return {
      name: names[i] ?? `Interface${i}`,
      status: ifUp ? "up" : "down",
      ipAddress: ifUp ? `10.${i + 1}.0.${Math.floor(Math.random() * 254) + 1}` : null,
      speed: ifUp ? "1 Gbps" : null,
    };
  });

  return {
    deviceId: device.id,
    status,
    uptimeSeconds: Math.floor(Math.random() * 3600 * 24 * 60),
    cpuPercent: parseFloat((Math.random() * 35 + 2).toFixed(1)),
    memoryPercent: parseFloat((Math.random() * 50 + 20).toFixed(1)),
    interfaces,
    lastChecked: new Date().toISOString(),
  };
}
