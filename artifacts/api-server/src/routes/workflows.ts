import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { workflowsTable, workflowRunsTable, devicesTable } from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { simulateDeviceCommand, simulateSecurityOperation } from "../lib/deviceSimulator";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();
router.use("/workflows", requireAuth);

router.get("/workflows", async (req, res) => {
  const userId = req.user!.id;
  const rows = await db
    .select()
    .from(workflowsTable)
    .where(eq(workflowsTable.userId, userId))
    .orderBy(desc(workflowsTable.updatedAt));
  res.json(rows);
});

router.get("/workflows/templates", async (_req, res) => {
  res.json(BUILT_IN_TEMPLATES);
});

router.post("/workflows", async (req, res) => {
  const { name, description, tags, nodes, edges, isTemplate } = req.body;
  if (!name) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  const userId = req.user!.id;
  const [wf] = await db
    .insert(workflowsTable)
    .values({ name, description: description ?? null, tags: tags ?? [], nodes: nodes ?? [], edges: edges ?? [], isTemplate: isTemplate ?? false, userId })
    .returning();
  res.status(201).json(wf);
});

router.get("/workflows/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const userId = req.user!.id;
  const [wf] = await db
    .select()
    .from(workflowsTable)
    .where(and(eq(workflowsTable.id, id), eq(workflowsTable.userId, userId)));
  if (!wf) {
    res.status(404).json({ error: "Workflow not found" });
    return;
  }
  res.json(wf);
});

router.put("/workflows/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const userId = req.user!.id;
  const { name, description, tags, nodes, edges, isTemplate } = req.body;
  const [updated] = await db
    .update(workflowsTable)
    .set({ name, description, tags, nodes, edges, isTemplate, updatedAt: new Date() })
    .where(and(eq(workflowsTable.id, id), eq(workflowsTable.userId, userId)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Workflow not found" });
    return;
  }
  res.json(updated);
});

router.delete("/workflows/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const userId = req.user!.id;
  const [deleted] = await db
    .delete(workflowsTable)
    .where(and(eq(workflowsTable.id, id), eq(workflowsTable.userId, userId)))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Workflow not found" });
    return;
  }
  res.status(204).send();
});

router.post("/workflows/:id/run", async (req, res) => {
  const id = parseInt(req.params.id);
  const userId = req.user!.id;
  const { deviceId, inputParams } = req.body;

  const [wf] = await db
    .select()
    .from(workflowsTable)
    .where(and(eq(workflowsTable.id, id), eq(workflowsTable.userId, userId)));
  if (!wf) {
    res.status(404).json({ error: "Workflow not found" });
    return;
  }

  let device = null;
  if (deviceId) {
    const [d] = await db.select().from(devicesTable).where(eq(devicesTable.id, deviceId));
    device = d ?? null;
  }

  const [run] = await db
    .insert(workflowRunsTable)
    .values({ workflowId: id, deviceId: deviceId ?? null, userId, status: "running", inputParams: inputParams ?? {} })
    .returning();

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const nodeResults: Array<{
    nodeId: string; nodeType: string; label: string;
    status: string; output: string; startedAt: string; completedAt: string;
  }> = [];

  const sendEvent = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    const nodes = (wf.nodes as any[]) ?? [];
    const sortedNodes = topologicalSort(nodes, (wf.edges as any[]) ?? []);

    sendEvent({ type: "started", runId: run.id, totalNodes: sortedNodes.length });

    let lastOutput = "";
    let aiAnalysis = "";

    for (const node of sortedNodes) {
      const startedAt = new Date().toISOString();
      sendEvent({ type: "node_start", nodeId: node.id, label: node.data?.label ?? node.type });

      let output = "";
      let status = "success";

      try {
        output = await executeNode(node, device, inputParams ?? {}, lastOutput);
        lastOutput = output;

        if (node.type === "ai_agent") {
          aiAnalysis = output;
        }
      } catch (err: any) {
        status = "failed";
        output = `Error: ${err.message}`;
      }

      const completedAt = new Date().toISOString();
      const result = { nodeId: node.id, nodeType: node.type, label: node.data?.label ?? node.type, status, output, startedAt, completedAt };
      nodeResults.push(result);
      sendEvent({ type: "node_complete", ...result });

      await new Promise((r) => setTimeout(r, 300));
    }

    await db.update(workflowRunsTable)
      .set({ status: "success", nodeResults, aiAnalysis, completedAt: new Date() })
      .where(eq(workflowRunsTable.id, run.id));

    sendEvent({ type: "completed", status: "success", runId: run.id, nodeResults, aiAnalysis });
    res.end();
  } catch (err: any) {
    await db.update(workflowRunsTable)
      .set({ status: "failed", nodeResults, completedAt: new Date() })
      .where(eq(workflowRunsTable.id, run.id));
    sendEvent({ type: "failed", error: err.message, runId: run.id });
    res.end();
  }
});

