import { Router } from "express";
import { db, adConfigTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { requireAdmin } from "../middlewares/requireAdmin";

const router = Router();

router.get("/admin/ad-config", requireAuth, requireAdmin, async (_req, res) => {
  const [cfg] = await db.select().from(adConfigTable).where(eq(adConfigTable.id, "singleton"));
  if (!cfg) {
    return res.json({
      server: "", port: "389", baseDn: "", bindDn: "",
      bindPassword: "", useTls: "false", enabled: "false",
    });
  }
  const { bindPassword: _pw, ...safe } = cfg;
  res.json({ ...safe, bindPassword: _pw ? "••••••••" : "" });
});

router.put("/admin/ad-config", requireAuth, requireAdmin, async (req, res) => {
  const { server, port, baseDn, bindDn, bindPassword, useTls, enabled } = req.body;

  const existing = await db.select().from(adConfigTable).where(eq(adConfigTable.id, "singleton"));

  const values = {
    id: "singleton",
    server: server ?? "",
    port: port ?? "389",
    baseDn: baseDn ?? "",
    bindDn: bindDn ?? "",
    bindPassword: bindPassword && bindPassword !== "••••••••"
      ? bindPassword
      : (existing[0]?.bindPassword ?? ""),
    useTls: useTls ?? "false",
    enabled: enabled ?? "false",
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    await db.update(adConfigTable).set(values).where(eq(adConfigTable.id, "singleton"));
  } else {
    await db.insert(adConfigTable).values(values);
  }

  const [cfg] = await db.select().from(adConfigTable).where(eq(adConfigTable.id, "singleton"));
  const { bindPassword: _pw, ...safe } = cfg;
  res.json({ ...safe, bindPassword: _pw ? "••••••••" : "" });
});

router.post("/admin/ad-config/test", requireAuth, requireAdmin, async (req, res) => {
  const { server, port, bindDn, bindPassword, useTls } = req.body;

  if (!server || !bindDn) {
    return res.status(400).json({ success: false, message: "Server and Bind DN are required to test." });
  }

  try {
    const ldap = await import("ldapjs");
    const url = `${useTls === "true" ? "ldaps" : "ldap"}://${server}:${port ?? 389}`;

    await new Promise<void>((resolve, reject) => {
      const client = ldap.createClient({
        url,
        timeout: 5000,
        connectTimeout: 5000,
        tlsOptions: useTls === "true" ? { rejectUnauthorized: false } : undefined,
      });

      client.on("error", (err: Error) => {
        client.destroy();
        reject(err);
      });

      client.bind(bindDn, bindPassword ?? "", (err) => {
        if (err) {
          client.destroy();
          reject(err);
        } else {
          client.unbind();
          resolve();
        }
      });
    });

    res.json({ success: true, message: `Successfully connected and authenticated to ${server}:${port ?? 389}.` });
  } catch (err: any) {
    res.json({ success: false, message: `Connection failed: ${err.message ?? String(err)}` });
  }
});

export default router;
