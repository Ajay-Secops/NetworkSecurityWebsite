import { useState, useRef, useEffect } from "react";
import { 
  useListOpenaiConversations, 
  useCreateOpenaiConversation, 
  useGetOpenaiConversation,
  useListDevices
} from "@workspace/api-client-react";
import { useAiStream } from "@/hooks/use-ai-stream";
import { Card, Button, Input } from "@/components/ui";
import { MessageSquare, Plus, Send, Terminal, Cpu, Loader2, Trash2, ChevronDown, Zap, Brain, Sparkles } from "lucide-react";
import ReactMarkdown from 'react-markdown';
import { cn, formatDate } from "@/lib/utils";

const LLM_MODELS = [
  { id: "gpt-4o",              label: "GPT-4o",           provider: "openai",    color: "#74aa9c" },
  { id: "gpt-4o-mini",         label: "GPT-4o Mini",      provider: "openai",    color: "#74aa9c" },
  { id: "gpt-4-turbo",         label: "GPT-4 Turbo",      provider: "openai",    color: "#74aa9c" },
  { id: "claude-sonnet-4-6",   label: "Claude Sonnet",    provider: "anthropic", color: "#cc785c" },
  { id: "claude-opus-4-6",     label: "Claude Opus",      provider: "anthropic", color: "#cc785c" },
  { id: "claude-haiku-4-5",    label: "Claude Haiku",     provider: "anthropic", color: "#cc785c" },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro",  provider: "gemini",  color: "#4285f4" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash",  provider: "gemini",  color: "#4285f4" },
  { id: "gemini-2.5-pro",      label: "Gemini 2.5 Pro",   provider: "gemini",    color: "#4285f4" },
  { id: "gemini-2.5-flash",    label: "Gemini 2.5 Flash", provider: "gemini",    color: "#4285f4" },
];

const PROVIDER_GROUPS = [
  { key: "openai", label: "OpenAI", models: LLM_MODELS.filter(m => m.provider === "openai") },
  { key: "anthropic", label: "Anthropic Claude", models: LLM_MODELS.filter(m => m.provider === "anthropic") },
  { key: "gemini", label: "Google Gemini", models: LLM_MODELS.filter(m => m.provider === "gemini") },
];

function ModelBadge({ modelId, size = "sm" }: { modelId: string; size?: "xs" | "sm" }) {
  const model = LLM_MODELS.find(m => m.id === modelId);
  if (!model) return null;
  const providerIcon = model.provider === "openai" ? "⬡" : model.provider === "anthropic" ? "◈" : "◇";
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-medium border",
      size === "xs" ? "text-[9px]" : "text-[10px]"
    )} style={{ borderColor: model.color + "60", backgroundColor: model.color + "15", color: model.color }}>
      {providerIcon} {model.label}
    </span>
  );
}

