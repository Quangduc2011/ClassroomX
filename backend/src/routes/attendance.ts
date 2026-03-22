import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { emitToClass } from "../socket.js";

const router = Router();

const sessionSchema = z.object({
  sessionDate: z.coerce.date(),
});

async function isTeacher(userId: string, classId: string): Promise<boolean> {
  const c = await prisma.class.findFirst({
    where: { id: classId, ownerId: userId },
  });
  if (c) return true;
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return m?.role === "teacher";
}

async function isMember(userId: string, classId: string): Promise<boolean> {
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return Boolean(m);
}

router.get(
  "/attendance/sessions/:sessionId",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { sessionId } = req.params;
      const session = await prisma.attendanceSession.findUnique({
        where: { id: sessionId },
        include: {
          records: {
            where: { status: "present" },
            orderBy: { markedAt: "asc" },
            include: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  avatarUrl: true,
                  email: true,
                },
              },
            },
          },
        },
      });
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      if (!(await isMember(req.user!.sub, session.classId))) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      res.json(session);
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/classes/:classId/attendance/sessions",
  requireAuth,
  validateBody(sessionSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      if (!(await isTeacher(req.user!.sub, classId))) {
        res.status(403).json({ error: "Only teachers can create sessions" });
        return;
      }
      const { sessionDate } = req.body;
      const day = new Date(sessionDate);
      day.setUTCHours(0, 0, 0, 0);
      const session = await prisma.attendanceSession.upsert({
        where: {
          classId_sessionDate: { classId, sessionDate: day },
        },
        create: {
          classId,
          sessionDate: day,
          createdById: req.user!.sub,
        },
        update: {},
      });
      res.status(201).json(session);
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/classes/:classId/attendance/sessions",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      if (!(await isMember(req.user!.sub, classId))) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const sessions = await prisma.attendanceSession.findMany({
        where: { classId },
        orderBy: { sessionDate: "desc" },
        take: 90,
        include: {
          _count: { select: { records: true } },
        },
      });
      res.json(sessions);
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/attendance/sessions/:sessionId/present",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { sessionId } = req.params;
      const session = await prisma.attendanceSession.findUnique({
        where: { id: sessionId },
      });
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      const member = await prisma.classMember.findUnique({
        where: {
          userId_classId: { userId: req.user!.sub, classId: session.classId },
        },
      });
      if (!member || member.role !== "student") {
        res.status(403).json({ error: "Only students can mark present" });
        return;
      }
      const rec = await prisma.attendanceRecord.upsert({
        where: {
          sessionId_userId: { sessionId, userId: req.user!.sub },
        },
        create: {
          sessionId,
          userId: req.user!.sub,
          status: "present",
        },
        update: { status: "present", markedAt: new Date() },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
              email: true,
            },
          },
        },
      });
      emitToClass(session.classId, "attendance:update", {
        sessionId: session.id,
        classId: session.classId,
      });
      res.json(rec);
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/classes/:classId/attendance/stats",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      if (!(await isMember(req.user!.sub, classId))) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const studentCount = await prisma.classMember.count({
        where: { classId, role: "student" },
      });
      const sessions = await prisma.attendanceSession.findMany({
        where: { classId },
        include: {
          records: { where: { status: "present" } },
        },
      });
      const totalSessions = sessions.length;
      let presentTotal = 0;
      for (const s of sessions) {
        presentTotal += s.records.length;
      }
      const maxPossible = totalSessions * studentCount;
      const participationRate =
        maxPossible > 0 ? (presentTotal / maxPossible) * 100 : 0;
      res.json({
        studentCount,
        totalSessions,
        presentMarks: presentTotal,
        participationPercent: Math.round(participationRate * 100) / 100,
      });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
