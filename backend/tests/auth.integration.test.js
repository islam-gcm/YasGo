const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");
const { app } = require("../src/app");
const { RefreshSession } = require("../src/models/RefreshSession");
const { User } = require("../src/models/User");

let mongoServer;

const accountInput = {
  fullName: "Islam Gacem",
  email: "islam@example.test",
  phone: "+213784243893",
  password: "test2006",
  accountType: "driver",
};

const registerAccount = () =>
  request(app).post("/api/v1/auth/register").send(accountInput);

const loginAccount = (password = accountInput.password) =>
  request(app).post("/api/v1/auth/login").send({
    email: accountInput.email,
    password,
  });

const getCookie = (response) =>
  response.headers["set-cookie"]?.[0]?.split(";")[0];

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), RefreshSession.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe("authentication API", () => {
  it("registers an account without exposing sensitive fields", async () => {
    const response = await registerAccount();

    expect(response.status).toBe(201);
    expect(response.body.data.account).toMatchObject({
      email: accountInput.email,
      role: "driver",
      driverApprovalStatus: "not_submitted",
      isOnline: false,
    });
    expect(response.body.data.account.passwordHash).toBeUndefined();
    expect(response.body.data.accessToken).toBeUndefined();
  });

  it("logs in and authorizes the current-account endpoint", async () => {
    await registerAccount();
    const loginResponse = await loginAccount();

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.accessToken).toEqual(expect.any(String));
    expect(getCookie(loginResponse)).toContain("yasgo_refresh=");
    expect(loginResponse.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(loginResponse.headers["set-cookie"][0]).toContain("SameSite=Lax");
    expect(loginResponse.headers["set-cookie"][0]).toContain(
      "Path=/api/v1/auth",
    );

    const meResponse = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`);

    expect(meResponse.status).toBe(200);
    expect(meResponse.body.data.account.email).toBe(accountInput.email);
  });

  it("rotates a refresh token and revokes the session when an old token is reused", async () => {
    await registerAccount();
    const loginResponse = await loginAccount();
    const originalCookie = getCookie(loginResponse);

    const refreshResponse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", originalCookie);

    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body.data.accessToken).toEqual(expect.any(String));
    const rotatedCookie = getCookie(refreshResponse);
    expect(rotatedCookie).not.toBe(originalCookie);

    const reuseResponse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", originalCookie);

    expect(reuseResponse.status).toBe(401);
    expect(reuseResponse.body.error.code).toBe("REFRESH_TOKEN_REUSED");

    const compromisedSessionResponse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rotatedCookie);

    expect(compromisedSessionResponse.status).toBe(401);
    expect(
      await RefreshSession.countDocuments({ revokedAt: { $ne: null } }),
    ).toBe(1);
  });

  it("changes the password and immediately invalidates existing access and refresh tokens", async () => {
    await registerAccount();
    const loginResponse = await loginAccount();
    const accessToken = loginResponse.body.data.accessToken;
    const refreshCookie = getCookie(loginResponse);

    const changeResponse = await request(app)
      .patch("/api/v1/auth/me/password")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        currentPassword: accountInput.password,
        newPassword: "new-password-2006",
      });

    expect(changeResponse.status).toBe(204);

    const oldAccessResponse = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(oldAccessResponse.status).toBe(401);
    expect(oldAccessResponse.body.error.code).toBe("SESSION_INVALIDATED");

    const oldRefreshResponse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookie);
    expect(oldRefreshResponse.status).toBe(401);

    expect((await loginAccount()).status).toBe(401);
    expect((await loginAccount("new-password-2006")).status).toBe(200);
  });

  it("rejects unsupported registration roles and invalid Algerian phone numbers", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...accountInput, accountType: "admin", phone: "0555000111" });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "phone" }),
        expect.objectContaining({ field: "accountType" }),
      ]),
    );
  });

  it("returns safe field-specific errors for duplicate accounts and login", async () => {
    await registerAccount();

    const duplicate = await registerAccount();
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.details).toEqual(
      expect.arrayContaining([
        { field: "email", message: "This email is already registered." },
        { field: "phone", message: "This mobile number is already registered." },
      ]),
    );

    const login = await loginAccount("wrong-password");
    expect(login.status).toBe(401);
    expect(login.body.error.details).toEqual([
      { field: "password", message: "Email or password is incorrect." },
    ]);
  });

  it("does not allow an account to attach an arbitrary avatar file", async () => {
    await registerAccount();
    const loginResponse = await loginAccount();

    const response = await request(app)
      .patch("/api/v1/auth/me")
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .send({ avatarFileId: new mongoose.Types.ObjectId().toString() });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_AVATAR_FILE");
  });

  it("uses the same forgot-password response for an unknown email", async () => {
    const response = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({
        email: "unknown@example.test",
      });

    expect(response.status).toBe(202);
    expect(response.body.message).toBe(
      "If the account exists, password-reset instructions will be sent.",
    );
  });
});
