import { describe, expect, it } from "vitest";
import { hourInTimezone, isIsoDate } from "./dates";

describe("hourInTimezone", () => {
  it("returns the local hour as a number, not a formatted German label", () => {
    const now = new Date("2026-07-01T06:30:00Z");
    expect(hourInTimezone("Europe/Berlin", now)).toBe(8);
    expect(hourInTimezone("America/New_York", now)).toBe(2);
  });

  it("counts midnight as 0", () => {
    expect(hourInTimezone("UTC", new Date("2026-07-01T00:10:00Z"))).toBe(0);
  });
});

describe("isIsoDate", () => {
  it("rejects dates that do not exist in the calendar", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("26-01-01")).toBe(false);
  });

  it("rejects years no diary has, which date arithmetic cannot step around", () => {
    expect(isIsoDate("9999-12-31")).toBe(false);
    expect(isIsoDate("0001-01-01")).toBe(false);
    expect(isIsoDate("1900-01-01")).toBe(true);
    expect(isIsoDate("2200-12-31")).toBe(true);
  });
});