router.get("/workflows/:id/runs", async (req, res) => {
  const id = parseInt(req.params.id);
  const userId = req.user!.id;
  const [wf] = await db
    .select()
    .from(workflowsTable)
    .where(and(eq(workflowsTable.id, id), eq(workflowsTable.userId, userId)));
  if (!wf) {
    res.status(404).json({ error: "Workflow not found" });
    return;
  }
  const runs = await db
    .select()
    .from(workflowRunsTable)
    .where(eq(workflowRunsTable.workflowId, id))
    .orderBy(desc(workflowRunsTable.startedAt))
    .limit(20);
  res.json(runs);
});

async function executeNode(node: any, device: any, inputParams: Record<string, string>, prevOutput: string): Promise<string> {
  const data = node.data ?? {};
  switch (node.type) {
    case "trigger":
      return `Workflow triggered manually at ${new Date().toISOString()}\nInput params: ${JSON.stringify(inputParams, null, 2)}`;

    case "device_command":
      if (!device) return "No device selected";
      return simulateDeviceCommand(device, data.command ?? "show version");

    case "firewall_rule": {
      const op = data.operation ?? "create";
      const rule = {
        action: data.action ?? "deny",
        src: data.sourceIp ?? inputParams.sourceIp ?? "any",
        dst: data.destIp ?? inputParams.destIp ?? "any",
        port: data.port ?? inputParams.port ?? "any",
        protocol: data.protocol ?? "tcp",
      };
      return simulateSecurityOperation("firewall_rule", device, { ...rule, operation: op });
    }

    case "static_route": {
      const route = {
        network: data.network ?? inputParams.network ?? "192.168.100.0/24",
        gateway: data.gateway ?? inputParams.gateway ?? "10.0.0.1",
        interface: data.interface ?? "GigabitEthernet0/0",
        metric: data.metric ?? "1",
      };
      return simulateSecurityOperation("static_route", device, route);
    }

    case "nat_rule": {
      const nat = {
        type: data.natType ?? "source",
        originalSrc: data.originalSrc ?? inputParams.sourceIp ?? "192.168.0.0/24",
        translatedSrc: data.translatedSrc ?? inputParams.translatedIp ?? "203.0.113.1",
        originalDst: data.originalDst ?? "any",
        port: data.port ?? inputParams.port ?? "any",
      };
      return simulateSecurityOperation("nat_rule", device, nat);
    }

    case "acl_entry": {
      const acl = {
        aclName: data.aclName ?? inputParams.aclName ?? "ACL_SECURITY",
        sequence: data.sequence ?? "10",
        action: data.action ?? "deny",
        protocol: data.protocol ?? "ip",
        src: data.sourceIp ?? inputParams.sourceIp ?? "any",
        dst: data.destIp ?? inputParams.destIp ?? "any",
      };
      return simulateSecurityOperation("acl_entry", device, acl);
    }

    case "policy_object": {
      const obj = {
        type: data.objectType ?? "address",
        name: data.objectName ?? inputParams.objectName ?? "OBJ_NEW",
        value: data.objectValue ?? inputParams.objectValue ?? "192.168.100.0/24",
        description: data.description ?? "",
      };
      return simulateSecurityOperation("policy_object", device, obj);
    }

    case "interface_config": {
      const iface = {
        interface: data.interface ?? "GigabitEthernet0/1",
        ipAddress: data.ipAddress ?? inputParams.ipAddress ?? "",
        subnet: data.subnet ?? "255.255.255.0",
        description: data.description ?? "",
        enabled: data.enabled !== false,
        vlan: data.vlan ?? "",
      };
      return simulateSecurityOperation("interface_config", device, iface);
    }

    case "vpn_tunnel": {
      const vpn = {
        name: data.name ?? "VPN_TUNNEL_01",
        peerIp: data.peerIp ?? inputParams.peerIp ?? "203.0.113.100",
        preSharedKey: data.useInputKey ? inputParams.psk ?? "***" : "***",
        localSubnet: data.localSubnet ?? "10.0.0.0/24",
        remoteSubnet: data.remoteSubnet ?? "10.10.0.0/24",
        ikeVersion: data.ikeVersion ?? "2",
      };
      return simulateSecurityOperation("vpn_tunnel", device, vpn);
    }

    case "condition": {
      const field = data.field ?? "output";
      const operator = data.operator ?? "contains";
      const value = data.value ?? "";
      const subject = field === "output" ? prevOutput : JSON.stringify(inputParams);
      let result = false;
      if (operator === "contains") result = subject.toLowerCase().includes(value.toLowerCase());
      else if (operator === "not_contains") result = !subject.toLowerCase().includes(value.toLowerCase());
      else if (operator === "equals") result = subject.trim() === value.trim();
      return `Condition evaluated: ${field} ${operator} "${value}" → ${result ? "TRUE (proceeding)" : "FALSE (skipping branch)"}`;
    }

    case "ai_agent": {
      const model = data.model ?? "gpt-4o";
      const prompt = data.prompt ?? "Analyze the following output and provide a security assessment:";
      const context = data.includeDeviceContext && device
        ? `Device: ${device.name} (${device.type}) at ${device.ipAddress}\nVendor: ${device.vendor ?? "unknown"}\n\n`
        : "";
      const fullPrompt = `${prompt}\n\n${context}Previous step output:\n${prevOutput}`;

      const response = await openai.chat.completions.create({
        model: model.startsWith("claude-") || model.startsWith("gemini-") ? "gpt-4o" : model,
        max_completion_tokens: 2048,
        messages: [
          { role: "system", content: "You are an expert NOC network security analyst. Be concise and actionable." },
          { role: "user", content: fullPrompt },
        ],
      });
      return response.choices[0]?.message?.content ?? "No analysis generated";
    }

    case "http_request": {
      const url = data.url ?? inputParams.url ?? "";
      const method = data.method ?? "GET";
      if (!url) return "No URL specified for HTTP request";
      try {
        const resp = await fetch(url, { method, headers: { "Content-Type": "application/json", ...(data.headers ?? {}) } });
        const text = await resp.text();
        return `HTTP ${method} ${url}\nStatus: ${resp.status}\nResponse: ${text.slice(0, 500)}`;
      } catch (e: any) {
        throw new Error(`HTTP request failed: ${e.message}`);
      }
    }

    case "notify":
      return `Notification sent via ${data.channel ?? "system"}\nTo: ${data.recipient ?? "NOC Team"}\nMessage: ${data.message ?? prevOutput.slice(0, 200)}`;

    case "end":
      return `Workflow completed at ${new Date().toISOString()}\nFinal status: ${data.status ?? "success"}`;

    default:
      return `Node type "${node.type}" executed`;
  }
}

