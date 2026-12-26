import { expect, it } from "vitest";
import { formatEstimate, formatInr } from "../src/lib/format";
import { INR_PER_USD } from "../src/lib/prices";

it("shows dollar costs in rupees, with Indian digit grouping", () => {
  expect(formatInr(0)).toBe("₹0.00");
  expect(formatInr(1)).toBe(`₹${INR_PER_USD.toFixed(2)}`);
  expect(formatInr(123456.78 / INR_PER_USD)).toBe("₹1,23,456.78");
  expect(formatEstimate(0.24)).toBe("about ₹22 ($0.24)");
});
