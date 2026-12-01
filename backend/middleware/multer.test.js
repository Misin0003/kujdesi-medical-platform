import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { access, readFile } from "node:fs/promises";
import upload, { withUploadCleanup } from "./multer.js";

const withUploadServer = async (callback, handler = async (req, res) => {
  res.json({
    success: true,
    filename: req.file.filename,
    path: req.file.path,
  });
}) => {
  const app = express();
  app.post("/upload", upload.single("image"), withUploadCleanup(handler));
  app.use((error, _req, res, _next) => {
    res.status(500).json({ success: false, message: "Upload processing failed." });
  });

  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    await callback(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
};

const postImage = async (baseUrl, { bytes, type, filename }, signal) => {
  const form = new FormData();
  form.append("image", new Blob([bytes], { type }), filename);
  return fetch(`${baseUrl}/upload`, { method: "POST", body: form, signal });
};

const waitForFileRemoval = async (filePath) => {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await access(filePath);
      await new Promise((resolve) => setTimeout(resolve, 10));
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
  }
  assert.fail("Temporary upload file was not removed.");
};

test("accepts supported image content, generates a safe filename, and removes the temp file", async () => {
  const completePng = await readFile(new URL("../../frontend/src/assets/upload_icon.png", import.meta.url));

  await withUploadServer(async (baseUrl) => {
    const response = await postImage(baseUrl, {
      bytes: completePng,
      type: "image/png",
      filename: "../../patient-photo.png",
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.match(result.filename, /^[0-9a-f-]{36}\.png$/i);
    await waitForFileRemoval(result.path);
  });
});

test("keeps the temporary file available after client disconnect until upload processing finishes", async () => {
  let resolveHandlerStarted;
  let resolveAllowUploadToFinish;
  let resolveUploadFinished;
  const handlerStarted = new Promise((resolve) => { resolveHandlerStarted = resolve; });
  const allowUploadToFinish = new Promise((resolve) => { resolveAllowUploadToFinish = resolve; });
  const uploadFinished = new Promise((resolve) => { resolveUploadFinished = resolve; });
  const completePng = await readFile(new URL("../../frontend/src/assets/upload_icon.png", import.meta.url));
  const handler = async (req, res) => {
    resolveHandlerStarted(req.file.path);
    await allowUploadToFinish;
    await readFile(req.file.path);
    resolveUploadFinished();
    if (!res.destroyed) res.json({ success: true });
  };

  await withUploadServer(async (baseUrl) => {
    const controller = new AbortController();
    const request = postImage(baseUrl, {
      bytes: completePng,
      type: "image/png",
      filename: "profile.png",
    }, controller.signal);
    const tempPath = await handlerStarted;

    controller.abort();
    await assert.rejects(request);
    await access(tempPath);

    resolveAllowUploadToFinish();
    await uploadFinished;
    await waitForFileRemoval(tempPath);
  }, handler);
});

test("removes the temporary file when downstream image processing fails", async () => {
  const completePng = await readFile(new URL("../../frontend/src/assets/upload_icon.png", import.meta.url));
  let tempPath;
  const handler = async (req) => {
    tempPath = req.file.path;
    throw new Error("simulated image service failure");
  };

  await withUploadServer(async (baseUrl) => {
    const response = await postImage(baseUrl, {
      bytes: completePng,
      type: "image/png",
      filename: "profile.png",
    });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "Upload processing failed.",
    });
    await waitForFileRemoval(tempPath);
  }, handler);
});

test("rejects unsupported MIME types and content that does not match its declared image type", async () => {
  await withUploadServer(async (baseUrl) => {
    const unsupported = await postImage(baseUrl, {
      bytes: Buffer.from("not an image"),
      type: "text/plain",
      filename: "notes.txt",
    });
    assert.equal(unsupported.status, 400);

    const spoofedImage = await postImage(baseUrl, {
      bytes: Buffer.from("not an image"),
      type: "image/png",
      filename: "photo.png",
    });
    assert.equal(spoofedImage.status, 400);
    assert.match((await spoofedImage.json()).message, /not a supported image/i);
  });
});

test("rejects image uploads larger than 5 MB", async () => {
  await withUploadServer(async (baseUrl) => {
    const response = await postImage(baseUrl, {
      bytes: Buffer.alloc(5 * 1024 * 1024 + 1, 0),
      type: "image/png",
      filename: "large.png",
    });
    assert.equal(response.status, 413);
    assert.match((await response.json()).message, /5 MB or smaller/);
  });
});
