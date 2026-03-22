import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { paginationSchema } from "../schemas/common.js";

const router = Router();

router.get("/", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const q = paginationSchema.safeParse(req.query);
    const { page, limit } = q.success ? q.data : { page: 1, limit: 30 };
    const skip = (page - 1) * limit;
    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.user!.sub },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where: { userId: req.user!.sub } }),
      prisma.notification.count({
        where: { userId: req.user!.sub, isRead: false },
      }),
    ]);
    res.json({ page, limit, total, unreadCount: unread, items });
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/:id/read",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const n = await prisma.notification.updateMany({
        where: { id: req.params.id, userId: req.user!.sub },
        data: { isRead: true },
      });
      if (n.count === 0) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  }
);

router.post("/read-all", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.sub, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
