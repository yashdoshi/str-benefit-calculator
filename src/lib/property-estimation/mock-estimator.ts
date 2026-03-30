import type { PropertyEstimateResult, PropertyType } from "@/types/domain";

export interface PropertyEstimateInput {
  address: string;
  propertyType: PropertyType;
}

/**
 * Mock / fallback estimator. Swap implementation for a real property API
 * without changing route handlers.
 */
export function mockPropertyEstimate(
  input: PropertyEstimateInput,
): PropertyEstimateResult {
  const type = input.propertyType;
  let landPct = 22;
  let five = 4;
  let seven = 8;
  let fifteen = 6;

  if (type === "condo") {
    landPct = 12;
    five = 5;
    seven = 10;
    fifteen = 4;
  } else if (type === "multi_family") {
    landPct = 18;
    five = 5;
    seven = 9;
    fifteen = 8;
  }

  return {
    landPercentSuggested: landPct,
    allocFiveYearPercent: five,
    allocSevenYearPercent: seven,
    allocFifteenYearPercent: fifteen,
    rationale: [
      "This is a placeholder estimator for development. Values are based on simple property-type heuristics, not market comps.",
      "When you connect a data provider, land ratio and cost-seg splits should come from that source and still remain fully editable.",
      input.address.trim()
        ? `Address received (${input.address.slice(0, 80)}${input.address.length > 80 ? "…" : ""}) — geocoding not enabled in mock mode.`
        : "Enter a full address to preview future API enrichment.",
    ],
  };
}
