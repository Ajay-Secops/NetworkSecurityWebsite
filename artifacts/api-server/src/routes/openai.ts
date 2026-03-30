import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { conversations as conversationsTable, messages as messagesTable, devicesTable, deviceCommandsTable } from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import {
  CreateOpenaiConversationBody,
  SendOpenaiMessageBody,
  GetOpenaiConversationParams,
  DeleteOpenaiConversationParams,
  ListOpenaiMessagesParams,
  SendOpenaiMessageParams,
} from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";
import { requireAuth } from "../middlewares/requireAuth";
import { simulateDeviceCommand } from "../lib/deviceSimulator";
import type { Device } from "@workspace/db";

const router: IRouter = Router();

router.use("/openai", requireAuth);

const KNOWN_COMMANDS = [
  "show version", "show interfaces", "show ip route", "show running-config",
  "show cpu", "show memory", "show log", "ping", "traceroute",
  "show interface", "show ip", "show access-list", "show arp",
];

function extractCommandFromMessage(content: string): string | null {
  const lower = content.toLowerCase();

  for (const cmd of KNOWN_COMMANDS) {
    const patterns = [
      new RegExp(`run\\s+["'\`]?(${escapeRegex(cmd)}[^"'\`\\n]*)["'\`]?`, "i"),
      new RegExp(`execute\\s+["'\`]?(${escapeRegex(cmd)}[^"'\`\\n]*)["'\`]?`, "i"),
      new RegExp(`["'\`](${escapeRegex(cmd)}[^"'\`\\n]*)["'\`]`, "i"),
      new RegExp(`^(${escapeRegex(cmd)}[^\\n]*)$`, "im"),
    ];
    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) {
        return (match[1] ?? match[0]).trim();
      }
    }
  }

  const cmdPattern = /(?:run|execute|issue|send|try|use)\s+(?:the\s+)?(?:command\s+)?["'\`]?([a-z][a-z0-9\s\-\/\.]+)["'\`]?/i;
  const match = content.match(cmdPattern);
  if (match?.[1]) {
    const cmd = match[1].trim();
    if (cmd.length > 3 && cmd.length < 60) return cmd;
  }

  return null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface ExecutedCommand {
  deviceId: number;
  deviceName: string;
  command: string;
  output: string;
  executedAt: string;
}

router.get("/openai/conversations", async (req, res) => {
  const userId = req.user!.id;
  const convs = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.userId, userId))
    .orderBy(desc(conversationsTable.createdAt));
  res.json(convs);
});

router.post("/openai/conversations", async (req, res) => {
  const parsed = CreateOpenaiConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = req.user!.id;
  const [conv] = await db
    .insert(conversationsTable)
    .values({ title: parsed.data.title, userId })
    .returning();
  res.status(201).json(conv);
});

router.get("/openai/conversations/:id", async (req, res) => {
  const parsed = GetOpenaiConversationParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const userId = req.user!.id;
  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(and(eq(conversationsTable.id, parsed.data.id), eq(conversationsTable.userId, userId)));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conv.id))
    .orderBy(messagesTable.createdAt);
  res.json({ ...conv, messages: msgs });
});

router.delete("/openai/conversations/:id", async (req, res) => {
  const parsed = DeleteOpenaiConversationParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const userId = req.user!.id;
  const [deleted] = await db
    .delete(conversationsTable)
    .where(and(eq(conversationsTable.id, parsed.data.id), eq(conversationsTable.userId, userId)))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.status(204).send();
});

router.get("/openai/conversations/:id/messages", async (req, res) => {
  const parsed = ListOpenaiMessagesParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const userId = req.user!.id;
  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(and(eq(conversationsTable.id, parsed.data.id), eq(conversationsTable.userId, userId)));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conv.id))
    .orderBy(messagesTable.createdAt);
  res.json(msgs);
});

