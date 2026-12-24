import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { PROTECTED_PREFIXES } from "@/server/auth/redirects";

/**
 * The public demo is closed to crawlers entirely: every page there is rendered per request and
 * nothing in it is worth indexing. Built statically, so serving it costs no function time.
 */
export default function robots(): MetadataRoute.Robots {
  if (env.DEMO_MODE) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...PROTECTED_PREFIXES] } };
}
