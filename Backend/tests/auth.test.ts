import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { promptForInitialAdmins, provisionInitialAdmins } from "../scripts/create-admins.js";
import { app } from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/database/connection.js";
import { createLoginRateLimiter } from "../src/middlewares/rateLimit.js";
import { Admin } from "../src/models/Admin.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { Session } from "../src/models/Session.js";

const ADMIN_ONE = { adminName: "QSM Admin One", password: "Str0ng!PasswordOne" };
const ADMIN_TWO = { adminName: "QSM Admin Two", password: "Str0ng!PasswordTwo" };

let mongo: MongoMemoryServer;
let mongoDbPath: string;

type Agent = ReturnType<typeof request.agent>;

async function csrfToken(agent: Agent): Promise<string> {
  const response = await agent.get("/api/v1/auth/csrf").expect(200);
  return response.body.data.csrfToken as string;
}

async function login(
  agent: Agent,
  adminName: string,
  password: string,
): Promise<request.Response> {
  const token = await csrfToken(agent);
  return agent
    .post("/api/v1/auth/login")
    .set("x-csrf-token", token)
    .send({ adminName, password });
}

beforeAll(async () => {
  // Keep the test database inside node_modules (git-ignored) instead of the
  // system temp folder, which can be too small for MongoDB on some machines.
  mongoDbPath = mkdtempSync(join(process.cwd(), "node_modules", ".tmp-mongo-"));
  mongo = await MongoMemoryServer.create({ instance: { dbPath: mongoDbPath } });
  await connectDatabase(mongo.getUri());
  await Promise.all([Admin.createIndexes(), Session.createIndexes(), AuditLog.createIndexes()]);
});

