import { describe, expect, it } from "vitest";
import { discountPercent, formatPrice } from "./format";
import { highlightParts, searchTerms } from "./search-text";

describe("prices", () => {
  it("formats rupees with Indian digit grouping", () => {
    expect(formatPrice(212497)).toBe("₹2,12,497");
  });

  it("shows a discount only for a genuine markdown", () => {
    expect(discountPercent(750, 1000)).toBe(25);
    expect(discountPercent(1000, 1000)).toBeNull();
    expect(discountPercent(1000, 900)).toBeNull();
    expect(discountPercent(1000, null)).toBeNull();
  });
});

describe("search text", () => {
  it("lower-cases terms and ignores extra spaces", () => {
    expect(searchTerms("  Laptop   PRO ")).toEqual(["laptop", "pro"]);
  });

  it("marks matches without treating the query as a pattern", () => {
    expect(highlightParts("Speaker (mini)", "(mini)")).toEqual([
      { text: "Speaker ", match: false },
      { text: "(mini)", match: true },
    ]);
    expect(highlightParts("Speaker", ".*")).toEqual([{ text: "Speaker", match: false }]);
  });
});
