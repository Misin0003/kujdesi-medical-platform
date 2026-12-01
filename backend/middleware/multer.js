import multer from "multer";
import { randomUUID } from "node:crypto";
import { open, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const maxImageSizeBytes = 5 * 1024 * 1024;

const supportedImageTypes = {
  "image/jpeg": { extension: "jpg", acceptedExtensions: [".jpg", ".jpeg"] },
  "image/png": { extension: "png", acceptedExtensions: [".png"] },
  "image/gif": { extension: "gif", acceptedExtensions: [".gif"] },
  "image/webp": { extension: "webp", acceptedExtensions: [".webp"] },
};

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, tmpdir()),
  filename: (_req, file, callback) => {
    const imageType = supportedImageTypes[file.mimetype];
    callback(null, `${randomUUID()}.${imageType.extension}`);
  },
});

const multerUpload = multer({
  storage,
  limits: { fileSize: maxImageSizeBytes, files: 1 },
  fileFilter: (_req, file, callback) => {
    const imageType = supportedImageTypes[file.mimetype];
    const extension = extname(file.originalname).toLowerCase();
    if (!imageType || !imageType.acceptedExtensions.includes(extension)) {
      const error = new Error("Unsupported image type.");
      error.code = "UNSUPPORTED_IMAGE_TYPE";
      return callback(error);
    }
    callback(null, true);
  },
});

const readImageMimeType = async (filePath) => {
  const fileHandle = await open(filePath, "r");
  const header = Buffer.alloc(12);
  let bytesRead;
  try {
    ({ bytesRead } = await fileHandle.read(header, 0, header.length, 0));
  } finally {
    await fileHandle.close();
  }

  if (bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytesRead >= 6 && ["GIF87a", "GIF89a"].includes(header.toString("ascii", 0, 6))) {
    return "image/gif";
  }
  if (bytesRead >= 12 && header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
};

const removeTemporaryFile = async (filePath) => {
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Temporary image cleanup failed.");
    }
  }
};

export const withUploadCleanup = (handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    next(error);
  } finally {
    if (req.cleanupUploadedFile) {
      await req.cleanupUploadedFile();
    }
  }
};

const upload = {
  single(fieldName) {
    const parseSingleFile = multerUpload.single(fieldName);
    return (req, res, next) => {
      parseSingleFile(req, res, async (error) => {
        if (error) {
          if (error instanceof multer.MulterError || error.code === "UNSUPPORTED_IMAGE_TYPE") {
            const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
            const message = error.code === "LIMIT_FILE_SIZE"
              ? "Image must be 5 MB or smaller."
              : "Only JPEG, PNG, GIF, and WebP images are allowed.";
            return res.status(status).json({ success: false, message });
          }
          return next(error);
        }

        if (!req.file) return next();

        try {
          const detectedMimeType = await readImageMimeType(req.file.path);
          if (!detectedMimeType || detectedMimeType !== req.file.mimetype) {
            await removeTemporaryFile(req.file.path);
            return res.status(400).json({
              success: false,
              message: "The uploaded file is not a supported image.",
            });
          }

          let cleanupPromise;
          req.cleanupUploadedFile = () => {
            cleanupPromise ||= removeTemporaryFile(req.file.path);
            return cleanupPromise;
          };
          next();
        } catch (validationError) {
          await removeTemporaryFile(req.file.path);
          next(validationError);
        }
      });
    };
  },
};

export default upload;
