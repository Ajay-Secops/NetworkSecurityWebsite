import { useState, useCallback, useRef, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
  BackgroundVariant,
  Panel,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Card, Button } from "@/components/ui";
import {
  Shield, Route, ArrowLeftRight, List, Database, Network,
  Key, GitBranch, Brain, Globe, Bell, Square,
  Play, Save, Plus, ChevronRight, X, Loader2,
  Zap, CheckCircle, XCircle, Clock, Terminal, ChevronDown, Cpu
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useListDevices } from "@workspace/api-client-react";

const NODE_TYPES_DEF = [
  {
    category: "Triggers",
    color: "#00CCCC",
    nodes: [
      { type: "trigger", label: "Manual Trigger", icon: "Zap", description: "Start workflow manually with optional params" },
    ],
  },
  {
    category: "Device Commands",
    color: "#4ade80",
    nodes: [
      { type: "device_command", label: "CLI Command", icon: "Terminal", description: "Run any CLI command on the device" },
    ],
  },
  {
    category: "Network Security",
    color: "#f97316",
    nodes: [
      { type: "firewall_rule", label: "Firewall Rule", icon: "Shield", description: "Create allow/deny firewall rules" },
      { type: "acl_entry", label: "ACL Entry", icon: "List", description: "Add entries to access control lists" },
      { type: "static_route", label: "Static Route", icon: "Route", description: "Add static routing entries" },
      { type: "nat_rule", label: "NAT Rule", icon: "ArrowLeftRight", description: "Configure source or destination NAT" },
      { type: "policy_object", label: "Policy Object", icon: "Database", description: "Create address/service/zone objects" },
      { type: "interface_config", label: "Interface Config", icon: "Network", description: "Configure network interfaces" },
      { type: "vpn_tunnel", label: "VPN Tunnel", icon: "Key", description: "Deploy site-to-site VPN tunnels" },
    ],
  },
  {
    category: "Logic & AI",
    color: "#a855f7",
    nodes: [
      { type: "condition", label: "Condition", icon: "GitBranch", description: "Branch workflow based on output" },
      { type: "ai_agent", label: "AI Analysis", icon: "Brain", description: "Run AI/LLM analysis on data" },
    ],
  },
  {
    category: "Integrations",
    color: "#60a5fa",
    nodes: [
      { type: "http_request", label: "HTTP Request", icon: "Globe", description: "Call any REST API endpoint" },
      { type: "notify", label: "Notify", icon: "Bell", description: "Send alerts to channels" },
      { type: "end", label: "End", icon: "Square", description: "Mark end of workflow execution" },
    ],
  },
];

const NODE_COLORS: Record<string, string> = {
  trigger: "#00CCCC",
  device_command: "#4ade80",
  firewall_rule: "#f97316",
  acl_entry: "#f97316",
  static_route: "#f97316",
  nat_rule: "#f97316",
  policy_object: "#f97316",
  interface_config: "#f97316",
  vpn_tunnel: "#f97316",
  condition: "#a855f7",
  ai_agent: "#a855f7",
  http_request: "#60a5fa",
  notify: "#60a5fa",
  end: "#6b7280",
};

const ICON_MAP: Record<string, React.ComponentType<any>> = {
  Zap, Terminal, Shield, List, Route, ArrowLeftRight, Database,
  Network, Key, GitBranch, Brain, Globe, Bell, Square,
};

function NodeIcon({ type }: { type: string }) {
  const def = NODE_TYPES_DEF.flatMap(c => c.nodes).find(n => n.type === type);
  const Icon = def ? (ICON_MAP[def.icon] ?? Cpu) : Cpu;
  return <Icon size={14} />;
}

function CustomNode({ data, selected }: { data: any; selected: boolean }) {
  const color = NODE_COLORS[data.nodeType ?? "trigger"] ?? "#00CCCC";
  return (
    <div className={cn(
      "rounded-xl border-2 shadow-lg min-w-[160px] max-w-[220px] transition-all",
      selected ? "shadow-[0_0_20px_rgba(0,204,204,0.4)]" : "shadow-[0_0_10px_rgba(0,0,0,0.5)]"
    )} style={{ borderColor: selected ? color : color + "80", backgroundColor: "#0f1629" }}>
      <div className="px-3 py-2 rounded-t-lg flex items-center gap-2" style={{ backgroundColor: color + "20" }}>
        <span style={{ color }}><NodeIcon type={data.nodeType ?? "trigger"} /></span>
        <span className="text-xs font-display font-bold text-white truncate">{data.label}</span>
      </div>
      {data.description && (
        <div className="px-3 py-1.5 text-[10px] font-mono text-gray-400 truncate">{data.description}</div>
      )}
    </div>
  );
}

