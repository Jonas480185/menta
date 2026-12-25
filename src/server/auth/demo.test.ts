import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetEnvCache } from "@/lib/env";
import { isAppError } from "@/lib/errors";
import { createTestDb } from "@/test/db";
import { session } from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import { createAuth, type Auth } from "./auth";
import { assertNotDemo, isDemoMode } from "./demo";

const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret-123";
const DEMO = { email: "demo@menta.app", password: "menta-demo-2026" };

let db: Db;
let demoAuth: Auth;

vi.mock("./server", () => ({ getAuth: async () => demoAuth }));

function enableDemo(on: boolean) {
  vi.stubEnv("DEMO_MODE", on ? "true" : "false");
  resetEnvCache();
}

beforeAll(async () => {
  db = await createTestDb();
  await createAuth(db, { secret: SECRET, baseURL: ORIGIN }).api.signUpEmail({
    body: { name: "Demo", ...DEMO },
  });
  enableDemo(true);
  demoAuth = createAuth(db, { secret: SECRET, baseURL: ORIGIN });
});

afterEach(() => {
  enableDemo(true);
});

describe("demo guards", () => {
  it("assertNotDemo blocks account changes only in demo mode", () => {
    expect(isDemoMode()).toBe(true);
    try {
      assertNotDemo();
      throw new Error("expected assertNotDemo to throw");
    } catch (err) {
      expect(isAppError(err) && err.code).toBe("FORBIDDEN");
    }
    enableDemo(false);
    expect(() => assertNotDemo()).not.toThrow();
  });

  it("does not list the sessions of other visitors", async () => {
    const signIn = await demoAuth.handler(
      new Request(`${ORIGIN}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify(DEMO),
      }),
    );
    const cookie = signIn.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const res = await demoAuth.handler(
      new Request(`${ORIGIN}/api/auth/list-sessions`, { headers: { cookie } }),
    );
    expect(res.status).toBe(404);
  });

  it("switches off account-changing auth endpoints but keeps sign-in", async () => {
    const post = (path: string, body: unknown) =>
      demoAuth.handler(
        new Request(`${ORIGIN}/api/auth${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: ORIGIN },
          body: JSON.stringify(body),
        }),
      );
    expect(
      (await post("/change-password", { currentPassword: DEMO.password, newPassword: "x".repeat(12) }))
        .status,
    ).toBe(404);
    expect(
      (await post("/sign-up/email", { name: "X", email: "x@example.com", password: "x".repeat(12) })).status,
    ).toBe(404);
    expect((await post("/sign-in/email", DEMO)).status).toBe(200);
  });
});

const BROWSER = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36",
  "sec-fetch-mode": "navigate",
  "sec-fetch-dest": "document",
};

async function visit(query = "", headers: Record<string, string> = BROWSER, method: "GET" | "POST" = "GET") {
  const route = await import("@/app/api/demo/route");
  return route[method](new Request(`${ORIGIN}/api/demo${query}`, { method, headers }));
}

const sessionCount = async () => (await db.select().from(session)).length;

describe("GET /api/demo", () => {
  it("signs a browser in and redirects to a safe next path", async () => {
    const res = await visit("?next=%2Fdiary");
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("Location")!).pathname).toBe("/diary");
    expect(res.headers.getSetCookie().some((c) => c.includes("session_token"))).toBe(true);

    const evil = await visit("?next=%2F%2Fevil.com");
    expect(new URL(evil.headers.get("Location")!).host).toBe("localhost:3000");
    expect(new URL(evil.headers.get("Location")!).pathname).toBe("/today");
  });

  it("issues a session the app accepts", async () => {
    const res = await visit();
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const found = await demoAuth.api.getSession({ headers: new Headers({ cookie }) });
    expect(found?.user.email).toBe(DEMO.email);
  });

  it.each([
    [
      "a crawler",
      {
        ...BROWSER,
        "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      },
    ],
    ["a script or uptime check", { "user-agent": "curl/8.7.1" }],
  ])("creates no session for %s", async (_name, headers) => {
    const before = await sessionCount();
    const res = await visit("", headers);
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(await res.text()).toContain('method="post"');
    expect(await sessionCount()).toBe(before);
  });

  it("stops after one sign-in when the client does not keep cookies", async () => {
    const first = await visit();
    const back = new URL(first.headers.get("Location")!);
    const before = await sessionCount();

    // The proxy sends a request without a session cookie straight back here.
    const again = await visit(`?next=${encodeURIComponent(back.pathname + back.search)}`);
    expect(again.status).toBe(200);
    expect(await again.text()).toContain("Cookies");
    expect(await sessionCount()).toBe(before);
  });

  it("signs in on the start button even without browser fetch metadata", async () => {
    const res = await visit("", { "user-agent": "OldSafari/15" }, "POST");
    expect(res.status).toBe(303);
  });

  it("keeps the passwordless sign-in unreachable over HTTP", async () => {
    const before = await sessionCount();
    const res = await demoAuth.handler(
      new Request(`${ORIGIN}/api/auth/demo-session`, { method: "POST", headers: { Origin: ORIGIN } }),
    );
    expect(res.status).toBe(404);
    expect(await sessionCount()).toBe(before);
  });

  it("does not exist outside demo mode", async () => {
    enableDemo(false);
    expect((await visit()).status).toBe(404);
    expect((await visit("", BROWSER, "POST")).status).toBe(404);
  });
});