export default function AiChat() {
  const { data: conversations = [], refetch: refetchConvos } = useListOpenaiConversations();
  const createConvo = useCreateOpenaiConversation();
  const { data: devices = [] } = useListDevices();
  
  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<number | undefined>(undefined);
  const [selectedModel, setSelectedModel] = useState("gpt-4o");
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(null);
  const [showModelPicker, setShowModelPicker] = useState(false);
  
  const { data: activeConvo, isLoading: loadingConvo } = useGetOpenaiConversation(activeId || 0, { query: { enabled: !!activeId, queryKey: ["openai", "conversation", activeId] as const } });
  const { sendMessage, isStreaming, streamedContent } = useAiStream(activeId || 0);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (conversations.length > 0 && !activeId) {
      setActiveId(conversations[0].id);
    }
  }, [conversations, activeId]);

  useEffect(() => {
    if (activeConvo && (activeConvo as any).model) {
      setSelectedModel((activeConvo as any).model);
    }
  }, [activeConvo]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConvo?.messages, streamedContent, optimisticUserMsg]);

  const handleCreate = async () => {
    const res = await (createConvo.mutateAsync as any)({ data: { title: "New Diagnostic Session", model: selectedModel } });
    await refetchConvos();
    setActiveId(res.id);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;
    const msg = input;
    setInput("");
    setOptimisticUserMsg(msg);
    await sendMessage(msg, selectedDevice, selectedModel);
    setOptimisticUserMsg(null);
    await refetchConvos();
  };

  const messages = activeConvo?.messages ?? [];
  const currentModel = LLM_MODELS.find(m => m.id === selectedModel);

  return (
    <div className="h-[calc(100vh-6rem)] flex gap-4">
      {/* Sidebar: Conversations */}
      <Card className="w-64 flex flex-col border-border/50">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="font-display font-bold text-foreground flex items-center gap-2">
            <Terminal size={16} className="text-primary"/> SESSIONS
          </h2>
          <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={handleCreate} isLoading={createConvo.isPending}>
            <Plus size={16} />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.map(c => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={cn(
                "w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors border",
                activeId === c.id ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_10px_rgba(0,255,255,0.1)]" : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <div className="truncate text-xs">{c.title}</div>
              <div className="flex items-center gap-1 mt-1">
                <ModelBadge modelId={(c as any).model ?? "gpt-4o"} size="xs" />
              </div>
            </button>
          ))}
        </div>
      </Card>

      {/* Main Chat Area */}
      <Card className="flex-1 flex flex-col border-primary/20 shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-border bg-secondary/30 flex items-center justify-between backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary border border-primary/50">
              <Cpu size={16} />
            </div>
            <div>
              <h2 className="font-display font-bold text-foreground">NOC AI OPERATOR</h2>
              <p className="text-[10px] font-mono text-primary">STATUS: ONLINE • MULTI-LLM READY</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Model Picker */}
            <div className="relative">
              <button
                onClick={() => setShowModelPicker(v => !v)}
                className="flex items-center gap-1.5 bg-background border border-border rounded-md text-xs font-mono px-3 py-1.5 hover:border-primary/50 transition-colors"
                style={{ color: currentModel?.color ?? "inherit" }}
              >
                <Brain size={12} />
                <span>{currentModel?.label ?? "GPT-4o"}</span>
                <ChevronDown size={10} className={cn("transition-transform", showModelPicker && "rotate-180")} />
              </button>
              
              {showModelPicker && (
                <div className="absolute right-0 top-full mt-1 bg-background border border-border rounded-lg shadow-xl z-50 w-64 overflow-hidden">
                  {PROVIDER_GROUPS.map(group => (
                    <div key={group.key}>
                      <div className="px-3 py-2 text-[10px] font-mono text-muted-foreground bg-secondary/30 border-b border-border uppercase tracking-wider">
                        {group.label}
                      </div>
                      {group.models.map(model => (
                        <button
                          key={model.id}
                          className={cn(
                            "w-full text-left px-3 py-2 text-xs font-mono hover:bg-secondary/50 transition-colors flex items-center gap-2",
                            selectedModel === model.id && "bg-primary/10"
                          )}
                          onClick={() => { setSelectedModel(model.id); setShowModelPicker(false); }}
                          style={{ color: model.color }}
                        >
                          <span className={cn("w-1.5 h-1.5 rounded-full", selectedModel === model.id ? "bg-primary" : "bg-muted-foreground")} />
                          {model.label}
                          {selectedModel === model.id && <Sparkles size={10} className="ml-auto" />}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Device selector */}
            <select 
              className="bg-background border border-border rounded-md text-xs font-mono px-3 py-1.5 focus:outline-none focus:border-primary text-muted-foreground"
              value={selectedDevice || ""}
              onChange={e => setSelectedDevice(e.target.value ? parseInt(e.target.value) : undefined)}
            >
              <option value="">Global Context</option>
              {devices.map(d => (
                <option key={d.id} value={d.id}>{d.name} ({d.ipAddress})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6" onClick={() => setShowModelPicker(false)}>
          {!activeId ? (
            <div className="h-full flex flex-col items-center justify-center font-mono text-muted-foreground gap-4">
              <Zap size={48} className="text-primary/30" />
              <p className="text-sm">SELECT_OR_CREATE_SESSION</p>
              <p className="text-xs text-muted-foreground/60">Supports GPT-4o · Claude Sonnet · Gemini Pro</p>
            </div>
          ) : loadingConvo ? (
            <div className="h-full flex items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>
          ) : (
            <>
              {messages.map((msg) => (
                <div key={msg.id} className={cn("flex w-full", msg.role === 'user' ? "justify-end" : "justify-start")}>
                  <div className={cn(
                    "max-w-[80%] rounded-xl p-4 font-mono text-sm",
                    msg.role === 'user' 
                      ? "bg-primary/20 border border-primary/30 text-primary-foreground ml-12" 
                      : "bg-secondary/50 border border-border text-foreground mr-12 shadow-lg"
                  )}>
                    <div className="text-[10px] opacity-50 mb-2 uppercase tracking-wider flex items-center gap-2">
                      {msg.role === 'user' ? 'OPERATOR' : 'SYSTEM'} • {formatDate(msg.createdAt)}
                    </div>
                    {msg.role === 'assistant' ? (
                      <div className="prose prose-invert prose-sm max-w-none prose-pre:bg-black/50 prose-pre:border prose-pre:border-border">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    )}
                  </div>
                </div>
              ))}
              
              {optimisticUserMsg && (
                <div className="flex w-full justify-end">
                  <div className="max-w-[80%] rounded-xl p-4 font-mono text-sm bg-primary/20 border border-primary/30 text-primary-foreground ml-12">
                    <div className="text-[10px] opacity-50 mb-2 uppercase tracking-wider">OPERATOR • NOW</div>
                    <div className="whitespace-pre-wrap">{optimisticUserMsg}</div>
                  </div>
                </div>
              )}

              {isStreaming && (
                <div className="flex w-full justify-start">
                  <div className="max-w-[80%] rounded-xl p-4 font-mono text-sm bg-secondary/50 border border-primary/50 text-foreground mr-12 shadow-[0_0_15px_rgba(0,255,255,0.1)]">
                    <div className="text-[10px] text-primary mb-2 uppercase tracking-wider animate-pulse flex items-center gap-2">
                      <Sparkles size={10} />
                      {currentModel?.label ?? "AI"} COMPUTING...
                    </div>
                    {streamedContent ? (
                      <div className="prose prose-invert prose-sm max-w-none prose-pre:bg-black/50 prose-pre:border prose-pre:border-border">
                        <ReactMarkdown>{streamedContent}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="flex gap-1 items-center">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input */}
        <div className="p-4 border-t border-border bg-background/50">
          <div className="flex items-center gap-2 mb-2">
            <ModelBadge modelId={selectedModel} />
            {selectedDevice && (
              <span className="text-[10px] font-mono text-muted-foreground border border-border rounded px-1.5 py-0.5">
                ⌁ {devices.find(d => d.id === selectedDevice)?.name ?? "Device"}
              </span>
            )}
          </div>
          <form onSubmit={handleSend} className="relative flex items-center">
            <div className="absolute left-4 text-primary font-mono text-sm animate-pulse">&gt;</div>
            <Input 
              className="w-full h-12 pl-8 pr-12 bg-black/40 border-border font-mono text-sm focus-visible:ring-primary focus-visible:border-primary placeholder:text-muted-foreground/50 rounded-lg"
              placeholder="Ask a question, run a diagnostic command, or request security analysis..."
              value={input}
              onChange={e => setInput(e.target.value)}
              disabled={!activeId || isStreaming}
            />
            <Button type="submit" size="icon" variant="ghost" className="absolute right-2 text-primary hover:bg-primary/20" disabled={!input.trim() || !activeId || isStreaming}>
              <Send size={16} />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
