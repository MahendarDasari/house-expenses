import { describe, expect, it } from "vitest";
import { formatINR, formatINRShort } from "./format";

describe("formatINR", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(1234567)).toBe("₹12,34,567");
    expect(formatINR(5000.5)).toBe("₹5,000.5");
    expect(formatINR(-2500)).toBe("-₹2,500");
  });
  it("short form", () => {
    expect(formatINRShort(450000)).toBe("₹4.5L");
    expect(formatINRShort(12000000)).toBe("₹1.2Cr");
  });
});