router.post("/openai/conversations/:id/messages", async (req, res) => {
  const paramsParsed = SendOpenaiMessageParams.safeParse({ id: parseInt(req.params.id) });
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const bodyParsed = SendOpenaiMessageBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }

  const userId = req.user!.id;
  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(and(eq(conversationsTable.id, paramsParsed.data.id), eq(conversationsTable.userId, userId)));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const priorMessages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conv.id))
    .orderBy(messagesTable.createdAt)
    .limit(20);

  let device: Device | null = null;
  let deviceContext = "";
  if (bodyParsed.data.deviceId) {
    const [d] = await db
      .select()
      .from(devicesTable)
      .where(eq(devicesTable.id, bodyParsed.data.deviceId));
    if (d) {
      device = d;
      deviceContext = `\n\nActive device context: ${d.name} (${d.type}) at ${d.ipAddress}:${d.port} via ${d.protocol}. Vendor: ${d.vendor ?? "unknown"}, Model: ${d.model ?? "unknown"}, Location: ${d.location ?? "unknown"}, Status: ${d.status}.`;
    }
  }

  const executedBy = req.user!.firstName
    ? `${req.user!.firstName} ${req.user!.lastName ?? ""}`.trim()
    : "NOC Agent";

  const userContent = bodyParsed.data.content;

  const executedCommands: ExecutedCommand[] = [];
  let commandOutputContext = "";

  if (device) {
    const cmdStr = extractCommandFromMessage(userContent);
    if (cmdStr) {
      const output = simulateDeviceCommand(device, cmdStr);
      const [savedCmd] = await db
        .insert(deviceCommandsTable)
        .values({
          deviceId: device.id,
          command: cmdStr,
          output,
          exitCode: 0,
          executedBy,
        })
        .returning();

      executedCommands.push({
        deviceId: device.id,
        deviceName: device.name,
        command: cmdStr,
        output,
        executedAt: savedCmd.executedAt.toISOString(),
      });

      commandOutputContext = `\n\n=== LIVE COMMAND EXECUTION ===\nDevice: ${device.name} (${device.ipAddress})\nCommand: ${cmdStr}\n\`\`\`\n${output}\n\`\`\`\n=== END OUTPUT ===\n\nPlease analyze this output and provide your assessment.`;
    }
  }

  const systemPrompt = `You are an AI-powered NOC (Network Operations Center) agent assistant with deep expertise in network security devices including firewalls, routers, switches, access points, load balancers, IDS/IPS systems, and other network infrastructure.

Your capabilities include:
- Analyzing device configurations and status
- Troubleshooting network issues and connectivity problems
- Interpreting CLI command outputs from devices (Cisco IOS, Juniper JunOS, Palo Alto, Fortinet, etc.)
- Providing configuration recommendations and best practices
- Monitoring device health metrics (CPU, memory, interface status)
- Identifying security vulnerabilities and misconfigurations
- Explaining routing protocols, BGP, OSPF, EIGRP configurations
- Assisting with firewall rule analysis and access control lists

When responding:
- Be concise but thorough
- Use technical terminology appropriate for NOC engineers
- Format command outputs or configurations in code blocks
- Proactively identify potential issues or security concerns
- Provide actionable recommendations
- If asked to run a command, the command output is injected into the context — analyze it and explain what you see
- When command output is provided, focus on interpreting the actual results${deviceContext}`;

  await db.insert(messagesTable).values({
    conversationId: conv.id,
    role: "user",
    content: userContent,
  });

  const enrichedUserContent = commandOutputContext
    ? `${userContent}${commandOutputContext}`
    : userContent;

  const chatMessages = [
    { role: "system" as const, content: systemPrompt },
    ...priorMessages.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user" as const, content: enrichedUserContent },
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  if (executedCommands.length > 0) {
    res.write(`data: ${JSON.stringify({ executedCommands })}\n\n`);
  }

  let fullResponse = "";

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-4o",
      max_completion_tokens: 8192,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    await db.insert(messagesTable).values({
      conversationId: conv.id,
      role: "assistant",
      content: fullResponse,
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "AI chat error");
    res.write(`data: ${JSON.stringify({ error: "Failed to get AI response" })}\n\n`);
    res.end();
  }
});

export default router;
