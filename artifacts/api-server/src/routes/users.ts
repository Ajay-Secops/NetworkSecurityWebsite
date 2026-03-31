import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq, count, asc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { requireAdmin } from "../middlewares/requireAdmin";

const router = Router();

router.get("/me", requireAuth, async (req, res) => {
  const user = (req as any).user;
  const [dbUser] = await db.select().from(usersTable).where(eq(usersTable.id, user.id));
  if (!dbUser) return res.status(404).json({ error: "User not found" });
  const { adUserId: _ad, ...safe } = dbUser as any;
  res.json(safe);
});

router.get("/users", requireAuth, requireAdmin, async (_req, res) => {
  const users = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      profileImageUrl: usersTable.profileImageUrl,
      role: usersTable.role,
      authSource: usersTable.authSource,
      createdAt: usersTable.createdAt,
      updatedAt: usersTable.updatedAt,
    })
    .from(usersTable)
    .orderBy(asc(usersTable.createdAt));
  res.json(users);
});

router.patch("/users/:id/role", requireAuth, requireAdmin, async (req, res) => {
  const requestUser = (req as any).user;
  const { id } = req.params;
  const { role } = req.body;

  if (!["admin", "operator", "viewer"].includes(role)) {
    return res.status(400).json({ error: "Invalid role. Must be admin, operator, or viewer." });
  }

  if (id === requestUser.id && role !== "admin") {
    const [{ adminCount }] = await db
      .select({ adminCount: count() })
      .from(usersTable)
      .where(eq(usersTable.role, "admin"));
    if (Number(adminCount) <= 1) {
      return res.status(400).json({ error: "Cannot demote the last admin." });
    }
  }

  const [updated] = await db
    .update(usersTable)
    .set({ role, updatedAt: new Date() })
    .where(eq(usersTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "User not found" });
  res.json({ id: updated.id, role: updated.role });
});

router.delete("/users/:id", requireAuth, requireAdmin, async (req, res) => {
  const requestUser = (req as any).user;
  const { id } = req.params;

  if (id === requestUser.id) {
    return res.status(400).json({ error: "Cannot delete your own account." });
  }

  const [deleted] = await db.delete(usersTable).where(eq(usersTable.id, id)).returning();
  if (!deleted) return res.status(404).json({ error: "User not found" });
  res.json({ success: true });
});

export default router;
