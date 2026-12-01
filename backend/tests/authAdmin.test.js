import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import authAdmin from "../middleware/authAdmin.js";
import authDoctor from "../middleware/authDoctor.js";
import authUser from "../middleware/authUser.js";
import adminRouter from "../routes/adminRoute.js";

const withServer = async (app, callback) => {
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const { port } = server.address();
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
};

test("recover-slot-operations rejects a request without an admin token", async () => {
  const app = express();
  app.use("/api/admin", adminRouter);

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/admin/recover-slot-operations`, { method: "POST" });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).success, false);
  });
});

test("authAdmin accepts a valid token in an isolated test-only route", async () => {
  const original = {
    jwt: process.env.JWT_SECRET,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  };
  process.env.JWT_SECRET = "isolated-auth-test-secret-not-for-production";
  process.env.ADMIN_EMAIL = "admin@example.test";
  process.env.ADMIN_PASSWORD = "test-only-password";

  try {
    const app = express();
    app.post("/api/admin/recover-slot-operations", authAdmin, (_req, res) => res.json({ reachedProtectedHandler: true }));
    const token = jwt.sign({ role: "admin", sub: process.env.ADMIN_EMAIL }, process.env.JWT_SECRET, { expiresIn: "8h" });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/recover-slot-operations`, {
        method: "POST",
        headers: { atoken: token },
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { reachedProtectedHandler: true });
    });
  } finally {
    for (const [name, value] of Object.entries({ JWT_SECRET: original.jwt, ADMIN_EMAIL: original.email, ADMIN_PASSWORD: original.password })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("admin login returns a short-lived token without embedding the password", async () => {
  const original = {
    jwt: process.env.JWT_SECRET,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  };
  process.env.JWT_SECRET = "isolated-login-test-secret-not-for-production";
  process.env.ADMIN_EMAIL = "login-admin@example.test";
  process.env.ADMIN_PASSWORD = "test-only-login-password";

  try {
    const app = express();
    app.use(express.json());
    app.use("/api/admin", adminRouter);

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
      });
      const result = await response.json();
      assert.equal(response.status, 200);
      assert.equal(result.success, true);
      const payload = jwt.verify(result.token, process.env.JWT_SECRET);
      assert.equal(payload.role, "admin");
      assert.equal(payload.sub, process.env.ADMIN_EMAIL);
      assert.equal(JSON.stringify(payload).includes(process.env.ADMIN_PASSWORD), false);
      assert.ok(payload.exp > payload.iat);
    });
  } finally {
    for (const [name, value] of Object.entries({ JWT_SECRET: original.jwt, ADMIN_EMAIL: original.email, ADMIN_PASSWORD: original.password })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("user and doctor auth middleware support GET requests without a parsed body", async () => {
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "isolated-identity-test-secret-not-for-production";
  try {
    const app = express();
    app.use(express.json());
    app.get("/user", authUser, (req, res) => res.json({ userId: req.body.userId }));
    app.post("/appointments", authUser, (req, res) => res.json({ userId: req.body.userId }));
    app.get("/doctor", authDoctor, (req, res) => res.json({ docId: req.body.docId }));
    const userToken = jwt.sign({ id: "test-patient-id", role: "patient" }, process.env.JWT_SECRET, { expiresIn: "8h" });
    const doctorToken = jwt.sign({ id: "test-doctor-id", role: "doctor" }, process.env.JWT_SECRET, { expiresIn: "8h" });

    await withServer(app, async (baseUrl) => {
      const userResponse = await fetch(`${baseUrl}/user`, { headers: { token: userToken } });
      assert.equal(userResponse.status, 200);
      assert.deepEqual(await userResponse.json(), { userId: "test-patient-id" });

      const spoofedAppointmentsResponse = await fetch(`${baseUrl}/appointments`, {
        method: "POST",
        headers: { "content-type": "application/json", token: userToken },
        body: JSON.stringify({ userId: "another-patient-id" }),
      });
      assert.equal(spoofedAppointmentsResponse.status, 200);
      assert.deepEqual(await spoofedAppointmentsResponse.json(), { userId: "test-patient-id" });

      const doctorResponse = await fetch(`${baseUrl}/doctor`, { headers: { dtoken: doctorToken } });
      assert.equal(doctorResponse.status, 200);
      assert.deepEqual(await doctorResponse.json(), { docId: "test-doctor-id" });

      const userAsDoctor = await fetch(`${baseUrl}/doctor`, { headers: { dtoken: userToken } });
      assert.equal(userAsDoctor.status, 401);
      const doctorAsUser = await fetch(`${baseUrl}/user`, { headers: { token: doctorToken } });
      assert.equal(doctorAsUser.status, 401);
    });
  } finally {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
