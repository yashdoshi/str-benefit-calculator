import { z } from "zod";

const propertyType = z.enum([
  "single_family",
  "condo",
  "townhome",
  "multi_family",
  "other",
]);

const filingStatus = z.enum([
  "single",
  "married_filing_jointly",
  "married_filing_separately",
  "head_of_household",
]);

const nullishNumber = z
  .preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : Number(v)),
    z.union([z.number(), z.null()]),
  )
  .default(null);

/**
 * Migrate older saved payloads (single W-2 + spouse) into the three-line income model.
 */
export function migrateScenarioInputShape(raw: unknown): unknown {
  if (raw == null || typeof raw !== "object") return raw;
  const o = { ...(raw as Record<string, unknown>) };

  const inc = o.income;
  if (inc && typeof inc === "object") {
    const i = { ...(inc as Record<string, unknown>) };
    if (i.spouseOneIncomeYear1 === undefined && i.year1ActiveIncome !== undefined) {
      i.spouseOneIncomeYear1 = Number(i.year1ActiveIncome) || 0;
      i.spouseTwoIncomeYear1 = Number(i.spouseIncome) || 0;
      if (i.businessIncomeLossYear1 === undefined) {
        i.businessIncomeLossYear1 = 0;
      }
    }
    delete i.year1ActiveIncome;
    delete i.spouseIncome;

    if (
      i.year2OrdinaryIncomeOverride === undefined &&
      i.year2ActiveIncome !== undefined
    ) {
      i.year2OrdinaryIncomeOverride =
        i.year2ActiveIncome === null || i.year2ActiveIncome === ""
          ? null
          : Number(i.year2ActiveIncome);
      delete i.year2ActiveIncome;
    }
    if (
      i.year3OrdinaryIncomeOverride === undefined &&
      i.year3ActiveIncome !== undefined
    ) {
      i.year3OrdinaryIncomeOverride =
        i.year3ActiveIncome === null || i.year3ActiveIncome === ""
          ? null
          : Number(i.year3ActiveIncome);
      delete i.year3ActiveIncome;
    }
    o.income = i;
  }

  const tax = o.tax;
  if (tax && typeof tax === "object") {
    const t = { ...(tax as Record<string, unknown>) };
    if (t.deductionMode === undefined) {
      t.deductionMode = "standard";
    }
    if (t.itemizedDeductions === undefined) {
      t.itemizedDeductions = 0;
    }
    const fs = t.filingStatus;
    if (fs === "married filing jointly" || fs === "MFJ" || fs === "mfj") {
      t.filingStatus = "married_filing_jointly";
    } else if (typeof fs === "string" && fs.includes(" ") && !fs.includes("_")) {
      t.filingStatus = fs.replace(/\s+/g, "_").toLowerCase();
    }
    delete t.federalMarginalRatePercent;
    if (t.stateTaxScheme === undefined) t.stateTaxScheme = "flat";
    o.tax = t;
  }

  const cs = o.costSeg;
  if (cs && typeof cs === "object") {
    const c = { ...(cs as Record<string, unknown>) };
    if (c.allocateByDollars === undefined) c.allocateByDollars = false;
    if (c.basisDollarFive === undefined) c.basisDollarFive = 0;
    if (c.basisDollarSeven === undefined) c.basisDollarSeven = 0;
    if (c.basisDollarFifteen === undefined) c.basisDollarFifteen = 0;
    if (c.basisDollarBuilding === undefined) c.basisDollarBuilding = 0;
    o.costSeg = c;
  }

  return o;
}