const nodeTypes = { custom: CustomNode };

const BUILT_IN_TEMPLATES = [
  { id: "block-ip", name: "Block Malicious IP", tags: ["security", "firewall"], icon: "Shield" },
  { id: "add-static-route", name: "Add Static Route", tags: ["routing"], icon: "Route" },
  { id: "emergency-lockdown", name: "Emergency Lockdown", tags: ["emergency", "security"], icon: "Shield" },
  { id: "ai-threat-analysis", name: "AI Threat Analysis", tags: ["ai", "security"], icon: "Brain" },
  { id: "nat-rule", name: "Configure NAT Rule", tags: ["nat"], icon: "ArrowLeftRight" },
  { id: "vpn-tunnel", name: "Deploy VPN Tunnel", tags: ["vpn", "security"], icon: "Key" },
];

interface NodeResult {
  nodeId: string;
  nodeType: string;
  label: string;
  status: string;
  output: string;
  startedAt: string;
  completedAt: string;
}

interface WorkflowDef {
  id: number;
  name: string;
  description?: string;
  tags: string[];
  nodes: any[];
  edges: any[];
}

function nodeDefToFlow(nodeDef: any, position: { x: number; y: number }) {
  return {
    id: nodeDef.id ?? `n_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    type: "custom",
    position: nodeDef.position ?? position,
    data: {
      nodeType: nodeDef.type,
      label: nodeDef.data?.label ?? nodeDef.label ?? nodeDef.type,
      description: nodeDef.data?.description ?? "",
      ...nodeDef.data,
    },
  };
}

export default function WorkflowBuilder() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [workflows, setWorkflows] = useState<WorkflowDef[]>([]);
  const [activeWorkflow, setActiveWorkflow] = useState<WorkflowDef | null>(null);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [isSaving, setIsSaving] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runLog, setRunLog] = useState<NodeResult[]>([]);
  const [runStatus, setRunStatus] = useState<"idle" | "running" | "success" | "failed">("idle");
  const [runAiAnalysis, setRunAiAnalysis] = useState("");
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [showRunPanel, setShowRunPanel] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | undefined>(undefined);
  const [inputParams, setInputParams] = useState<Record<string, string>>({});
  const [showNewWorkflowModal, setShowNewWorkflowModal] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<"nodes" | "workflows">("nodes");
  const { data: devices = [] } = useListDevices();
  const dragNode = useRef<string | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadWorkflows();
  }, []);

  async function loadWorkflows() {
    try {
      const res = await fetch("/api/workflows");
      if (res.ok) {
        const data = await res.json();
        setWorkflows(data);
      }
    } catch {}
  }

  async function loadTemplate(templateId: string) {
    try {
      const res = await fetch(`/api/workflows/templates`);
      if (!res.ok) return;
      const templates = await res.json();
      const template = templates.find((t: any) => t.id === templateId);
      if (!template) return;

      setWorkflowName(template.name);
      setActiveWorkflow(null);

      const flowNodes = (template.nodes ?? []).map((n: any) => nodeDefToFlow(n, n.position));
      const flowEdges = (template.edges ?? []).map((e: any) => ({
        ...e,
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: "#00CCCC60", strokeWidth: 2 },
      }));

      setNodes(flowNodes);
      setEdges(flowEdges);
      setShowTemplates(false);
    } catch {}
  }

  async function saveWorkflow() {
    setIsSaving(true);
    try {
      const rawNodes = nodes.map(n => ({
        id: n.id,
        type: n.data.nodeType,
        position: n.position,
        data: n.data,
      }));
      const rawEdges = edges.map(e => ({ id: e.id, source: e.source, target: e.target, label: (e as any).label }));

      const body = { name: workflowName, nodes: rawNodes, edges: rawEdges, tags: [] };

      if (activeWorkflow) {
        const res = await fetch(`/api/workflows/${activeWorkflow.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const updated = await res.json();
          setActiveWorkflow(updated);
        }
      } else {
        const res = await fetch("/api/workflows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const created = await res.json();
          setActiveWorkflow(created);
        }
      }
      await loadWorkflows();
    } catch {}
    setIsSaving(false);
  }

  async function runWorkflow() {
    if (!activeWorkflow) {
      alert("Save the workflow first before running.");
      return;
    }
    setIsRunning(true);
    setRunLog([]);
    setRunAiAnalysis("");
    setRunStatus("running");
    setShowRunPanel(true);
    setActiveNodeId(null);

    try {
      const res = await fetch(`/api/workflows/${activeWorkflow.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: selectedDeviceId, inputParams }),
      });

      if (!res.ok || !res.body) throw new Error("Failed to run workflow");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n\n");

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6).trim();
          if (!dataStr) continue;
          try {
            const data = JSON.parse(dataStr);
            if (data.type === "node_start") setActiveNodeId(data.nodeId);
            if (data.type === "node_complete") {
              setRunLog(prev => [...prev, data as NodeResult]);
              setActiveNodeId(null);
            }
            if (data.type === "completed") {
              setRunStatus("success");
              setRunAiAnalysis(data.aiAnalysis ?? "");
            }
            if (data.type === "failed") {
              setRunStatus("failed");
            }
          } catch {}
        }
      }
    } catch {
      setRunStatus("failed");
    }
    setIsRunning(false);
    setActiveNodeId(null);
  }

  const onConnect = useCallback((connection: Connection) => {
    setEdges(eds => addEdge({
      ...connection,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: "#00CCCC60", strokeWidth: 2 },
    }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((_: any, node: Node) => {
    setSelectedNode(node);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  function addNode(typeDef: { type: string; label: string }) {
    const id = `n_${Date.now()}`;
    const newNode: Node = {
      id,
      type: "custom",
      position: { x: 200 + Math.random() * 200, y: 150 + Math.random() * 100 },
      data: {
        nodeType: typeDef.type,
        label: typeDef.label,
        description: "",
      },
    };
    setNodes(nds => [...nds, newNode]);
    setSelectedNode(newNode);
  }

  function updateNodeData(key: string, value: any) {
    if (!selectedNode) return;
    setNodes(nds => nds.map(n => n.id === selectedNode.id
      ? { ...n, data: { ...n.data, [key]: value } }
      : n
    ));
    setSelectedNode(prev => prev ? { ...prev, data: { ...prev.data, [key]: value } } : null);
  }

  function deleteSelectedNode() {
    if (!selectedNode) return;
    setNodes(nds => nds.filter(n => n.id !== selectedNode.id));
    setEdges(eds => eds.filter(e => e.source !== selectedNode.id && e.target !== selectedNode.id));
    setSelectedNode(null);
  }

  function newWorkflow() {
    setNodes([]);
    setEdges([]);
    setActiveWorkflow(null);
    setWorkflowName("Untitled Workflow");
    setSelectedNode(null);
    setRunLog([]);
    setRunStatus("idle");
    setShowNewWorkflowModal(false);
  }

  async function openWorkflow(wf: WorkflowDef) {
    setActiveWorkflow(wf);
    setWorkflowName(wf.name);
    const flowNodes = (wf.nodes ?? []).map((n: any) => nodeDefToFlow(n, n.position));
    const flowEdges = (wf.edges ?? []).map((e: any) => ({
      ...e,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: "#00CCCC60", strokeWidth: 2 },
    }));
    setNodes(flowNodes);
    setEdges(flowEdges);
    setSelectedNode(null);
    setRunLog([]);
    setRunStatus("idle");
    setSidebarTab("nodes");
  }

  const nodeData = selectedNode?.data as any;

  return (
    <div className="h-[calc(100vh-6rem)] flex gap-0 rounded-xl overflow-hidden border border-border/50">
      {/* Left Sidebar */}
      <div className="w-64 bg-card border-r border-border flex flex-col flex-shrink-0">
        {/* Tabs */}
        <div className="flex border-b border-border">
          <button className={cn("flex-1 py-3 text-xs font-display font-bold uppercase tracking-wider transition-colors", sidebarTab === "nodes" ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")} onClick={() => setSidebarTab("nodes")}>Nodes</button>
          <button className={cn("flex-1 py-3 text-xs font-display font-bold uppercase tracking-wider transition-colors", sidebarTab === "workflows" ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")} onClick={() => setSidebarTab("workflows")}>Saved</button>
        </div>

        {sidebarTab === "nodes" ? (
          <div className="flex-1 overflow-y-auto p-2">
            {NODE_TYPES_DEF.map(cat => (
              <div key={cat.category} className="mb-3">
                <div className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 mb-1" style={{ color: cat.color }}>{cat.category}</div>
                {cat.nodes.map(nodeDef => (
                  <button
                    key={nodeDef.type}
                    onClick={() => addNode(nodeDef)}
                    className="w-full text-left px-2 py-2 rounded-lg mb-1 text-xs font-mono hover:bg-secondary/50 border border-transparent hover:border-border/50 transition-all flex items-center gap-2"
                    style={{ color: cat.color }}
                  >
                    <span className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0" style={{ backgroundColor: cat.color + "20" }}>
                      {(() => { const Icon = ICON_MAP[nodeDef.icon]; return Icon ? <Icon size={10} /> : null; })()}
                    </span>
                    <span className="truncate">{nodeDef.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-2">
            <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-primary mb-2 text-xs" onClick={newWorkflow}>
              <Plus size={12} /> New Workflow
            </Button>
            {workflows.map(wf => (
              <button
                key={wf.id}
                onClick={() => openWorkflow(wf)}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg mb-1 text-xs font-mono hover:bg-secondary/50 border transition-all",
                  activeWorkflow?.id === wf.id ? "border-primary/50 bg-primary/10 text-primary" : "border-transparent text-muted-foreground"
                )}
              >
                <div className="truncate font-medium">{wf.name}</div>
                <div className="text-[9px] opacity-50 mt-0.5">{wf.nodes?.length ?? 0} nodes · {wf.edges?.length ?? 0} connections</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Canvas Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="bg-card border-b border-border px-4 py-2 flex items-center gap-3 flex-shrink-0">
          <input
            value={workflowName}
            onChange={e => setWorkflowName(e.target.value)}
            className="bg-transparent text-sm font-display font-bold text-foreground focus:outline-none border-b border-transparent focus:border-primary/50 pb-0.5 min-w-[200px]"
          />
          <div className="flex-1" />

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-2 text-xs border-border/50" onClick={() => setShowTemplates(v => !v)}>
              <Zap size={12} /> Templates
            </Button>
            <Button variant="outline" size="sm" className="gap-2 text-xs" onClick={saveWorkflow} isLoading={isSaving}>
              <Save size={12} /> Save
            </Button>
            <Button size="sm" className="gap-2 text-xs bg-primary text-background hover:bg-primary/90 font-bold" onClick={runWorkflow} disabled={isRunning || nodes.length === 0}>
              {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
              {isRunning ? "Running..." : "Run"}
            </Button>
          </div>
        </div>

        {/* Template picker */}
        {showTemplates && (
          <div className="bg-card border-b border-border p-3 flex gap-2 flex-wrap">
            {BUILT_IN_TEMPLATES.map(t => {
              const Icon = ICON_MAP[t.icon] ?? Shield;
              return (
                <button
                  key={t.id}
                  onClick={() => loadTemplate(t.id)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border/50 bg-background hover:border-primary/50 hover:bg-primary/5 transition-all text-xs font-mono text-muted-foreground hover:text-primary"
                >
                  <Icon size={12} className="text-primary" />
                  {t.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Run config bar */}
        <div className="bg-card/50 border-b border-border px-4 py-2 flex items-center gap-3 flex-shrink-0">
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Target Device:</span>
          <select
            value={selectedDeviceId || ""}
            onChange={e => setSelectedDeviceId(e.target.value ? parseInt(e.target.value) : undefined)}
            className="bg-background border border-border rounded text-xs font-mono px-2 py-1 focus:outline-none focus:border-primary text-muted-foreground"
          >
            <option value="">No device (simulation)</option>
            {devices.map(d => <option key={d.id} value={d.id}>{d.name} — {d.ipAddress}</option>)}
          </select>
        </div>

        {/* React Flow Canvas */}
        <div className="flex-1 relative" ref={reactFlowWrapper}>
          <ReactFlow
            nodes={nodes.map(n => ({
              ...n,
              data: {
                ...n.data,
                _isActive: n.id === activeNodeId,
              },
            }))}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            nodeTypes={nodeTypes}
            fitView
            style={{ background: "#06090f" }}
            defaultEdgeOptions={{
              markerEnd: { type: MarkerType.ArrowClosed },
              style: { stroke: "#00CCCC60", strokeWidth: 2 },
            }}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#1a2435" />
            <Controls style={{ background: "#0f1629", border: "1px solid #1e3a5f", color: "#00CCCC" }} />
            <MiniMap style={{ background: "#0f1629", border: "1px solid #1e3a5f" }} nodeColor={(n) => NODE_COLORS[n.data?.nodeType as string ?? "trigger"] ?? "#00CCCC"} />
            
            {nodes.length === 0 && (
              <Panel position="top-center">
                <div className="mt-20 text-center font-mono">
                  <div className="text-4xl mb-4 opacity-20">⬡</div>
                  <p className="text-sm text-muted-foreground">Add nodes from the left panel or load a template</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Connect nodes by dragging from one handle to another</p>
                </div>
              </Panel>
            )}
          </ReactFlow>
        </div>

        {/* Run Execution Panel */}
        {showRunPanel && (
          <div className="h-64 bg-card border-t border-border flex flex-col flex-shrink-0">
            <div className="flex items-center justify-between px-4 py-2 border-b border-border">
              <div className="flex items-center gap-3">
                <Terminal size={14} className="text-primary" />
                <span className="text-xs font-display font-bold text-foreground uppercase tracking-wider">Execution Log</span>
                {runStatus === "running" && <span className="text-xs font-mono text-yellow-400 animate-pulse">⬤ RUNNING</span>}
                {runStatus === "success" && <span className="text-xs font-mono text-green-400">⬤ SUCCESS</span>}
                {runStatus === "failed" && <span className="text-xs font-mono text-red-400">⬤ FAILED</span>}
              </div>
              <button onClick={() => setShowRunPanel(false)} className="text-muted-foreground hover:text-foreground">
                <X size={14} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 font-mono text-xs">
              {runLog.map((result, i) => (
                <div key={i} className={cn("flex gap-2 items-start rounded-lg p-2", result.status === "success" ? "bg-green-500/5 border border-green-500/20" : "bg-red-500/5 border border-red-500/20")}>
                  {result.status === "success" ? <CheckCircle size={12} className="text-green-400 mt-0.5 flex-shrink-0" /> : <XCircle size={12} className="text-red-400 mt-0.5 flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-foreground">{result.label}</span>
                      <span className="text-muted-foreground/50">[{result.nodeType}]</span>
                      <Clock size={9} className="ml-auto text-muted-foreground/40" />
                      <span className="text-muted-foreground/40 text-[9px]">{new Date(result.startedAt).toLocaleTimeString()}</span>
                    </div>
                    <pre className="text-[10px] text-muted-foreground whitespace-pre-wrap truncate">{result.output.slice(0, 300)}{result.output.length > 300 ? "..." : ""}</pre>
                  </div>
                </div>
              ))}
              {isRunning && activeNodeId && (
                <div className="flex gap-2 items-center rounded-lg p-2 bg-yellow-500/5 border border-yellow-500/20 animate-pulse">
                  <Loader2 size={12} className="text-yellow-400 animate-spin flex-shrink-0" />
                  <span className="text-yellow-400">Executing node: {nodes.find(n => n.id === activeNodeId)?.data?.label ?? activeNodeId}...</span>
                </div>
              )}
              {runStatus === "success" && runAiAnalysis && (
                <div className="rounded-lg p-3 bg-purple-500/5 border border-purple-500/20">
                  <div className="flex items-center gap-2 mb-2">
                    <Brain size={12} className="text-purple-400" />
                    <span className="text-purple-400 font-bold">AI Analysis</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground whitespace-pre-wrap">{runAiAnalysis}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Node Config Panel */}
      {selectedNode && (
        <div className="w-72 bg-card border-l border-border flex flex-col flex-shrink-0 overflow-y-auto">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span style={{ color: NODE_COLORS[nodeData?.nodeType ?? "trigger"] }}><NodeIcon type={nodeData?.nodeType ?? "trigger"} /></span>
              <span className="text-sm font-display font-bold text-foreground">{nodeData?.label}</span>
            </div>
            <button onClick={() => setSelectedNode(null)} className="text-muted-foreground hover:text-foreground"><X size={14} /></button>
          </div>

          <div className="p-4 space-y-4 flex-1">
            <Field label="Label">
              <input className="field-input" value={nodeData?.label ?? ""} onChange={e => updateNodeData("label", e.target.value)} />
            </Field>
            <Field label="Description">
              <input className="field-input" value={nodeData?.description ?? ""} onChange={e => updateNodeData("description", e.target.value)} />
            </Field>

            {nodeData?.nodeType === "device_command" && (
              <Field label="Command">
                <input className="field-input font-mono" value={nodeData?.command ?? ""} onChange={e => updateNodeData("command", e.target.value)} placeholder="e.g. show ip route" />
              </Field>
            )}

            {nodeData?.nodeType === "firewall_rule" && (
              <>
                <Field label="Action">
                  <select className="field-input" value={nodeData?.action ?? "deny"} onChange={e => updateNodeData("action", e.target.value)}>
                    <option value="deny">Deny</option>
                    <option value="permit">Permit</option>
                  </select>
                </Field>
                <Field label="Source IP"><input className="field-input font-mono" value={nodeData?.sourceIp ?? ""} onChange={e => updateNodeData("sourceIp", e.target.value)} placeholder="any / 10.0.0.0/24" /></Field>
                <Field label="Destination IP"><input className="field-input font-mono" value={nodeData?.destIp ?? ""} onChange={e => updateNodeData("destIp", e.target.value)} placeholder="any" /></Field>
                <Field label="Port"><input className="field-input font-mono" value={nodeData?.port ?? ""} onChange={e => updateNodeData("port", e.target.value)} placeholder="any / 443" /></Field>
                <Field label="Protocol">
                  <select className="field-input" value={nodeData?.protocol ?? "ip"} onChange={e => updateNodeData("protocol", e.target.value)}>
                    <option value="ip">ip</option>
                    <option value="tcp">tcp</option>
                    <option value="udp">udp</option>
                    <option value="icmp">icmp</option>
                  </select>
                </Field>
              </>
            )}

            {nodeData?.nodeType === "static_route" && (
              <>
                <Field label="Network"><input className="field-input font-mono" value={nodeData?.network ?? ""} onChange={e => updateNodeData("network", e.target.value)} placeholder="192.168.100.0/24" /></Field>
                <Field label="Gateway"><input className="field-input font-mono" value={nodeData?.gateway ?? ""} onChange={e => updateNodeData("gateway", e.target.value)} placeholder="10.0.0.1" /></Field>
                <Field label="Interface"><input className="field-input font-mono" value={nodeData?.interface ?? ""} onChange={e => updateNodeData("interface", e.target.value)} placeholder="GigabitEthernet0/0" /></Field>
                <Field label="Metric"><input className="field-input font-mono" value={nodeData?.metric ?? "1"} onChange={e => updateNodeData("metric", e.target.value)} placeholder="1" /></Field>
              </>
            )}

            {nodeData?.nodeType === "nat_rule" && (
              <>
                <Field label="NAT Type">
                  <select className="field-input" value={nodeData?.natType ?? "source"} onChange={e => updateNodeData("natType", e.target.value)}>
                    <option value="source">Source NAT</option>
                    <option value="destination">Destination NAT</option>
                  </select>
                </Field>
                <Field label="Original Source"><input className="field-input font-mono" value={nodeData?.originalSrc ?? ""} onChange={e => updateNodeData("originalSrc", e.target.value)} placeholder="192.168.0.0/24" /></Field>
                <Field label="Translated IP"><input className="field-input font-mono" value={nodeData?.translatedSrc ?? ""} onChange={e => updateNodeData("translatedSrc", e.target.value)} placeholder="203.0.113.1" /></Field>
              </>
            )}

            {nodeData?.nodeType === "acl_entry" && (
              <>
                <Field label="ACL Name"><input className="field-input font-mono" value={nodeData?.aclName ?? ""} onChange={e => updateNodeData("aclName", e.target.value)} placeholder="SECURITY_ACL" /></Field>
                <Field label="Sequence"><input className="field-input font-mono" value={nodeData?.sequence ?? "10"} onChange={e => updateNodeData("sequence", e.target.value)} /></Field>
                <Field label="Action">
                  <select className="field-input" value={nodeData?.action ?? "deny"} onChange={e => updateNodeData("action", e.target.value)}>
                    <option value="deny">Deny</option>
                    <option value="permit">Permit</option>
                  </select>
                </Field>
                <Field label="Source IP"><input className="field-input font-mono" value={nodeData?.sourceIp ?? ""} onChange={e => updateNodeData("sourceIp", e.target.value)} placeholder="any" /></Field>
                <Field label="Dest IP"><input className="field-input font-mono" value={nodeData?.destIp ?? ""} onChange={e => updateNodeData("destIp", e.target.value)} placeholder="any" /></Field>
              </>
            )}

            {nodeData?.nodeType === "policy_object" && (
              <>
                <Field label="Object Type">
                  <select className="field-input" value={nodeData?.objectType ?? "address"} onChange={e => updateNodeData("objectType", e.target.value)}>
                    <option value="address">Address Object</option>
                    <option value="service">Service Object</option>
                    <option value="zone">Security Zone</option>
                    <option value="host">Host Object</option>
                  </select>
                </Field>
                <Field label="Object Name"><input className="field-input font-mono" value={nodeData?.objectName ?? ""} onChange={e => updateNodeData("objectName", e.target.value)} placeholder="OBJ_MGMT_NET" /></Field>
                <Field label="Value"><input className="field-input font-mono" value={nodeData?.objectValue ?? ""} onChange={e => updateNodeData("objectValue", e.target.value)} placeholder="192.168.100.0/24" /></Field>
              </>
            )}

            {nodeData?.nodeType === "interface_config" && (
              <>
                <Field label="Interface"><input className="field-input font-mono" value={nodeData?.interface ?? ""} onChange={e => updateNodeData("interface", e.target.value)} placeholder="GigabitEthernet0/1" /></Field>
                <Field label="IP Address"><input className="field-input font-mono" value={nodeData?.ipAddress ?? ""} onChange={e => updateNodeData("ipAddress", e.target.value)} placeholder="10.0.0.1" /></Field>
                <Field label="Subnet Mask"><input className="field-input font-mono" value={nodeData?.subnet ?? ""} onChange={e => updateNodeData("subnet", e.target.value)} placeholder="255.255.255.0" /></Field>
                <Field label="VLAN"><input className="field-input font-mono" value={nodeData?.vlan ?? ""} onChange={e => updateNodeData("vlan", e.target.value)} placeholder="10" /></Field>
                <Field label="Status">
                  <select className="field-input" value={nodeData?.enabled === false ? "down" : "up"} onChange={e => updateNodeData("enabled", e.target.value === "up")}>
                    <option value="up">Up (no shutdown)</option>
                    <option value="down">Down (shutdown)</option>
                  </select>
                </Field>
              </>
            )}

            {nodeData?.nodeType === "vpn_tunnel" && (
              <>
                <Field label="VPN Name"><input className="field-input font-mono" value={nodeData?.name ?? ""} onChange={e => updateNodeData("name", e.target.value)} placeholder="VPN_SITE_A" /></Field>
                <Field label="Peer IP"><input className="field-input font-mono" value={nodeData?.peerIp ?? ""} onChange={e => updateNodeData("peerIp", e.target.value)} placeholder="203.0.113.100" /></Field>
                <Field label="Local Subnet"><input className="field-input font-mono" value={nodeData?.localSubnet ?? ""} onChange={e => updateNodeData("localSubnet", e.target.value)} placeholder="10.0.0.0/24" /></Field>
                <Field label="Remote Subnet"><input className="field-input font-mono" value={nodeData?.remoteSubnet ?? ""} onChange={e => updateNodeData("remoteSubnet", e.target.value)} placeholder="10.10.0.0/24" /></Field>
                <Field label="IKE Version">
                  <select className="field-input" value={nodeData?.ikeVersion ?? "2"} onChange={e => updateNodeData("ikeVersion", e.target.value)}>
                    <option value="1">IKEv1</option>
                    <option value="2">IKEv2</option>
                  </select>
                </Field>
              </>
            )}

            {nodeData?.nodeType === "condition" && (
              <>
                <Field label="Check Field">
                  <select className="field-input" value={nodeData?.field ?? "output"} onChange={e => updateNodeData("field", e.target.value)}>
                    <option value="output">Previous Output</option>
                    <option value="params">Input Parameters</option>
                  </select>
                </Field>
                <Field label="Operator">
                  <select className="field-input" value={nodeData?.operator ?? "contains"} onChange={e => updateNodeData("operator", e.target.value)}>
                    <option value="contains">Contains</option>
                    <option value="not_contains">Does not contain</option>
                    <option value="equals">Equals</option>
                  </select>
                </Field>
                <Field label="Value"><input className="field-input font-mono" value={nodeData?.value ?? ""} onChange={e => updateNodeData("value", e.target.value)} placeholder="e.g. Critical" /></Field>
              </>
            )}

            {nodeData?.nodeType === "ai_agent" && (
              <>
                <Field label="AI Model">
                  <select className="field-input" value={nodeData?.model ?? "gpt-4o"} onChange={e => updateNodeData("model", e.target.value)}>
                    <optgroup label="OpenAI">
                      <option value="gpt-4o">GPT-4o</option>
                      <option value="gpt-4o-mini">GPT-4o Mini</option>
                    </optgroup>
                    <optgroup label="Anthropic">
                      <option value="claude-sonnet-4-6">Claude Sonnet 4.6</option>
                      <option value="claude-opus-4-6">Claude Opus 4.6</option>
                    </optgroup>
                  </select>
                </Field>
                <Field label="Prompt">
                  <textarea className="field-input min-h-[80px] resize-none" value={nodeData?.prompt ?? ""} onChange={e => updateNodeData("prompt", e.target.value)} placeholder="Analyze the output and provide security recommendations..." />
                </Field>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="devCtx" checked={nodeData?.includeDeviceContext ?? false} onChange={e => updateNodeData("includeDeviceContext", e.target.checked)} className="accent-primary" />
                  <label htmlFor="devCtx" className="text-[10px] font-mono text-muted-foreground">Include device context</label>
                </div>
              </>
            )}

            {nodeData?.nodeType === "http_request" && (
              <>
                <Field label="URL"><input className="field-input font-mono" value={nodeData?.url ?? ""} onChange={e => updateNodeData("url", e.target.value)} placeholder="https://api.example.com/alerts" /></Field>
                <Field label="Method">
                  <select className="field-input" value={nodeData?.method ?? "GET"} onChange={e => updateNodeData("method", e.target.value)}>
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </Field>
              </>
            )}

            {nodeData?.nodeType === "notify" && (
              <>
                <Field label="Channel">
                  <select className="field-input" value={nodeData?.channel ?? "email"} onChange={e => updateNodeData("channel", e.target.value)}>
                    <option value="email">Email</option>
                    <option value="slack">Slack</option>
                    <option value="sms">SMS</option>
                    <option value="webhook">Webhook</option>
                    <option value="system">System Log</option>
                  </select>
                </Field>
                <Field label="Recipient"><input className="field-input" value={nodeData?.recipient ?? ""} onChange={e => updateNodeData("recipient", e.target.value)} placeholder="noc@company.com" /></Field>
                <Field label="Message"><textarea className="field-input min-h-[60px] resize-none" value={nodeData?.message ?? ""} onChange={e => updateNodeData("message", e.target.value)} placeholder="Leave blank to use previous output" /></Field>
              </>
            )}
          </div>

          <div className="p-4 border-t border-border">
            <Button variant="destructive" size="sm" className="w-full gap-2 text-xs" onClick={deleteSelectedNode}>
              <X size={12} /> Remove Node
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
