import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { generateJoinCode } from "../utils/joinCode.js";
import { cacheDel } from "../lib/redis.js";

const router = Router();

const createClassSchema = z.object({
  name: z.string().min(1).max(200),
});

const joinSchema = z.object({
  joinCode: z.string().min(4).max(16),
});

const promoteMemberSchema = z.object({
  role: z.literal("teacher"),
});

async function ensureTeacherOfClass(
  userId: string,
  classId: string
): Promise<boolean> {
  const c = await prisma.class.findFirst({
    where: { id: classId, ownerId: userId },
  });
  return Boolean(c);
}

async function ensureMember(
  userId: string,
  classId: string
): Promise<{ role: "teacher" | "student" } | null> {
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return m ? { role: m.role } : null;
}

router.post(
  "/",
  requireAuth,
  validateBody(createClassSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      if (req.user!.role !== "teacher") {
        res.status(403).json({ error: "Only teachers can create classes" });
        return;
      }
      const { name } = req.body;
      let joinCode = generateJoinCode();
      for (let i = 0; i < 5; i++) {
        const exists = await prisma.class.findUnique({
          where: { joinCode },
        });
        if (!exists) break;
        joinCode = generateJoinCode();
      }
      const cls = await prisma.class.create({
        data: {
          name,
          ownerId: req.user!.sub,
          joinCode,
          members: {
            create: {
              userId: req.user!.sub,
              role: "teacher",
            },
          },
        },
        include: {
          owner: {
            select: { id: true, displayName: true, email: true, avatarUrl: true },
          },
        },
      });
      await cacheDel(`class:${cls.id}:*`);
      res.status(201).json(cls);
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/join",
  requireAuth,
  validateBody(joinSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { joinCode } = req.body;
      const cls = await prisma.class.findUnique({
        where: { joinCode: joinCode.toUpperCase() },
      });
      if (!cls) {
        res.status(404).json({ error: "Invalid join code" });
        return;
      }
      const existing = await prisma.classMember.findUnique({
        where: {
          userId_classId: { userId: req.user!.sub, classId: cls.id },
        },
      });
      if (existing) {
        res.status(409).json({ error: "Already a member" });
        return;
      }
      await prisma.classMember.create({
        data: {
          userId: req.user!.sub,
          classId: cls.id,
          role: "student",
        },
      });
      await cacheDel(`class:${cls.id}:*`);
      res.status(201).json({ classId: cls.id });
    } catch (e) {
      next(e);
    }
  }
);

router.get("/", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const memberships = await prisma.classMember.findMany({
      where: { userId: req.user!.sub },
      include: {
        class: {
          include: {
            owner: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
              },
            },
            _count: {
              select: { members: true, assignments: true },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    });
    res.json(
      memberships.map((m) => ({
        ...m.class,
        myRole: m.role,
        memberCount: m.class._count.members,
        assignmentCount: m.class._count.assignments,
      }))
    );
  } catch (e) {
    next(e);
  }
});

router.get("/:classId", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const { classId } = req.params;
    const member = await ensureMember(req.user!.sub, classId);
    if (!member) {
      res.status(403).json({ error: "Not a member of this class" });
      return;
    }
    const cls = await prisma.class.findUnique({
      where: { id: classId },
      include: {
        owner: {
          select: {
            id: true,
            displayName: true,
            email: true,
            avatarUrl: true,
          },
        },
        _count: { select: { members: true, assignments: true } },
      },
    });
    if (!cls) {
      res.status(404).json({ error: "Class not found" });
      return;
    }
    res.json({
      ...cls,
      myRole: member.role,
      memberCount: cls._count.members,
      assignmentCount: cls._count.assignments,
    });
  } catch (e) {
    next(e);
  }
});

router.post(
  "/:classId/leave",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      const cls = await prisma.class.findUnique({ where: { id: classId } });
      if (!cls) {
        res.status(404).json({ error: "Class not found" });
        return;
      }
      if (cls.ownerId === req.user!.sub) {
        res.status(400).json({ error: "Owner cannot leave; delete the class instead" });
        return;
      }
      await prisma.classMember.deleteMany({
        where: { userId: req.user!.sub, classId },
      });
      await cacheDel(`class:${classId}:*`);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  "/:classId/members/:targetUserId",
  requireAuth,
  validateBody(promoteMemberSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId, targetUserId } = req.params;
      if (!(await ensureTeacherOfClass(req.user!.sub, classId))) {
        res.status(403).json({ error: "Chỉ chủ lớp mới thăng quyền được" });
        return;
      }
      const cls = await prisma.class.findUnique({ where: { id: classId } });
      if (!cls) {
        res.status(404).json({ error: "Class not found" });
        return;
      }
      if (targetUserId === cls.ownerId) {
        res.status(400).json({ error: "Chủ lớp đã là giáo viên" });
        return;
      }
      const target = await prisma.classMember.findUnique({
        where: {
          userId_classId: { userId: targetUserId, classId },
        },
      });
      if (!target) {
        res.status(404).json({ error: "Thành viên không tồn tại" });
        return;
      }
      if (target.role === "teacher") {
        res.status(400).json({ error: "Thành viên đã là giáo viên" });
        return;
      }
      await prisma.classMember.update({
        where: { id: target.id },
        data: { role: "teacher" },
      });
      await cacheDel(`class:${classId}:*`);
      res.json({ ok: true, userId: targetUserId, role: "teacher" });
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/:classId/members",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      const member = await ensureMember(req.user!.sub, classId);
      if (!member) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const members = await prisma.classMember.findMany({
        where: { classId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              avatarUrl: true,
              role: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      });
      res.json(
        members.map((m) => ({
          id: m.id,
          role: m.role,
          joinedAt: m.joinedAt,
          user: m.user,
        }))
      );
    } catch (e) {
      next(e);
    }
  }
);

router.delete(
  "/:classId",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      const ok = await ensureTeacherOfClass(req.user!.sub, classId);
      if (!ok) {
        res.status(403).json({ error: "Only class owner can delete" });
        return;
      }
      await prisma.class.delete({ where: { id: classId } });
      await cacheDel(`class:${classId}:*`);
      res.json({ ok: true });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
