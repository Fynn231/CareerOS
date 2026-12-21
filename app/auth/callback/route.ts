import { sandboxEnabled, appOrigin, sandboxOrigin } from "@/lib/supabase/sandbox.mjs";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { isSafeInternalPath } from "@/lib/security/redirects";
import { getAppOrigin } from "@/lib/security/origin";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getAppOrigin();
  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  const code = url.searchParams.get("code");
  const config = getSupabasePublicConfig();
  if (!code || url.searchParams.getAll("code").length !== 1 || !config) {
    return redirectTo("/login?error=auth");
  }

  if (sandboxEnabled() && origin === appOrigin && config.url === sandboxOrigin &&
      new NextRequest(request).cookies.has("reset-proof") && !url.searchParams.has("next")) {
    if (!/^[a-zA-Z0-9_-]{1,512}$/.test(code)) return redirectTo("/login?error=auth");
    const response = redirectTo("/login?recovery=finish");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set("reset-code", code, { httpOnly: true, path: "/login", sameSite: "strict", maxAge: 600 });
    return response;
  }

  try {
    const client = await createSupabaseServerClient();
    if (!client) return redirectTo("/login?error=auth");
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) return redirectTo("/login?error=auth");
  } catch {
    return redirectTo("/login?error=auth");
  }

  const next = url.searchParams.get("next");
  const destination = isSafeInternalPath(next) ? next : "/workspace";
  return redirectTo(destination);
}