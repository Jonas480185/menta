import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { demoStartPage } from "@/server/auth/demo-page";
import { HOME_PATH, safeNextPath } from "@/server/auth/redirects";
import { getAuth } from "@/server/auth/server";
import { isBrowserNavigation } from "@/server/auth/visitor";

/**
 * /api/demo?next=/diary: signs the visitor in to the shared demo account and redirects (DEMO_MODE
 * only, 404 otherwise). proxy.ts sends every signed-out visitor here. GET signs in browsers that
 * are loading a page; crawlers, scripts and clients without cookies get a page with a start button
 * that POSTs, so they cannot pile up sessions.
 */
export const dynamic = "force-dynamic";

/** Query parameter on the redirect target; seeing it again right away means the cookie was dropped. */
const SIGNED_IN_AT = "demo";
const LOOP_WINDOW_MS = 30_000;

export async function GET(request: Request) {
  if (!env.DEMO_MODE) return new Response("Not Found", { status: 404 });

  const next = nextPath(request);
  const signedInAt = Number(new URL(next, request.url).searchParams.get(SIGNED_IN_AT));
  if (Date.now() - signedInAt < LOOP_WINDOW_MS) return demoStartPage(next, { cookiesMissing: true });
  if (!isBrowserNavigation(request.headers)) return demoStartPage(next);
  return signIn(request, next);
}

/** The start button. A deliberate click, so no further checks. */
export async function POST(request: Request) {
  if (!env.DEMO_MODE) return new Response("Not Found", { status: 404 });
  return signIn(request, nextPath(request));
}

function nextPath(request: Request): string {
  return safeNextPath(new URL(request.url).searchParams.get("next")) ?? HOME_PATH;
}

async function signIn(request: Request, next: string) {
  try {
    const auth = await getAuth();
    const session = await auth.api.demoSession({ headers: request.headers, asResponse: true });
    if (!session.ok) throw new Error(`demo sign-in failed with ${session.status}`);

    const target = new URL(next, request.url);
    target.searchParams.set(SIGNED_IN_AT, String(Date.now()));
    const headers = new Headers({ Location: target.toString(), "Cache-Control": "no-store" });
    for (const cookie of session.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers });
  } catch (err) {
    logger.error("demo sign-in failed", { scope: "demo", err });
    return new Response("Die Demo ist gerade nicht erreichbar. Bitte versuche es später noch einmal.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
