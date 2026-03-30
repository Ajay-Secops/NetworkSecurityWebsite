import { Router } from "express";
import { db } from "@workspace/db";
import { playbooksTable, playbookRunsTable, devicesTable } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { simulateDeviceCommand } from "../lib/deviceSimulator";

const router = Router();

router.get("/automation/playbooks", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const rows = await db
    .select()
    .from(playbooksTable)
    .where(eq(playbooksTable.userId, user.id))
    .orderBy(desc(playbooksTable.createdAt));
  res.json(rows);
});

router.post("/automation/playbooks", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const { name, description, commands } = req.body;
  if (!name) return res.status(400).json({ error: "name is required" });
  const [row] = await db
    .insert(playbooksTable)
    .values({ userId: user.id, name, description: description ?? null, commands: commands ?? [] })
    .returning();
  res.status(201).json(row);
});

router.put("/automation/playbooks/:id", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  const { name, description, commands } = req.body;
  const [existing] = await db
    .select()
    .from(playbooksTable)
    .where(and(eq(playbooksTable.id, id), eq(playbooksTable.userId, user.id)));
  if (!existing) return res.status(404).json({ error: "Not found" });
  const [row] = await db
    .update(playbooksTable)
    .set({ name: name ?? existing.name, description: description ?? existing.description, commands: commands ?? existing.commands, updatedAt: new Date() })
    .where(eq(playbooksTable.id, id))
    .returning();
  res.json(row);
});

router.delete("/automation/playbooks/:id", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  const [existing] = await db
    .select()
    .from(playbooksTable)
    .where(and(eq(playbooksTable.id, id), eq(playbooksTable.userId, user.id)));
  if (!existing) return res.status(404).json({ error: "Not found" });
  await db.delete(playbooksTable).where(eq(playbooksTable.id, id));
  res.json({ success: true });
});

router.post("/automation/playbooks/:id/run", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  const { deviceId } = req.body;

  const [playbook] = await db
    .select()
    .from(playbooksTable)
    .where(and(eq(playbooksTable.id, id), eq(playbooksTable.userId, user.id)));
  if (!playbook) return res.status(404).json({ error: "Not found" });

  let device: typeof devicesTable.$inferSelect | null = null;
  if (deviceId) {
    const [d] = await db.select().from(devicesTable).where(eq(devicesTable.id, parseInt(deviceId)));
    device = d ?? null;
  }

  const commands = (playbook.commands as string[]) ?? [];
  const results: Array<{ command: string; output: string; exitCode: number }> = [];

  for (const cmd of commands) {
    if (device) {
      const out = simulateDeviceCommand(device as any, cmd);
      results.push({ command: cmd, output: out, exitCode: 0 });
    } else {
      results.push({ command: cmd, output: `[no device] ${cmd} executed`, exitCode: 0 });
    }
  }

  const [run] = await db
    .insert(playbookRunsTable)
    .values({
      playbookId: id,
      deviceId: device?.id ?? null,
      userId: user.id,
      status: "success",
      results,
      completedAt: new Date(),
    })
    .returning();

  res.json({ run, results });
});

router.get("/automation/playbooks/:id/runs", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const id = parseInt(req.params.id);
  const runs = await db
    .select()
    .from(playbookRunsTable)
    .where(and(eq(playbookRunsTable.playbookId, id), eq(playbookRunsTable.userId, user.id)))
    .orderBy(desc(playbookRunsTable.startedAt))
    .limit(20);
  res.json(runs);
});

router.get("/automation/runs", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const runs = await db
    .select()
    .from(playbookRunsTable)
    .where(eq(playbookRunsTable.userId, user.id))
    .orderBy(desc(playbookRunsTable.startedAt))
    .limit(50);
  res.json(runs);
});

export default router;
