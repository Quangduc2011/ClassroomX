import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

function generateJoinCode(length = 7): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

async function main() {
  const pass = await bcrypt.hash("Password123!", 12);
  const teacher = await prisma.user.upsert({
    where: { email: "teacher@demo.local" },
    update: {},
    create: {
      email: "teacher@demo.local",
      passwordHash: pass,
      displayName: "Giáo viên Demo",
      role: "teacher",
    },
  });
  const student = await prisma.user.upsert({
    where: { email: "student@demo.local" },
    update: {},
    create: {
      email: "student@demo.local",
      passwordHash: pass,
      displayName: "Học sinh Demo",
      role: "student",
    },
  });

  let joinCode = generateJoinCode();
  for (let i = 0; i < 3; i++) {
    const exists = await prisma.class.findUnique({ where: { joinCode } });
    if (!exists) break;
    joinCode = generateJoinCode();
  }

  const cls = await prisma.class.create({
    data: {
      name: "Toán 10A — Demo",
      ownerId: teacher.id,
      joinCode,
      members: {
        create: [
          { userId: teacher.id, role: "teacher" },
          { userId: student.id, role: "student" },
        ],
      },
    },
  });

  const assignment = await prisma.assignment.create({
    data: {
      classId: cls.id,
      title: "Bài tập tuần 1 — Đại số",
      description: "Làm bài 1–5 trang 12.",
      deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.submission.create({
    data: {
      assignmentId: assignment.id,
      userId: student.id,
      content: "Em nộp bài tại đây.",
      grade: 8.5,
      comment: "Tốt, cần trình bày rõ hơn.",
    },
  });

  const sessionDate = new Date();
  sessionDate.setUTCHours(0, 0, 0, 0);
  const session = await prisma.attendanceSession.create({
    data: {
      classId: cls.id,
      sessionDate,
      createdById: teacher.id,
    },
  });
  await prisma.attendanceRecord.create({
    data: {
      sessionId: session.id,
      userId: student.id,
      status: "present",
    },
  });

  await prisma.message.create({
    data: {
      classId: cls.id,
      userId: teacher.id,
      content: "Chào lớp, tuần này học chương 1.",
    },
  });

  await prisma.notification.create({
    data: {
      userId: student.id,
      content: "Bạn được thêm vào lớp Toán 10A — Demo",
      type: "class_join",
    },
  });

  console.log("Seed OK. Join code:", joinCode);
  console.log(
    "Demo: teacher@demo.local / student@demo.local — Password123!"
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
