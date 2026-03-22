import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { uploadBuffer } from "../utils/cloudinary.js";
import { isCloudinaryConfigured } from "../config/env.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const querySchema = z.object({
  folder: z.enum(["submissions", "chat", "assignments"]).default("chat"),
});

router.post(
  "/",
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
          error: "Cloudinary not configured; cannot upload files.",
        });
        return;
      }
      const parsed = querySchema.safeParse(req.query);
      const folder = parsed.success ? parsed.data.folder : "chat";
      const file = req.file;
      if (!file?.buffer) {
        res.status(400).json({ error: "No file" });
        return;
      }
      const isImage = file.mimetype.startsWith("image/");
      const resourceType = isImage ? "image" : "raw";
      const path = `classroomx/${folder}`;
      const { url } = await uploadBuffer(file.buffer, path, resourceType);
      res.json({ url, mimeType: file.mimetype, size: file.size });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
