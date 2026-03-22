import { Router } from "express";
import { z } from "zod";
import multer from "multer";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { uploadBuffer } from "../utils/cloudinary.js";
import { isCloudinaryConfigured } from "../config/env.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Only image files allowed"));
      return;
    }
    cb(null, true);
  },
});

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
});

router.patch(
  "/me",
  requireAuth,
  validateBody(updateProfileSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { displayName } = req.body;
      const user = await prisma.user.update({
        where: { id: req.user!.sub },
        data: {
          ...(displayName !== undefined ? { displayName } : {}),
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          avatarUrl: true,
        },
      });
      res.json(user);
    } catch (e) {
      next(e);
    }
  }
);

router.post(
  "/me/avatar",
  requireAuth,
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  async (req: AuthedRequest, res, next) => {
    try {
      if (!isCloudinaryConfigured()) {
        res.status(503).json({
          error: "File upload not configured (Cloudinary)",
        });
        return;
      }
      const file = req.file;
      if (!file?.buffer) {
        res.status(400).json({ error: "No file" });
        return;
      }
      const { url } = await uploadBuffer(file.buffer, "classroomx/avatars", "image");
      const user = await prisma.user.update({
        where: { id: req.user!.sub },
        data: { avatarUrl: url },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          avatarUrl: true,
        },
      });
      res.json(user);
    } catch (e) {
      next(e);
    }
  }
);

export default router;
