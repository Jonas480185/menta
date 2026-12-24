import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { normalizeBarcode } from "@/domain/food/barcode";
import { getCurrentUser, getServiceContext } from "@/server/auth/context";
import { lookupBarcode } from "@/server/services/foods";

/** A digit string whose GS1 check digit matches (leading zeros may be missing). */
const codeSchema = z
  .string()
  .regex(/^\d{8,14}$/)
  .refine((code) => normalizeBarcode(code) !== null);

export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const code = codeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  const res = await lookupBarcode(await getServiceContext(), code.data);
  return NextResponse.json(res, { headers: { "Cache-Control": "private, max-age=300" } });
}