export const scenarioInputsSchema = z.object({
  property: z.object({
    address: z.string().default(""),
    purchasePrice: z.coerce.number().nonnegative(),
    purchaseDate: z.string().default(""),
    propertyType: propertyType.default("single_family"),
    strPlacedInServiceDate: z.string().default(""),
    personalUsePercent: z.coerce.number().min(0).max(100).default(10),
    rentalUsePercent: z.coerce.number().min(0).max(100).default(90),
  }),
  financing: z.object({
    downPayment: z.coerce.number().nonnegative(),
    loanAmount: z.coerce.number().nonnegative(),
    interestRatePercent: z.coerce.number().min(0).max(30),
    loanTermYears: z.coerce.number().int().min(1).max(40),
    closingCosts: z.coerce.number().nonnegative(),
  }),
  improvements: z.object({
    renovationCosts: z.coerce.number().nonnegative(),
  }),
  land: z.object({
    usePercent: z.boolean().default(true),
    landPercentOfTotal: z.coerce.number().min(0).max(100).default(20),
    landValueAmount: z.coerce.number().nonnegative().default(0),
  }),
  income: z.object({
    spouseOneIncomeYear1: z.coerce.number().nonnegative().default(0),
    spouseTwoIncomeYear1: z.coerce.number().nonnegative().default(0),
    businessIncomeLossYear1: z.coerce.number().default(0),
    passiveIncome: z.coerce.number().default(0),
    incomeGrowthRateAnnual: z.coerce.number().min(-20).max(50).default(5),
    year2OrdinaryIncomeOverride: nullishNumber,
    year3OrdinaryIncomeOverride: nullishNumber,
  }),
  tax: z.object({
    filingStatus: filingStatus.default("married_filing_jointly"),
    deductionMode: z.enum(["standard", "itemized"]).default("standard"),
    itemizedDeductions: z.coerce.number().nonnegative().default(0),
    stateTaxScheme: z.enum(["flat", "california"]).default("flat"),
    stateMarginalRatePercent: z.coerce.number().min(0).max(25),
    depreciationAppliesToActiveIncomePercent: z.coerce
      .number()
      .min(0)
      .max(100)
      .default(100),
  }),
  costSeg: z.object({
    buildingLifeYears: z.union([z.literal(27.5), z.literal(39)]).default(27.5),
    allocateByDollars: z.boolean().default(false),
    basisDollarFive: z.coerce.number().nonnegative().default(0),
    basisDollarSeven: z.coerce.number().nonnegative().default(0),
    basisDollarFifteen: z.coerce.number().nonnegative().default(0),
    basisDollarBuilding: z.coerce.number().nonnegative().default(0),
    allocFiveYearPercent: z.coerce.number().min(0).max(100).default(4),
    allocSevenYearPercent: z.coerce.number().min(0).max(100).default(8),
    allocFifteenYearPercent: z.coerce.number().min(0).max(100).default(6),
    bonusDepreciationPercent: z.coerce.number().min(0).max(100).default(60),
    bonusEligibleSharePercent: z.coerce.number().min(0).max(100).default(100),
  }),
  baseline: z.object({
    mode: z
      .enum(["straight_line_full_improvement", "no_rental_depreciation"])
      .default("straight_line_full_improvement"),
  }),
  projection: z.object({
    horizonYears: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(5),
    incomeGrowthRateAnnual: z.coerce.number().min(-20).max(50).default(5),
    rentGrowthRateAnnual: z.coerce.number().min(-20).max(50).default(3),
    expenseGrowthRateAnnual: z.coerce.number().min(-20).max(50).default(2),
  }),
  cashFlow: z.object({
    annualNetCashFlowBeforeTax: z.coerce.number().default(0),
    useCustomInitialCash: z.boolean().default(false),
    customInitialCash: z
      .preprocess(
        (v) =>
          v === "" || v === undefined || v === null ? null : Number(v),
        z.union([z.number().nonnegative(), z.null()]),
      )
      .default(null),
  }),
  reinvestment: z.object({
    annualReturnCashPercent: z.coerce.number().min(-10).max(30).default(4.5),
    annualReturnSp500Percent: z.coerce.number().min(-30).max(40).default(9),
    annualReturnPrivateCreditPercent: z.coerce.number().min(-10).max(40).default(10),
    profile: z
      .enum(["cash", "sp500", "private_credit", "custom"])
      .default("sp500"),
    customAnnualReturnPercent: z.coerce.number().min(-30).max(50).default(7),
  }),
});

export type ScenarioInputsParsed = z.infer<typeof scenarioInputsSchema>;

export function parseScenarioInputs(
  raw: unknown,
): { ok: true; data: ScenarioInputsParsed } | { ok: false; error: string } {
  const migrated = migrateScenarioInputShape(raw);
  const r = scenarioInputsSchema.safeParse(migrated);
  if (!r.success) {
    return { ok: false, error: r.error.message };
  }
  const land = r.data.land;
  if (!r.data.costSeg.allocateByDollars) {
    const alloc =
      r.data.costSeg.allocFiveYearPercent +
      r.data.costSeg.allocSevenYearPercent +
      r.data.costSeg.allocFifteenYearPercent;
    if (alloc > 100) {
      return {
        ok: false,
        error: "Cost seg allocation percentages cannot exceed 100% combined.",
      };
    }
  }
  if (!land.usePercent && land.landValueAmount < 0) {
    return { ok: false, error: "Land value must be non-negative." };
  }
  return { ok: true, data: r.data };
}
