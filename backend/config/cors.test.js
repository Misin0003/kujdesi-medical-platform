import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { createCorsOptions } from "./cors.js";

const withCorsServer = async (origins, callback) => {
  const app = express();
  app.use(cors(createCorsOptions(origins)));
  app.get("/api/data", (_req, res) => res.json({ success: true }));
  app.post("/api/data", (_req, res) => res.json({ success: true }));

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

test("HTTP CORS reflects a configured production origin without wildcard or cookie credentials", async () => {
  await withCorsServer("https://patient.example,https://admin.example", async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, {
      headers: { Origin: "https://patient.example" },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://patient.example");
    assert.notEqual(response.headers.get("access-control-allow-origin"), "*");
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
    assert.deepEqual(await response.json(), { success: true });
  });
});

test("HTTP CORS omits allow-origin for an origin outside the allowlist", async () => {
  await withCorsServer("http://localhost:5173", async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, {
      headers: { Origin: "https://unlisted.example" },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });
});

test("HTTP CORS answers allowed OPTIONS preflight with the requested method and headers", async () => {
  await withCorsServer("http://localhost:5173", async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,token",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.match(response.headers.get("access-control-allow-methods"), /POST/);
    assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
    assert.match(response.headers.get("access-control-allow-headers"), /token/i);
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
  });
});

test("HTTP CORS does not authorize an unlisted preflight origin", async () => {
  await withCorsServer("http://localhost:5173", async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://unlisted.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,token",
      },
    });
    assert.notEqual(response.headers.get("access-control-allow-origin"), "https://unlisted.example");
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });
});

test("local frontend and admin development origins are the default allowlist", async () => {
  const options = createCorsOptions("");
  const allowed = (origin) => new Promise((resolve, reject) => {
    options.origin(origin, (error, result) => error ? reject(error) : resolve(result));
  });

  for (const origin of [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
  ]) {
    assert.equal(await allowed(origin), true);
  }
});
