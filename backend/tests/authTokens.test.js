import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import userModel from "../models/userModel.js";
import doctorModel from "../models/doctorModel.js";
import { loginUser, registerUser } from "../controllers/userController.js";
import { loginDoctor } from "../controllers/doctorController.js";
import authUser from "../middleware/authUser.js";
import authDoctor from "../middleware/authDoctor.js";
import authAdmin from "../middleware/authAdmin.js";

const withServer = async (app, callback) => {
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

const postCredentials = (baseUrl, path, credentials) => fetch(`${baseUrl}${path}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(credentials),
});

test("patient registration, patient login, and doctor login issue 8-hour tokens with existing claims", async () => {
  const original = {
    jwt: process.env.JWT_SECRET,
    userFindOne: userModel.findOne,
    userSave: userModel.prototype.save,
    doctorFindOne: doctorModel.findOne,
  };
  const secret = "isolated-patient-doctor-token-test-secret";
  const password = "test-only-password";
  const passwordHash = await bcrypt.hash(password, 4);
  process.env.JWT_SECRET = secret;
  userModel.findOne = async () => ({ _id: "patient-login-id", password: passwordHash });
  userModel.prototype.save = async function saveForTokenTest() { return this; };
  doctorModel.findOne = async () => ({ _id: "doctor-login-id", password: passwordHash });

  try {
    const app = express();
    app.use(express.json());
    app.post("/api/user/register", registerUser);
    app.post("/api/user/login", loginUser);
    app.post("/api/doctor/login", loginDoctor);

    await withServer(app, async (baseUrl) => {
      const registrationResponse = await postCredentials(baseUrl, "/api/user/register", {
        name: "Test Patient",
        email: "new-patient@example.test",
        password,
      });
      const registration = await registrationResponse.json();
      assert.equal(registration.success, true);

      const patientLoginResponse = await postCredentials(baseUrl, "/api/user/login", {
        email: "patient@example.test",
        password,
      });
      const patientLogin = await patientLoginResponse.json();
      assert.equal(patientLogin.success, true);

      const doctorLoginResponse = await postCredentials(baseUrl, "/api/doctor/login", {
        email: "doctor@example.test",
        password,
      });
      const doctorLogin = await doctorLoginResponse.json();
      assert.equal(doctorLogin.success, true);

      const issuedTokens = [
        { token: registration.token, role: "patient" },
        { token: patientLogin.token, role: "patient", id: "patient-login-id" },
        { token: doctorLogin.token, role: "doctor", id: "doctor-login-id" },
      ];
      for (const issued of issuedTokens) {
        const payload = jwt.verify(issued.token, secret);
        assert.equal(payload.role, issued.role);
        if (issued.id) assert.equal(payload.id, issued.id);
        assert.equal(payload.exp - payload.iat, 8 * 60 * 60);
      }
    });
  } finally {
    process.env.JWT_SECRET = original.jwt;
    userModel.findOne = original.userFindOne;
    userModel.prototype.save = original.userSave;
    doctorModel.findOne = original.doctorFindOne;
  }
});

test("patient, doctor, and admin middleware accept valid tokens and reject invalid or expired tokens", async () => {
  const original = {
    jwt: process.env.JWT_SECRET,
    adminEmail: process.env.ADMIN_EMAIL,
  };
  const secret = "isolated-auth-middleware-test-secret";
  const adminEmail = "test-admin@example.test";
  process.env.JWT_SECRET = secret;
  process.env.ADMIN_EMAIL = adminEmail;

  try {
    const roles = [
      {
        path: "/patient",
        header: "token",
        middleware: authUser,
        claims: { id: "patient-id", role: "patient" },
        responseKey: "userId",
      },
      {
        path: "/doctor",
        header: "dtoken",
        middleware: authDoctor,
        claims: { id: "doctor-id", role: "doctor" },
        responseKey: "docId",
      },
      {
        path: "/admin",
        header: "atoken",
        middleware: authAdmin,
        claims: { role: "admin", sub: adminEmail },
        responseKey: null,
      },
    ];
    const app = express();
    for (const role of roles) {
      app.get(role.path, role.middleware, (req, res) => res.json({
        success: true,
        ...(role.responseKey ? { [role.responseKey]: req.body[role.responseKey] } : {}),
      }));
    }

    await withServer(app, async (baseUrl) => {
      for (const role of roles) {
        const validToken = jwt.sign(role.claims, secret, { expiresIn: "8h" });
        const invalidToken = "not-a-valid-jwt";
        const expiredToken = jwt.sign(role.claims, secret, { expiresIn: -1 });

        const validResponse = await fetch(`${baseUrl}${role.path}`, {
          headers: { [role.header]: validToken },
        });
        assert.equal(validResponse.status, 200, `${role.path} should accept a valid token`);

        for (const token of [invalidToken, expiredToken]) {
          const response = await fetch(`${baseUrl}${role.path}`, {
            headers: { [role.header]: token },
          });
          assert.equal(response.status, 401, `${role.path} should reject invalid and expired tokens`);
        }

        if (role.path !== "/admin") {
          const tokenWithoutExpiration = jwt.sign(role.claims, secret);
          const response = await fetch(`${baseUrl}${role.path}`, {
            headers: { [role.header]: tokenWithoutExpiration },
          });
          assert.equal(response.status, 401, `${role.path} should reject tokens without exp`);
        }
      }
    });
  } finally {
    if (original.jwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original.jwt;
    if (original.adminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = original.adminEmail;
  }
});
