import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { paginationSchema } from "../schemas/common.js";
import { notifyClassMembers } from "../services/notifications.js";

const router = Router();

const createAssignmentSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(200000).optional().nullable(),
  deadline: z.coerce.date(),
  attachmentUrl: z.string().url().optional().nullable(),
});

const submitSchema = z.object({
  content: z.string().max(50000).optional().nullable(),
  fileUrl: z.string().url().optional().nullable(),
});

const gradeSchema = z.object({
  grade: z.coerce.number().min(0).max(1000),
  comment: z.string().max(5000).optional().nullable(),
});

async function isClassTeacher(userId: string, classId: string): Promise<boolean> {
  const owner = await prisma.class.findFirst({
    where: { id: classId, ownerId: userId },
  });
  if (owner) return true;
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return m?.role === "teacher";
}

async function isClassMember(userId: string, classId: string): Promise<boolean> {
  const m = await prisma.classMember.findUnique({
    where: { userId_classId: { userId, classId } },
  });
  return Boolean(m);
}

function submissionStatus(
  deadline: Date,
  submittedAt: Date | null
): "not_submitted" | "submitted" | "late" {
  if (!submittedAt) {
    return new Date() > deadline ? "late" : "not_submitted";
  }
  return submittedAt > deadline ? "late" : "submitted";
}

router.post(
  "/classes/:classId/assignments",
  requireAuth,
  validateBody(createAssignmentSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      const teacher = await isClassTeacher(req.user!.sub, classId);
      if (!teacher) {
        res.status(403).json({ error: "Only teachers can create assignments" });
        return;
      }
      const { title, description, deadline, attachmentUrl } = req.body;
      const a = await prisma.assignment.create({
        data: {
          classId,
          title,
          description: description ?? null,
          deadline,
          attachmentUrl: attachmentUrl ?? null,
        },
      });
      await notifyClassMembers(
        classId,
        req.user!.sub,
        `Bài tập mới: ${title}`,
        "assignment_new",
        { assignmentId: a.id, classId }
      );
      res.status(201).json(a);
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/classes/:classId/assignments",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { classId } = req.params;
      const member = await isClassMember(req.user!.sub, classId);
      if (!member) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const q = paginationSchema.safeParse(req.query);
      const { page, limit } = q.success ? q.data : { page: 1, limit: 20 };
      const skip = (page - 1) * limit;
      const isTeacher = await isClassTeacher(req.user!.sub, classId);
      const [studentCount, items, total] = await Promise.all([
        isTeacher
          ? prisma.classMember.count({
              where: { classId, role: "student" },
            })
          : Promise.resolve(0),
        prisma.assignment.findMany({
          where: { classId },
          orderBy: { deadline: "asc" },
          skip,
          take: limit,
          include: {
            _count: { select: { submissions: true } },
            submissions: isTeacher
              ? false
              : {
                  where: { userId: req.user!.sub },
                  take: 1,
                },
          },
        }),
        prisma.assignment.count({ where: { classId } }),
      ]);
      res.json({
        page,
        limit,
        total,
        items: items.map((a) => {
          const sub = !isTeacher
            ? (
                a as {
                  submissions: {
                    id: string;
                    grade: unknown;
                    comment: string | null;
                    submittedAt: Date;
                    fileUrl: string | null;
                    content: string | null;
                  }[];
                }
              ).submissions[0]
            : undefined;
          const status = submissionStatus(
            a.deadline,
            sub?.submittedAt ?? null
          );
          return {
            id: a.id,
            classId: a.classId,
            title: a.title,
            description: a.description,
            attachmentUrl: a.attachmentUrl,
            deadline: a.deadline,
            createdAt: a.createdAt,
            mySubmission: sub
              ? {
                  id: sub.id,
                  grade: sub.grade,
                  comment: sub.comment,
                  submittedAt: sub.submittedAt,
                  fileUrl: sub.fileUrl,
                  content: sub.content,
                }
              : null,
            status: isTeacher ? undefined : status,
            ...(isTeacher
              ? {
                  submittedCount: a._count.submissions,
                  totalStudents: studentCount,
                }
              : {}),
          };
        }),
      });
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/assignments/:assignmentId",
  requireAuth,
  async (req: AuthedRequest, res, next) => {
    try {
      const { assignmentId } = req.params;
      const a = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: {
          class: { select: { id: true, name: true } },
          submissions: {
            include: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  email: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
      });
      if (!a) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      const member = await isClassMember(req.user!.sub, a.classId);
      if (!member) {
        res.status(403).json({ error: "Not a member" });
        return;
      }
      const isTeacher = await isClassTeacher(req.user!.sub, a.classId);
      const mine = a.submissions.find((s) => s.userId === req.user!.sub);
      const status = submissionStatus(a.deadline, mine?.submittedAt ?? null);
      res.json({
        ...a,
        myRole: isTeacher ? "teacher" : "student",
        mySubmission: mine ?? null,
        status: isTeacher ? undefined : status,
        submissions: isTeacher
          ? a.submissions
          : a.submissions.filter((s) => s.userId === req.user!.sub),
      });
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/assignments/:assignmentId/submit",
  requireAuth,
  validateBody(submitSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { assignmentId } = req.params;
      const a = await prisma.assignment.findUnique({
        where: { id: assignmentId },
      });
      if (!a) {
        res.status(404).json({ error: "Assignment not found" });
        return;
      }
      const member = await prisma.classMember.findUnique({
        where: {
          userId_classId: { userId: req.user!.sub, classId: a.classId },
        },
      });
      if (!member || member.role !== "student") {
        res.status(403).json({ error: "Only students submit" });
        return;
      }
      const { content, fileUrl } = req.body;
      const hasText = typeof content === "string" && content.trim().length > 0;
      if (!hasText && !fileUrl) {
        res.status(400).json({ error: "Cần nộp nội dung hoặc file đính kèm" });
        return;
      }
      const sub = await prisma.submission.upsert({
        where: {
          assignmentId_userId: {
            assignmentId,
            userId: req.user!.sub,
          },
        },
        create: {
          assignmentId,
          userId: req.user!.sub,
          content: content ?? null,
          fileUrl: fileUrl ?? null,
        },
        update: {
          content: content ?? null,
          fileUrl: fileUrl ?? null,
          submittedAt: new Date(),
        },
      });
      res.json(sub);
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  "/submissions/:submissionId/grade",
  requireAuth,
  validateBody(gradeSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { submissionId } = req.params;
      const sub = await prisma.submission.findUnique({
        where: { id: submissionId },
        include: { assignment: true },
      });
      if (!sub) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      const teacher = await isClassTeacher(req.user!.sub, sub.assignment.classId);
      if (!teacher) {
        res.status(403).json({ error: "Only teachers can grade" });
        return;
      }
      const { grade, comment } = req.body;
      const updated = await prisma.submission.update({
        where: { id: submissionId },
        data: {
          grade,
          comment: comment ?? null,
        },
      });
      res.json(updated);
    } catch (e) {
      next(e);
    }
  }
);

export default router;
