import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";

/**
 * Session for the shared demo account without a password check. Hashing the public demo password
 * cost about 100 ms of CPU per visitor and protected nothing. SERVER_ONLY keeps the endpoint out
 * of the HTTP router: only /api/demo can call it.
 */
export function demoSession(email: string) {
  return {
    id: "demo-session",
    endpoints: {
      demoSession: createAuthEndpoint(
        "/demo-session",
        { method: "POST", metadata: { SERVER_ONLY: true } },
        async (ctx) => {
          const found = await ctx.context.internalAdapter.findUserByEmail(email);
          if (!found) throw new APIError("NOT_FOUND", { message: "demo account missing" });
          const session = await ctx.context.internalAdapter.createSession(found.user.id);
          await setSessionCookie(ctx, { session, user: found.user });
          return ctx.json({ ok: true });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
