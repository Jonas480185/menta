import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.hoisted(() => vi.fn());
const lookupBarcode = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/context", () => ({
  getCurrentUser,
  getServiceContext: async () => ({ userId: "u1" }),
}));
vi.mock("@/server/services/foods", () => ({ lookupBarcode }));

import { GET } from "./route";

const get = (code: string) =>
  GET(new NextRequest(`http://localhost/api/foods/barcode/${code}`), { params: Promise.resolve({ code }) });

beforeEach(() => {
  getCurrentUser.mockReset().mockResolvedValue({ id: "u1" });
  lookupBarcode.mockReset().mockResolvedValue({ foodId: "f1", source: "local" });
});

describe("GET /api/foods/barcode/[code]", () => {
  it("requires a session", async () => {
    getCurrentUser.mockResolvedValue(null);
    expect((await get("4000417025005")).status).toBe(401);
    expect(lookupBarcode).not.toHaveBeenCalled();
  });

  it.each(["4000417025006", "1234", "00000000", "abc", "123456789012345"])(
    "rejects %s without a lookup",
    async (code) => {
      expect((await get(code)).status).toBe(400);
      expect(lookupBarcode).not.toHaveBeenCalled();
    },
  );

  it("looks up a valid code for the signed-in user", async () => {
    const res = await get("4000417025005");
    expect(await res.json()).toEqual({ foodId: "f1", source: "local" });
    expect(lookupBarcode).toHaveBeenCalledWith({ userId: "u1" }, "4000417025005");
  });
});
