import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

const router = Router();

router.get("/deadlines", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const days = Math.min(
      14,
      Math.max(1, Number(req.query.days) || 7)
    );
    const now = new Date();
    const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const memberships = await prisma.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const classIds = memberships.map((m) => m.classId);
    const assignments = await prisma.assignment.findMany({
      where: {
        classId: { in: classIds },
        deadline: { gte: now, lte: until },
      },
      include: {
        class: { select: { name: true } },
        submissions: { where: { userId } },
      },
      orderBy: { deadline: "asc" },
      take: 50,
    });
    res.json({
      items: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        deadline: a.deadline,
        className: a.class.name,
        submitted: a.submissions.length > 0,
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.get("/summary", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const memberships = await prisma.classMember.findMany({
      where: { userId },
      select: { classId: true, role: true },
    });
    const classIds = memberships.map((m) => m.classId);
    const classCount = classIds.length;

    const assignments = await prisma.assignment.findMany({
      where: { classId: { in: classIds } },
      include: {
        submissions: { where: { userId } },
      },
    });
    let submitted = 0;
    let lateOrMissing = 0;
    const now = new Date();
    for (const a of assignments) {
      const sub = a.submissions[0];
      if (sub) submitted++;
      else if (a.deadline < now) lateOrMissing++;
    }
    const assignmentTotal = assignments.length;
    const submissionRate =
      assignmentTotal > 0 ? (submitted / assignmentTotal) * 100 : 100;

    const sessions = await prisma.attendanceSession.findMany({
      where: { classId: { in: classIds } },
      include: {
        records: {
          where: { userId, status: "present" },
        },
      },
    });
    const totalSessions = sessions.length;
    const presentCount = sessions.filter((s) =>
      s.records.some((r) => r.userId === userId)
    ).length;
    const attendanceRate =
      totalSessions > 0 ? (presentCount / totalSessions) * 100 : 100;

    const unreadNotifications = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    res.json({
      classCount,
      assignmentStats: {
        total: assignmentTotal,
        submitted,
        submissionRate: Math.round(submissionRate * 100) / 100,
      },
      attendanceStats: {
        totalSessions,
        presentSessions: presentCount,
        attendanceRate: Math.round(attendanceRate * 100) / 100,
      },
      unreadNotifications,
    });
  } catch (e) {
    next(e);
  }
});

export default router;
