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

export function simulateSecurityOperation(type: string, device: any, params: Record<string, any>): string {
  const vendor = device?.vendor?.toLowerCase() ?? "cisco";
  const deviceName = device?.name ?? "DEVICE";
  const ts = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

  switch (type) {
    case "firewall_rule": {
      const { action, src, sourceIp, dst, destIp, port, protocol, description, operation } = params;
      const srcAddr = sourceIp ?? src ?? "any";
      const dstAddr = destIp ?? dst ?? "any";
      const act = action ?? "deny";
      const proto = protocol ?? "ip";
      const portStr = port && port !== "any" ? `eq ${port}` : "";

      if (vendor.includes("palo") || vendor.includes("fortinet")) {
        return `[${ts}] ${deviceName}: Applying firewall policy rule...
set firewall policy rule-name "RULE_${Date.now()}"
  action ${act}
  source-address ${srcAddr}
  destination-address ${dstAddr}
  application ${proto}
  service ${portStr || "any"}
  description "${description ?? "NOC auto-created rule"}"
commit

Policy commit successful. Rule applied to all interfaces.
[OK] Firewall rule ${act.toUpperCase()} ${srcAddr} -> ${dstAddr} [${proto}/${portStr || "any"}] created`;
      }

      return `[${ts}] ${deviceName}: Configuring access control list...
configure terminal
ip access-list extended NOC_POLICY
 ${act === "deny" ? "deny" : "permit"} ${proto} ${srcAddr} ${dstAddr} ${portStr}
 remark ${description ?? "NOC auto-created"}
exit
commit

Uncommitted changes applied.
[OK] ACL rule: ${act.toUpperCase()} ${proto} ${srcAddr} -> ${dstAddr} ${portStr || ""}`;
    }

    case "static_route": {
      const { network, gateway, interface: iface, metric } = params;
      const [net, prefix] = (network ?? "0.0.0.0/0").split("/");
      const mask = prefixToMask(parseInt(prefix ?? "24"));
      return `[${ts}] ${deviceName}: Adding static route...
configure terminal
ip route ${net} ${mask} ${gateway ?? "0.0.0.0"} ${metric ?? "1"}
exit
write memory

Building configuration... [OK]
[OK] Static route added: ${network} via ${gateway} (metric ${metric ?? "1"}) on ${iface ?? "best-path"}`;
    }

    case "nat_rule": {
      const { type: natType, originalSrc, translatedSrc, originalDst, translatedDst, port } = params;
      if (natType === "destination") {
        return `[${ts}] ${deviceName}: Configuring destination NAT...
configure terminal
ip nat inside destination list NAT_DST_LIST pool DNAT_POOL
ip nat pool DNAT_POOL ${translatedDst ?? "10.0.0.1"} ${translatedDst ?? "10.0.0.1"} prefix-length 32
exit

[OK] DNAT rule: ${originalDst ?? "any"} -> ${translatedDst ?? "10.0.0.1"} ${port ? `port ${port}` : ""}`;
      }
      return `[${ts}] ${deviceName}: Configuring source NAT/PAT...
configure terminal
ip access-list extended NAT_ACL
 permit ip ${originalSrc ?? "any"} any
exit
ip nat inside source list NAT_ACL interface ${vendor.includes("cisco") ? "GigabitEthernet0/0" : "wan1"} overload
exit

[OK] SNAT/PAT rule: ${originalSrc ?? "any"} -> ${translatedSrc ?? "interface"} (overload)`;
    }

    case "acl_entry": {
      const { aclName, sequence, action: aclAction, protocol: aclProto, src: aclSrc, sourceIp, dst: aclDst, destIp } = params;
      const srcA = sourceIp ?? aclSrc ?? "any";
      const dstA = destIp ?? aclDst ?? "any";
      return `[${ts}] ${deviceName}: Modifying access control list...
configure terminal
ip access-list extended ${aclName ?? "SECURITY_ACL"}
 ${sequence ?? "10"} ${aclAction ?? "deny"} ${aclProto ?? "ip"} ${srcA} ${dstA}
exit
interface GigabitEthernet0/0
 ip access-group ${aclName ?? "SECURITY_ACL"} in
exit

[OK] ACL "${aclName}" entry added: seq ${sequence ?? "10"} ${(aclAction ?? "deny").toUpperCase()} ${aclProto ?? "ip"} ${srcA} -> ${dstA}`;
    }

    case "policy_object": {
      const { type: objType, name: objName, value: objValue, description: objDesc } = params;
      if (vendor.includes("palo") || vendor.includes("fortinet")) {
        return `[${ts}] ${deviceName}: Creating policy object...
set address "${objName}" ${objType === "address" ? `ip-netmask ${objValue}` : `fqdn ${objValue}`}
set address "${objName}" description "${objDesc ?? "NOC auto-created"}"
commit

[OK] ${objType ?? "address"} object "${objName}" = ${objValue} created`;
      }
      return `[${ts}] ${deviceName}: Creating network object...
configure terminal
object network ${objName ?? "OBJ_NEW"}
 ${objType === "host" ? `host ${objValue}` : `subnet ${objValue?.replace("/", " ") ?? "0.0.0.0 0.0.0.0"}`}
 description ${objDesc ?? "NOC auto-created"}
exit

[OK] Object "${objName}" (${objType ?? "subnet"}) = ${objValue} created`;
    }

    case "interface_config": {
      const { interface: ifName, ipAddress, subnet, description: ifDesc, enabled, vlan } = params;
      const lines = [
        `[${ts}] ${deviceName}: Configuring interface ${ifName}...`,
        `configure terminal`,
        `interface ${ifName ?? "GigabitEthernet0/1"}`,
      ];
      if (ifDesc) lines.push(` description ${ifDesc}`);
      if (ipAddress) lines.push(` ip address ${ipAddress} ${subnet ?? "255.255.255.0"}`);
      if (vlan) lines.push(` switchport access vlan ${vlan}`, ` switchport mode access`);
      lines.push(enabled === false ? " shutdown" : " no shutdown");
      lines.push(`exit`, `write memory`, ``, `[OK] Interface ${ifName} configured (${enabled !== false ? "up" : "shutdown"})`);
      return lines.join("\n");
    }

    case "vpn_tunnel": {
      const { name: vpnName, peerIp, localSubnet, remoteSubnet, ikeVersion, preSharedKey } = params;
      return `[${ts}] ${deviceName}: Configuring site-to-site VPN...
configure terminal
crypto ikev${ikeVersion ?? "2"} keyring VPN_KEYRING
 peer ${vpnName ?? "PEER_SITE"}
  address ${peerIp ?? "0.0.0.0"}
  pre-shared-key local *****
  pre-shared-key remote *****
 !
!
crypto ikev${ikeVersion ?? "2"} profile VPN_PROFILE
 match identity remote address ${peerIp ?? "0.0.0.0"}
 authentication remote pre-share
 authentication local pre-share
 keyring local VPN_KEYRING
!
crypto ipsec transform-set TS esp-aes 256 esp-sha256-hmac
 mode tunnel
!
crypto map CM_VPN 10 ipsec-isakmp
 set peer ${peerIp ?? "0.0.0.0"}
 set transform-set TS
 set ikev${ikeVersion ?? "2"}-profile VPN_PROFILE
 match address VPN_CRYPTO_ACL
!
ip access-list extended VPN_CRYPTO_ACL
 permit ip ${localSubnet ?? "10.0.0.0 0.0.0.255"} ${remoteSubnet ?? "10.10.0.0 0.0.0.255"}
!
interface GigabitEthernet0/0
 crypto map CM_VPN
!
exit

[OK] VPN tunnel "${vpnName ?? "SITE_TO_SITE"}" configured
    Peer: ${peerIp}
    Local: ${localSubnet}  Remote: ${remoteSubnet}
    IKEv${ikeVersion ?? "2"} / AES-256 / SHA256
    Status: Negotiating...`;
    }

    default:
      return `[${ts}] ${deviceName}: Operation "${type}" executed`;
  }
}

function prefixToMask(prefix: number): string {
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return [(mask >>> 24) & 0xff, (mask >>> 16) & 0xff, (mask >>> 8) & 0xff, mask & 0xff].join(".");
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