function topologicalSort(nodes: any[], edges: any[]): any[] {
  const visited = new Set<string>();
  const result: any[] = [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
    adjacency.get(edge.source)!.push(edge.target);
  }

  const inDegree = new Map<string, number>();
  for (const node of nodes) inDegree.set(node.id, 0);
  for (const edge of edges) {
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0);

  while (queue.length > 0) {
    const node = queue.shift()!;
    if (visited.has(node.id)) continue;
    visited.add(node.id);
    result.push(node);
    for (const neighborId of adjacency.get(node.id) ?? []) {
      const deg = (inDegree.get(neighborId) ?? 1) - 1;
      inDegree.set(neighborId, deg);
      if (deg === 0) queue.push(nodeMap.get(neighborId)!);
    }
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) result.push(node);
  }

  return result;
}

const BUILT_IN_TEMPLATES = [
  {
    id: "block-ip",
    name: "Block Malicious IP",
    description: "Automatically creates firewall deny rules to block a malicious IP address on target devices",
    tags: ["security", "firewall", "incident-response"],
    icon: "shield",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Manual Trigger", description: "Start: enter source IP to block" } },
      { id: "n2", type: "firewall_rule", position: { x: 350, y: 200 }, data: { label: "Block Inbound", action: "deny", sourceIp: "{{sourceIp}}", destIp: "any", port: "any", protocol: "ip", description: "Block all traffic from malicious IP" } },
      { id: "n3", type: "firewall_rule", position: { x: 600, y: 200 }, data: { label: "Block Outbound", action: "deny", sourceIp: "any", destIp: "{{sourceIp}}", port: "any", protocol: "ip", description: "Block all traffic to malicious IP" } },
      { id: "n4", type: "ai_agent", position: { x: 850, y: 200 }, data: { label: "Threat Analysis", model: "gpt-4o", prompt: "Analyze the firewall rule changes and assess the security impact. Suggest any additional hardening steps.", includeDeviceContext: true } },
      { id: "n5", type: "notify", position: { x: 1100, y: 200 }, data: { label: "Alert NOC Team", channel: "email", recipient: "noc@company.com", message: "Malicious IP blocked. See analysis." } },
      { id: "n6", type: "end", position: { x: 1350, y: 200 }, data: { label: "Complete", status: "success" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
      { id: "e4", source: "n4", target: "n5" },
      { id: "e5", source: "n5", target: "n6" },
    ],
    inputParams: [
      { key: "sourceIp", label: "IP Address to Block", required: true, placeholder: "e.g. 203.0.113.50" },
    ],
  },
  {
    id: "add-static-route",
    name: "Add Static Route",
    description: "Adds a static route to a device and verifies the routing table",
    tags: ["routing", "network"],
    icon: "route",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Manual Trigger" } },
      { id: "n2", type: "static_route", position: { x: 350, y: 200 }, data: { label: "Add Route", network: "{{network}}", gateway: "{{gateway}}" } },
      { id: "n3", type: "device_command", position: { x: 600, y: 200 }, data: { label: "Verify Routing Table", command: "show ip route" } },
      { id: "n4", type: "ai_agent", position: { x: 850, y: 200 }, data: { label: "Verify Route", model: "gpt-4o", prompt: "Confirm the new static route is present in the routing table and there are no conflicts." } },
      { id: "n5", type: "end", position: { x: 1100, y: 200 }, data: { label: "Complete" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
      { id: "e4", source: "n4", target: "n5" },
    ],
    inputParams: [
      { key: "network", label: "Network/Prefix", required: true, placeholder: "e.g. 192.168.100.0/24" },
      { key: "gateway", label: "Next-Hop Gateway", required: true, placeholder: "e.g. 10.0.0.1" },
    ],
  },
  {
    id: "emergency-lockdown",
    name: "Emergency Network Lockdown",
    description: "Blocks all external traffic to isolate a compromised device segment",
    tags: ["security", "incident-response", "emergency"],
    icon: "lock",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Emergency Trigger" } },
      { id: "n2", type: "device_command", position: { x: 350, y: 200 }, data: { label: "Capture Current State", command: "show running-config" } },
      { id: "n3", type: "firewall_rule", position: { x: 600, y: 100 }, data: { label: "Block Inbound All", action: "deny", sourceIp: "any", destIp: "any", port: "any", protocol: "ip", description: "Emergency: block all inbound" } },
      { id: "n4", type: "firewall_rule", position: { x: 600, y: 300 }, data: { label: "Block Outbound All", action: "deny", sourceIp: "any", destIp: "any", port: "any", protocol: "ip", description: "Emergency: block all outbound" } },
      { id: "n5", type: "acl_entry", position: { x: 850, y: 200 }, data: { label: "Apply Emergency ACL", aclName: "EMERGENCY_BLOCK", action: "deny", protocol: "ip", sourceIp: "any", destIp: "any" } },
      { id: "n6", type: "ai_agent", position: { x: 1100, y: 200 }, data: { label: "Incident Assessment", model: "gpt-4o", prompt: "This device has been placed in emergency lockdown. Provide an incident response checklist and immediate next steps for the NOC team.", includeDeviceContext: true } },
      { id: "n7", type: "notify", position: { x: 1350, y: 200 }, data: { label: "Alert Security Team", channel: "sms", recipient: "security-team@company.com" } },
      { id: "n8", type: "end", position: { x: 1600, y: 200 }, data: { label: "Locked Down" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e2b", source: "n2", target: "n4" },
      { id: "e3", source: "n3", target: "n5" },
      { id: "e4", source: "n4", target: "n5" },
      { id: "e5", source: "n5", target: "n6" },
      { id: "e6", source: "n6", target: "n7" },
      { id: "e7", source: "n7", target: "n8" },
    ],
    inputParams: [],
  },
  {
    id: "ai-threat-analysis",
    name: "AI-Assisted Threat Analysis",
    description: "Collects device telemetry, runs AI analysis, and auto-blocks threats",
    tags: ["ai", "security", "automation"],
    icon: "brain",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Threat Alert" } },
      { id: "n2", type: "device_command", position: { x: 350, y: 100 }, data: { label: "Show Interfaces", command: "show interfaces" } },
      { id: "n3", type: "device_command", position: { x: 350, y: 300 }, data: { label: "Show Routes", command: "show ip route" } },
      { id: "n4", type: "device_command", position: { x: 600, y: 200 }, data: { label: "Show Access Lists", command: "show access-list" } },
      { id: "n5", type: "ai_agent", position: { x: 850, y: 200 }, data: { label: "AI Threat Assessment", model: "claude-sonnet-4-6", prompt: "Analyze this network device telemetry for security threats, anomalies, and misconfigurations. Classify severity (Critical/High/Medium/Low) and recommend specific remediation actions.", includeDeviceContext: true } },
      { id: "n6", type: "condition", position: { x: 1100, y: 200 }, data: { label: "Is Critical?", field: "output", operator: "contains", value: "Critical" } },
      { id: "n7", type: "firewall_rule", position: { x: 1350, y: 100 }, data: { label: "Auto-Block (Critical)", action: "deny", sourceIp: "{{sourceIp}}", destIp: "any", port: "any", protocol: "ip" } },
      { id: "n8", type: "notify", position: { x: 1350, y: 300 }, data: { label: "Advisory Alert", channel: "email", message: "Non-critical threat detected. Manual review recommended." } },
      { id: "n9", type: "end", position: { x: 1600, y: 200 }, data: { label: "Analysis Complete" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e1b", source: "n1", target: "n3" },
      { id: "e2", source: "n2", target: "n4" },
      { id: "e3", source: "n3", target: "n4" },
      { id: "e4", source: "n4", target: "n5" },
      { id: "e5", source: "n5", target: "n6" },
      { id: "e6", source: "n6", target: "n7", label: "true" },
      { id: "e7", source: "n6", target: "n8", label: "false" },
      { id: "e8", source: "n7", target: "n9" },
      { id: "e9", source: "n8", target: "n9" },
    ],
    inputParams: [
      { key: "sourceIp", label: "Suspicious IP (if known)", required: false, placeholder: "e.g. 198.51.100.1" },
    ],
  },
  {
    id: "nat-rule",
    name: "Configure NAT Rule",
    description: "Creates source or destination NAT rules for traffic translation",
    tags: ["nat", "network"],
    icon: "arrows-left-right",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Manual Trigger" } },
      { id: "n2", type: "nat_rule", position: { x: 350, y: 200 }, data: { label: "Create NAT Rule", natType: "source", originalSrc: "{{sourceSubnet}}", translatedSrc: "{{publicIp}}" } },
      { id: "n3", type: "device_command", position: { x: 600, y: 200 }, data: { label: "Verify NAT", command: "show ip nat translations" } },
      { id: "n4", type: "end", position: { x: 850, y: 200 }, data: { label: "Complete" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
    ],
    inputParams: [
      { key: "sourceSubnet", label: "Private Subnet", required: true, placeholder: "e.g. 192.168.1.0/24" },
      { key: "publicIp", label: "Public IP", required: true, placeholder: "e.g. 203.0.113.10" },
    ],
  },
  {
    id: "vpn-tunnel",
    name: "Deploy VPN Tunnel",
    description: "Creates a site-to-site VPN tunnel with IKEv2 and verifies connectivity",
    tags: ["vpn", "security", "networking"],
    icon: "shield-lock",
    nodes: [
      { id: "n1", type: "trigger", position: { x: 100, y: 200 }, data: { label: "Deploy VPN" } },
      { id: "n2", type: "policy_object", position: { x: 350, y: 200 }, data: { label: "Create Network Objects", objectType: "address", objectName: "REMOTE_SITE", objectValue: "{{remoteSubnet}}" } },
      { id: "n3", type: "vpn_tunnel", position: { x: 600, y: 200 }, data: { label: "Configure VPN Tunnel", peerIp: "{{peerIp}}", localSubnet: "{{localSubnet}}", remoteSubnet: "{{remoteSubnet}}", ikeVersion: "2" } },
      { id: "n4", type: "static_route", position: { x: 850, y: 200 }, data: { label: "Add VPN Route", network: "{{remoteSubnet}}", gateway: "{{peerIp}}" } },
      { id: "n5", type: "ai_agent", position: { x: 1100, y: 200 }, data: { label: "Verify Configuration", model: "gpt-4o", prompt: "Review the VPN tunnel configuration and routing setup. Identify any potential issues with the configuration and confirm it follows security best practices." } },
      { id: "n6", type: "end", position: { x: 1350, y: 200 }, data: { label: "VPN Deployed" } },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
      { id: "e4", source: "n4", target: "n5" },
      { id: "e5", source: "n5", target: "n6" },
    ],
    inputParams: [
      { key: "peerIp", label: "Peer IP Address", required: true, placeholder: "e.g. 203.0.113.100" },
      { key: "localSubnet", label: "Local Subnet", required: true, placeholder: "e.g. 10.0.0.0/24" },
      { key: "remoteSubnet", label: "Remote Subnet", required: true, placeholder: "e.g. 10.10.0.0/24" },
    ],
  },
];

export default router;