afterAll(async () => {
  await disconnectDatabase();
  await mongo.stop();
  rmSync(mongoDbPath, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all([Admin.deleteMany({}), Session.deleteMany({}), AuditLog.deleteMany({})]);
});

describe("health and routing", () => {
  it("returns health without sensitive details", async () => {
    const response = await request(app).get("/api/v1/health").expect(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("ok");
    expect(response.body.data.database).toBe("connected");
    expect(JSON.stringify(response.body)).not.toContain("mongodb");
  });

  it("returns a consistent 404 body", async () => {
    const response = await request(app).get("/api/v1/does-not-exist").expect(404);
    expect(response.body).toMatchObject({ success: false, code: "NOT_FOUND" });
  });

  it("allows configured CORS origins and rejects others", async () => {
    const allowed = await request(app)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:5173")
      .expect(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const blocked = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://evil.example.com");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("initial admin provisioning", () => {
  it("creates exactly two admins with hashed passwords", async () => {
    const result = await provisionInitialAdmins([ADMIN_ONE, ADMIN_TWO]);
    expect(result.created).toHaveLength(2);
    expect(await Admin.countDocuments()).toBe(2);

    const stored = await Admin.findOne({ normalizedAdminName: "qsm admin one" })
      .select("+passwordHash")
      .lean();
    expect(stored?.passwordHash).toBeTruthy();
    expect(stored?.passwordHash).not.toContain(ADMIN_ONE.password);
    expect(stored?.role).toBe("SUPER_ADMIN");
  });

  it("is safe to rerun and never overwrites existing credentials", async () => {
    await provisionInitialAdmins([ADMIN_ONE, ADMIN_TWO]);
    const rerun = await provisionInitialAdmins([
      { adminName: ADMIN_ONE.adminName, password: "Different!Password1" },
      { adminName: ADMIN_TWO.adminName, password: "Different!Password2" },
    ]);
    expect(rerun.created).toHaveLength(0);
    expect(rerun.alreadyExisted).toHaveLength(2);
    expect(await Admin.countDocuments()).toBe(2);

    const agent = request.agent(app);
    await login(agent, ADMIN_ONE.adminName, ADMIN_ONE.password).then((res) =>
      expect(res.status).toBe(200),
    );
  });

  it("rejects duplicate admin names and weak passwords", async () => {
    await expect(provisionInitialAdmins([ADMIN_ONE, ADMIN_ONE])).rejects.toThrow(
      /different admin names/,
    );
    await expect(
      provisionInitialAdmins([{ adminName: "Admin A", password: "weak" }, ADMIN_TWO]),
    ).rejects.toThrow(/password policy/);
  });

  it("refuses further setup once two different admins exist", async () => {
    await provisionInitialAdmins([ADMIN_ONE, ADMIN_TWO]);
    await expect(
      provisionInitialAdmins([
        { adminName: "Third Admin", password: "Str0ng!PasswordThree" },
        { adminName: "Fourth Admin", password: "Str0ng!PasswordFour" },
      ]),
    ).rejects.toThrow(/already complete/);
  });
});

describe("admin authentication", () => {
  beforeEach(async () => {
    await provisionInitialAdmins([ADMIN_ONE, ADMIN_TWO]);
  });

  it("logs in with admin name and password and sets an HTTP-only cookie", async () => {
    const agent = request.agent(app);
    const response = await login(agent, ADMIN_ONE.adminName, ADMIN_ONE.password);
    expect(response.status).toBe(200);
    expect(response.body.data.admin).toMatchObject({
      adminName: ADMIN_ONE.adminName,
      role: "SUPER_ADMIN",
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");

    const cookies = response.headers["set-cookie"] as unknown as string[];
    const sessionCookie = cookies.find((cookie) => cookie.startsWith("qsm_session="));
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("SameSite=Lax");

    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.data.admin.adminName).toBe(ADMIN_ONE.adminName);
  });

  it("each administrator sees their own identity", async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_TWO.adminName, ADMIN_TWO.password);
    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.data.admin.adminName).toBe(ADMIN_TWO.adminName);
  });

  it("rejects invalid name and invalid password with the same generic error", async () => {
    const unknown = await login(request.agent(app), "No Such Admin", ADMIN_ONE.password);
    const wrongPassword = await login(request.agent(app), ADMIN_ONE.adminName, "Wrong!Password1");

    for (const response of [unknown, wrongPassword]) {
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        success: false,
        code: "INVALID_CREDENTIALS",
        message: "Invalid admin name or password",
      });
    }
  });

  it("validates missing credentials and rejects unexpected fields", async () => {
    const agent = request.agent(app);
    const token = await csrfToken(agent);

    const missing = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", token)
      .send({ adminName: ADMIN_ONE.adminName });
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe("VALIDATION_ERROR");

    const massAssignment = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", token)
      .send({ ...ADMIN_ONE, role: "SUPER_ADMIN", isActive: true });
    expect(massAssignment.status).toBe(400);
  });

  it("rejects malformed JSON safely", async () => {
    const agent = request.agent(app);
    const token = await csrfToken(agent);
    const response = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", token)
      .set("Content-Type", "application/json")
      .send("{not-json");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("BAD_REQUEST");
  });

  it("requires a CSRF token for login", async () => {
    const response = await request(app).post("/api/v1/auth/login").send(ADMIN_ONE);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("CSRF_VALIDATION_FAILED");
  });

  it("protects authenticated endpoints and invalidates the session on logout", async () => {
    await request(app).get("/api/v1/auth/me").expect(401);

    const agent = request.agent(app);
    await login(agent, ADMIN_ONE.adminName, ADMIN_ONE.password);
    await agent.get("/api/v1/auth/me").expect(200);

    const token = await csrfToken(agent);
    await agent.post("/api/v1/auth/logout").set("x-csrf-token", token).expect(200);
    await agent.get("/api/v1/auth/me").expect(401);

    const events = await AuditLog.find({}).select("event").lean();
    expect(events.map((entry) => entry.event)).toContain("LOGOUT");
    expect(events.map((entry) => entry.event)).toContain("LOGIN_SUCCESS");
  });

  it("locks the account after repeated failed attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await login(request.agent(app), ADMIN_ONE.adminName, "Wrong!Password1");
      expect(response.status).toBe(401);
    }

    const locked = await login(request.agent(app), ADMIN_ONE.adminName, ADMIN_ONE.password);
    expect(locked.status).toBe(401);
    expect(locked.body.code).toBe("INVALID_CREDENTIALS");

    const admin = await Admin.findOne({ normalizedAdminName: "qsm admin one" }).lean();
    expect(admin?.lockedUntil).toBeTruthy();
    expect(new Date(admin?.lockedUntil as Date).getTime()).toBeGreaterThan(Date.now());

    const lockEvents = await AuditLog.countDocuments({ event: "ACCOUNT_LOCKED" });
    expect(lockEvents).toBe(1);
    const failedEvents = await AuditLog.countDocuments({ event: "LOGIN_FAILED" });
    expect(failedEvents).toBeGreaterThanOrEqual(5);
  });

  it("changes the password, revokes sessions, and rejects the old password", async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_ONE.adminName, ADMIN_ONE.password);

    let token = await csrfToken(agent);
    const wrongCurrent = await agent
      .post("/api/v1/auth/change-password")
      .set("x-csrf-token", token)
      .send({ currentPassword: "Wrong!Password1", newPassword: "NewStr0ng!Password" });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.code).toBe("INVALID_CURRENT_PASSWORD");

    token = await csrfToken(agent);
    await agent
      .post("/api/v1/auth/change-password")
      .set("x-csrf-token", token)
      .send({ currentPassword: ADMIN_ONE.password, newPassword: "NewStr0ng!Password" })
      .expect(200);

    await agent.get("/api/v1/auth/me").expect(401);

    const oldPassword = await login(request.agent(app), ADMIN_ONE.adminName, ADMIN_ONE.password);
    expect(oldPassword.status).toBe(401);

    const newPassword = await login(
      request.agent(app),
      ADMIN_ONE.adminName,
      "NewStr0ng!Password",
    );
    expect(newPassword.status).toBe(200);

    expect(await AuditLog.countDocuments({ event: "PASSWORD_CHANGED" })).toBe(1);
  });

  it("rate limits repeated login attempts", async () => {
    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.post("/login", createLoginRateLimiter(2), (_req, res) => {
      res.status(401).json({ success: false });
    });

    await request(limitedApp).post("/login").send({}).expect(401);
    await request(limitedApp).post("/login").send({}).expect(401);
    const limited = await request(limitedApp).post("/login").send({});
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
  });

  it("keeps the database connection usable", () => {
    expect(mongoose.connection.readyState).toBe(1);
  });
});

describe("interactive admin prompts", () => {
  it("collects both admins, re-prompting on weak passwords, mismatches, and duplicate names", async () => {
    const visibleAnswers = ["QSM Admin One", "QSM Admin One", "QSM Admin Two"];
    const hiddenAnswers = [
      "weak",
      ADMIN_ONE.password,
      "Mismatch!Password1",
      ADMIN_ONE.password,
      ADMIN_ONE.password,
      ADMIN_TWO.password,
      ADMIN_TWO.password,
    ];
    const printed: string[] = [];

    const inputs = await promptForInitialAdmins({
      askVisible: async () => visibleAnswers.shift() as string,
      askHidden: async () => hiddenAnswers.shift() as string,
      print: (message) => printed.push(message),
    });

    expect(inputs).toEqual([ADMIN_ONE, ADMIN_TWO]);
    expect(printed.join("\n")).toMatch(/at least 12 characters/);
    expect(printed.join("\n")).toMatch(/do not match/);
    expect(printed.join("\n")).toMatch(/different names/);
  });
});
