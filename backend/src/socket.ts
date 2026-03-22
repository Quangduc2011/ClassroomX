import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { verifyAccessToken } from "./utils/jwt.js";
import { env } from "./config/env.js";

let io: Server | null = null;

export function initSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin.split(",").map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.query?.token as string | undefined);
      if (!token) {
        next(new Error("Unauthorized"));
        return;
      }
      const user = verifyAccessToken(token);
      socket.data.userId = user.sub;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    socket.join(`user:${userId}`);

    socket.on("class:join", (classId: string) => {
      if (typeof classId === "string") socket.join(`class:${classId}`);
    });

    socket.on("class:leave", (classId: string) => {
      if (typeof classId === "string") socket.leave(`class:${classId}`);
    });
  });

  return io;
}

export function getIo(): Server | null {
  return io;
}

export function emitToClass(classId: string, event: string, payload: unknown): void {
  io?.to(`class:${classId}`).emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}
