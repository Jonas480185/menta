import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import {
  demoLoginPath,
  isAuthPage,
  isProtectedPath,
  loginPath,
  PATHNAME_HEADER,
  safeNextPath,
} from "@/server/auth/redirects";
import { buildCsp, createNonce, NONCE_HEADER } from "@/server/security/csp";

/**
 * Optimistic auth redirects based on the presence of the session cookie only (no DB).
 * NOT a security boundary: every protected page/action still calls requireUser() /
 * getServiceContext(), which validate the session against the database.
 */
/** Read directly (not via @/lib/env) to keep the proxy free of the full env schema. */
function isDemoMode(): boolean {
  return ["true", "1", "yes", "on"].includes((process.env.DEMO_MODE ?? "").trim().toLowerCase());
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSessionCookie = getSessionCookie(request) !== null;
  // A server action must reach its handler even without a session: redirecting the POST here
  // answers it with a login page the client can only report as a broken connection. The action
  // itself checks the session and redirects properly (server/auth/context.ts).
  const isAction = request.method === "POST" && request.headers.has("next-action");

  // Public demo: no login screen, signed-out visitors land in the shared demo account.
  if (
    !hasSessionCookie &&
    !isAction &&
    isDemoMode() &&
    (pathname === "/" || isProtectedPath(pathname) || isAuthPage(pathname))
  ) {
    const next = isAuthPage(pathname) ? null : `${pathname}${search}`;
    return NextResponse.redirect(new URL(demoLoginPath(next), request.url));
  }

  if (!hasSessionCookie && !isAction && isProtectedPath(pathname)) {
    return NextResponse.redirect(new URL(loginPath(`${pathname}${search}`), request.url));
  }

  if (hasSessionCookie && isAuthPage(pathname)) {
    // "/" decides between /today and /onboarding (and clears stale cookies if needed).
    const next = safeNextPath(request.nextUrl.searchParams.get("next")) ?? "/";
    return NextResponse.redirect(new URL(next, request.url));
  }

  // Let server components know the requested URL, so requireUser() can build `?next=`.
  const headers = new Headers(request.headers);
  headers.set(PATHNAME_HEADER, `${pathname}${search}`);

  // Per-request CSP nonce: Next.js reads the CSP from the request headers and stamps its scripts.
  const nonce = createNonce();
  const csp = buildCsp(nonce, { dev: process.env.NODE_ENV === "development" });
  headers.set(NONCE_HEADER, nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Skip API routes, Next internals and any file with an extension (static assets).
  matcher: ["/((?!api/|_next/static|_next/image|.*\\.[\\w]+$).*)"],
};
