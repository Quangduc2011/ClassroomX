import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { paginationSchema } from "../schemas/common.js";
import { cacheGet, cacheSet } from "../lib/redis.js";
import { emitToClass } from "../socket.js";
import { notifyClassMembers } from "../services/notifications.js";

const router = Router();

const sendSchema = z.object({
  content: z.string().max(10000).optional().nullable(),
  fileUrl: z.string().url().optional().nullable(),
});

async function isMember(userId: string, classId: string): Promise<boolean> {
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return Boolean(m);
}

type MsgRow = {
  userId: string;
} & Record<string, unknown>;

async function attachClassRoles(
  classId: string,
  messages: MsgRow[]
): Promise<Array<MsgRow & { classRole: "teacher" | "student" }>> {
  if (messages.length === 0) return [];
  const ids = [...new Set(messages.map((m) => m.userId))];
  const members = await prisma.classMember.findMany({
    where: { classId, userId: { in: ids } },
    select: { userId: true, role: true },
  });
  const map = new Map(members.map((x) => [x.userId, x.role]));
  return messages.map((m) => ({
    ...m,
    classRole: map.get(m.userId) ?? "student",
  }));
}

router.get(
  "/classes/:classId/messages",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      if (!(await isMember(req.user!.sub, classId))) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const q = paginationSchema.safeParse(req.query);
      const { page, limit } = q.success ? q.data : { page: 1, limit: 30 };
      const skip = (page - 1) * limit;
      const cacheKey = `class:${classId}:messages:${page}:${limit}:v2`;
      const cached = await cacheGet(cacheKey);
      if (cached) {
        res.json(JSON.parse(cached));
        return;
      }
      const [items, total] = await Promise.all([
        prisma.message.findMany({
          where: { classId },
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        }),
        prisma.message.count({ where: { classId } }),
      ]);
      const ordered = items.reverse();
      const withRoles = await attachClassRoles(classId, ordered as MsgRow[]);
      const body = {
        page,
        limit,
        total,
        items: withRoles,
      };
      await cacheSet(cacheKey, JSON.stringify(body), 30);
      res.json(body);
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/classes/:classId/messages",
  requireAuth,
  validateBody(sendSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      if (!(await isMember(req.user!.sub, classId))) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const { content, fileUrl } = req.body;
      if (!content && !fileUrl) {
        res.status(400).json({ error: "content or fileUrl required" });
        return;
      }
      const memberRow = await prisma.classMember.findUnique({
        where: {
          userId_classId: { userId: req.user!.sub, classId },
        },
        select: { role: true },
      });
      const classRole: "teacher" | "student" =
        memberRow?.role === "teacher" ? "teacher" : "student";

      const msg = await prisma.message.create({
        data: {
          classId,
          userId: req.user!.sub,
          content: content ?? null,
          fileUrl: fileUrl ?? null,
        },
        include: {
          user: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });
      const payload = { ...msg, classRole };
      emitToClass(classId, "message:new", payload);
      await notifyClassMembers(
        classId,
        req.user!.sub,
        "Tin nhắn mới trong lớp",
        "chat_message",
        { classId, messageId: msg.id }
      );
      res.status(201).json(payload);
    } catch (e) {
      next(e);
    }
  }
);

export default router;
