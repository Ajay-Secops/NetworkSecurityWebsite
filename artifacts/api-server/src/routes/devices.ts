import { Router, type IRouter } from "express";
import { db, devicesTable, deviceCommandsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import {
  CreateDeviceBody,
  UpdateDeviceBody,
  GetDeviceParams,
  UpdateDeviceParams,
  DeleteDeviceParams,
  RunDeviceCommandBody,
  RunDeviceCommandParams,
  ListDeviceCommandsParams,
  GetDeviceStatusParams,
} from "@workspace/api-zod";
import { simulateDeviceCommand, simulateDeviceStatus } from "../lib/deviceSimulator";
import { requireAuth } from "../middlewares/requireAuth";
import type { Device, DeviceCommand } from "@workspace/db";

const router: IRouter = Router();

router.use("/devices", requireAuth);

type SafeDevice = Omit<Device, "password">;
type DeviceWithHistory = SafeDevice & { recentCommands: DeviceCommand[] };

function sanitizeDevice(device: Device): SafeDevice {
  const { password: _password, ...safe } = device;
  return safe;
}

router.get("/devices", async (req, res) => {
  const devices = await db.select().from(devicesTable).orderBy(desc(devicesTable.createdAt));
  res.json(devices.map(sanitizeDevice));
});

router.post("/devices", async (req, res) => {
  const parsed = CreateDeviceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { password, ...data } = parsed.data;
  const cloudProvider = typeof req.body.cloudProvider === "string" ? req.body.cloudProvider : null;
  const [device] = await db
    .insert(devicesTable)
    .values({
      ...data,
      password: password ?? null,
      cloudProvider,
    })
    .returning();
  res.status(201).json(sanitizeDevice(device));
});

router.get("/devices/:id", async (req, res) => {
  const parsed = GetDeviceParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const [device] = await db.select().from(devicesTable).where(eq(devicesTable.id, parsed.data.id));
  if (!device) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  const recentCommands = await db
    .select()
    .from(deviceCommandsTable)
    .where(eq(deviceCommandsTable.deviceId, device.id))
    .orderBy(desc(deviceCommandsTable.executedAt))
    .limit(20);
  const result: DeviceWithHistory = { ...sanitizeDevice(device), recentCommands };
  res.json(result);
});

router.put("/devices/:id", async (req, res) => {
  const parsed = UpdateDeviceParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const bodyParsed = UpdateDeviceBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const { password, ...safeUpdate } = bodyParsed.data;
  const cloudProvider = typeof req.body.cloudProvider === "string" ? req.body.cloudProvider : undefined;
  const updateValues: Partial<Device> & { updatedAt: Date } = {
    ...safeUpdate,
    updatedAt: new Date(),
    ...(cloudProvider !== undefined ? { cloudProvider } : {}),
  };
  if (password !== undefined) {
    updateValues.password = password ?? null;
  }
  const [updated] = await db
    .update(devicesTable)
    .set(updateValues)
    .where(eq(devicesTable.id, parsed.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  res.json(sanitizeDevice(updated));
});

router.delete("/devices/:id", async (req, res) => {
  const parsed = DeleteDeviceParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const [deleted] = await db.delete(devicesTable).where(eq(devicesTable.id, parsed.data.id)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  res.status(204).send();
});

router.get("/devices/:id/commands", async (req, res) => {
  const parsed = ListDeviceCommandsParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const commands = await db
    .select()
    .from(deviceCommandsTable)
    .where(eq(deviceCommandsTable.deviceId, parsed.data.id))
    .orderBy(desc(deviceCommandsTable.executedAt))
    .limit(100);
  res.json(commands);
});

router.post("/devices/:id/commands", async (req, res) => {
  const paramsParsed = RunDeviceCommandParams.safeParse({ id: parseInt(req.params.id) });
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const bodyParsed = RunDeviceCommandBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const [device] = await db.select().from(devicesTable).where(eq(devicesTable.id, paramsParsed.data.id));
  if (!device) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  const output = simulateDeviceCommand(device, bodyParsed.data.command);
  const executedBy = req.isAuthenticated()
    ? `${req.user.firstName ?? "NOC"} ${req.user.lastName ?? "Agent"}`.trim()
    : "anonymous";
  const [cmd] = await db
    .insert(deviceCommandsTable)
    .values({
      deviceId: device.id,
      command: bodyParsed.data.command,
      output,
      exitCode: 0,
      executedBy,
    })
    .returning();
  res.json(cmd);
});

router.get("/devices/:id/status", async (req, res) => {
  const parsed = GetDeviceStatusParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }
  const [device] = await db.select().from(devicesTable).where(eq(devicesTable.id, parsed.data.id));
  if (!device) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  const status = simulateDeviceStatus(device);
  res.json(status);
});

export default router;
