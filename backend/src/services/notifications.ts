import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { emitToUser } from "../socket.js";

export async function notifyUser(
  userId: string,
  content: string,
  type: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const n = await prisma.notification.create({
    data: {
      userId,
      content,
      type,
      metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
  emitToUser(userId, "notification:new", {
    id: n.id,
    content: n.content,
    type: n.type,
    isRead: n.isRead,
    createdAt: n.createdAt,
    metadata: n.metadata,
  });
}

export async function notifyClassMembers(
  classId: string,
  excludeUserId: string | null,
  content: string,
  type: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const members = await prisma.classMember.findMany({
    where: {
      classId,
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
    },
    select: { userId: true },
  });
  for (const m of members) {
    await notifyUser(m.userId, content, type, { ...metadata, classId });
  }
}
