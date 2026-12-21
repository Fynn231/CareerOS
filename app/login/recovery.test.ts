// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { appOrigin, sandboxOrigin } from "@/lib/supabase/sandbox.mjs";
import { GET } from "../auth/callback/route";
import { requestReset, finishReset } from "./recovery";

const jar = new Map<string, string>();
const user = { id: "river", email: "river@example.test", email_confirmed_at: "2026-01-01", is_anonymous: false };
const input = () => {
  const form = new FormData();
  form.set("email", user.email);
  form.set("password", "fictional-password");
  form.set("confirmPassword", "fictional-password");
  return form;
};
let origin = appOrigin;
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin, host: new URL(appOrigin).host }),
  cookies: async () => ({
    get: (name: string) => ({ value: jar.get(name) }),
    set: (name: string, value: string, options: { maxAge: number }) => {
      if (options.maxAge) jar.set(name, value);
      else jar.delete(name);
    },
  }),
}));

// Exercise the actual SDK, transport guard and PKCE challenge against an offline HTTP double.
let challenge = "";
let fail = "";
const requests: string[] = [];
const transport = vi.fn(async (url: string, options: RequestInit) => {
  const target = new URL(url);
  if (target.origin !== sandboxOrigin || options.redirect !== "error") throw Error("unexpected transport");
  const path = target.pathname.replace("/auth/v1/", "");
  requests.push(options.method + " " + path);
  const body = JSON.parse(String(options.body ?? "{}"));
  if (fail === path) return Response.json({ message: "private details" }, { status: 400 });
  if (path === "recover" && target.searchParams.get("redirect_to") === appOrigin + "/auth/callback") {
    challenge = body.code_challenge;
    return Response.json({});
  }
  if (path === "token" && body.auth_code === "fictional" &&
      createHash("sha256").update(body.code_verifier).digest("base64url") === challenge) {
    return Response.json({ user, access_token: "fixture", refresh_token: "fixture", expires_in: 3600 });
  }
  if (path === "user") return Response.json(fail === "identity" ? { ...user, id: "robin" } : user);
  if (path === "logout") return Response.json({});
  return Response.json({}, { status: 400 });
});

beforeEach(() => {
  origin = appOrigin;
  jar.clear();
  requests.length = 0;
  challenge = fail = "";
  vi.stubEnv("NEXT_PUBLIC_CAREEROS_SANDBOX", "1");
  vi.stubEnv("APP_ORIGIN", appOrigin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", sandboxOrigin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fictional");
  vi.stubGlobal("fetch", transport);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function follow() {
  await requestReset({}, input());
  expect(challenge).toBeTruthy();
  expect(jar.has("reset-proof")).toBe(true);
  const result = await GET(new Request(appOrigin + "/auth/callback?code=fictional", {
    headers: { cookie: "reset-proof=" + encodeURIComponent(jar.get("reset-proof")!) },
  }));
  expect(result.headers.get("location")).toBe(appOrigin + "/login?recovery=finish");
  expect(result.headers.get("referrer-policy")).toBe("no-referrer");
  expect(result.cookies.get("reset-code")).toMatchObject({ httpOnly: true, path: "/login", maxAge: 600 });
  jar.set("reset-code", result.cookies.get("reset-code")!.value);
}

it("verifies the recovery identity before one update and leaves no session cookies", async () => {
  await follow();
  const mismatch = input();
  mismatch.append("password", "wrong");
  expect((await finishReset({}, mismatch)).error).toMatch(/matching/);
  expect(requests).toEqual(["POST recover"]);
  expect((await finishReset({}, input())).message).toMatch(/saved/);
  expect(requests).toEqual(["POST recover", "POST token", "GET user", "PUT user", "POST logout"]);
  expect(jar.size).toBe(0);
  expect((await finishReset({}, input())).error).toBeTruthy();
  expect(requests.filter(name => name === "PUT user")).toHaveLength(1);
});

it.each(["identity", "token", "user"])("fails closed on %s mismatch or refusal", async mode => {
  await follow();
  fail = mode;
  expect((await finishReset({}, input())).error).toMatch(/new link/);
  expect(requests).not.toContain("PUT user");
  expect(jar.size).toBe(0);
});

it("never sends to a real address or discloses provider details", async () => {
  const invalid = input();
  invalid.set("email", "person@other.test");
  expect((await requestReset({}, invalid)).error).toBeTruthy();
  expect(requests).toEqual([]);
  const expected = await requestReset({}, input());
  fail = "recover";
  expect(await requestReset({}, input())).toEqual(expected);
  expect(jar.size).toBe(0);
});

it.each(["hosted", "origin", "off"])("checks %s before both direct action calls", async mode => {
  await follow();
  requests.length = 0;
  if (mode === "origin") origin = "https://other.test";
  if (mode === "hosted") vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://other.test");
  if (mode === "off") vi.stubEnv("NEXT_PUBLIC_CAREEROS_SANDBOX", undefined);
  for (const action of [requestReset, finishReset]) expect((await action({}, input())).error).toBeTruthy();
  expect(requests).toEqual([]);
});
