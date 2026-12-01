import { setupStrapi, stopStrapi } from "@strapi-community/dev-utils";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const ORIGIN = "http://localhost:3000";
const SESSION_UID = "plugin::better-auth.session";
const USER_UID = "plugin::better-auth.user";
const ROLE_UID = "plugin::api-permissions.role";
const PERMISSION_UID = "plugin::api-permissions.permission";
const DAY_MS = 24 * 60 * 60 * 1000;

let cookie: string;
let sessionToken: string;
let roleDocumentId: string;

beforeAll(async () => {
  await setupStrapi();

  const signUp = await request(strapi.server.httpServer)
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({
      email: "content-api-session@example.com",
      password: "a-long-enough-password",
      name: "Content API session",
    });
  expect(signUp.status).toBe(200);
  const cookies = signUp.headers["set-cookie"] as unknown as string[];
  cookie = cookies.map((c) => c.split(";")[0]).join("; ");
  sessionToken = signUp.body.token;

  // a role allowed to read /api/tests, so the request ends in 200
  const role = await strapi.documents(ROLE_UID).create({
    data: { name: "Session Refresh Role", type: "session-refresh-role" },
  });
  roleDocumentId = role.documentId;
  await strapi.documents(PERMISSION_UID).create({
    data: { action: "api::test.test.find", role: { set: [roleDocumentId] } },
  });
  const user = await strapi
    .documents(USER_UID)
    .findFirst({ filters: { email: "content-api-session@example.com" } });
  await strapi.documents(USER_UID).update({
    documentId: user.documentId,
    data: { roles: { set: [roleDocumentId] } } as never,
  });
}, 120_000);

afterAll(async () => {
  await stopStrapi();
});

afterEach(() => {
  strapi.config.set("plugin::better-auth.contentApi.refreshSession", true);
});

/** A session last renewed more than `updateAge` (1 day) ago: the next read renews it. */
async function ageSession() {
  const expiresAt = new Date(Date.now() + 2 * DAY_MS);
  await strapi.db
    .query(SESSION_UID)
    .update({ where: { token: sessionToken }, data: { expiresAt } });
  return expiresAt;
}

async function sessionExpiresAt() {
  const session = await strapi.db
    .query(SESSION_UID)
    .findOne({ where: { token: sessionToken } });
  return new Date(session.expiresAt).getTime();
}

describe("content API session resolver — session renewal", () => {
  it("sends the renewed session cookie back on the Content API response", async () => {
    const before = await ageSession();

    const res = await request(strapi.server.httpServer)
      .get("/api/tests")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(await sessionExpiresAt()).toBeGreaterThan(before.getTime());
    const cookies = (res.headers["set-cookie"] ?? []) as unknown as string[];
    expect(cookies.some((c) => c.includes("better-auth.session_token="))).toBe(
      true,
    );
  });

  it("does not renew the session when contentApi.refreshSession is false", async () => {
    strapi.config.set("plugin::better-auth.contentApi.refreshSession", false);
    const before = await ageSession();

    const res = await request(strapi.server.httpServer)
      .get("/api/tests")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(await sessionExpiresAt()).toBe(before.getTime());
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("get-session still renews when contentApi.refreshSession is false", async () => {
    strapi.config.set("plugin::better-auth.contentApi.refreshSession", false);
    const before = await ageSession();

    const res = await request(strapi.server.httpServer)
      .get("/api/auth/get-session")
      .set("Origin", ORIGIN)
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(await sessionExpiresAt()).toBeGreaterThan(before.getTime());
    const cookies = (res.headers["set-cookie"] ?? []) as unknown as string[];
    expect(cookies.some((c) => c.includes("better-auth.session_token="))).toBe(
      true,
    );
  });
});
