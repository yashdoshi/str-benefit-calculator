import type {
  CostSegMeta,
  CostSegRow,
  ScenarioInputs,
  ScenarioResult,
  TaxYearBreakdown,
} from "@/types/domain";
import type { ScenarioInputsParsed } from "@/lib/validations/scenario";
import { poolsFromPercents, prorateDepreciablePools } from "@/lib/calc/basis-pools";
import {
  caEffectiveRatePercent,
  caIncomeTax2026,
  caMarginalRate2026,
  caStandardDeductionFor,
} from "@/lib/calc/california-2026";
import {
  federalEffectiveRatePercent,
  federalIncomeTax2026,
  federalMarginalRate2026,
  standardDeductionFor,
} from "@/lib/calc/federal-2026";

/** GDS MACRS, half-year convention — annual % of remaining basis after bonus. */
const MACRS_PCT: Record<"5" | "7" | "15", number[]> = {
  "5": [20, 32, 19.2, 11.52, 11.52, 5.76],
  "7": [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46],
  "15": [
    5.0, 9.5, 8.55, 7.7, 6.93, 6.23, 5.59, 5.03, 4.52, 4.06, 3.66, 3.29, 2.96,
    2.67, 2.4, 1.34,
  ],
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function landAndDepreciable(i: ScenarioInputsParsed) {
  const totalCostBasis =
    i.property.purchasePrice +
    i.financing.closingCosts +
    i.improvements.renovationCosts;

  const landValue = i.land.usePercent
    ? round2((totalCostBasis * i.land.landPercentOfTotal) / 100)
    : round2(Math.min(i.land.landValueAmount, totalCostBasis));

  const depreciableBasis = round2(Math.max(0, totalCostBasis - landValue));
  return { totalCostBasis, landValue, depreciableBasis };
}

function allocatePools(
  depreciable: number,
  i: ScenarioInputsParsed,
): {
  five: number;
  seven: number;
  fifteen: number;
  building: number;
} {
  if (i.costSeg.allocateByDollars) {
    const sum =
      i.costSeg.basisDollarFive +
      i.costSeg.basisDollarSeven +
      i.costSeg.basisDollarFifteen +
      i.costSeg.basisDollarBuilding;
    if (sum <= 0) {
      return poolsFromPercents(
        depreciable,
        i.costSeg.allocFiveYearPercent,
        i.costSeg.allocSevenYearPercent,
        i.costSeg.allocFifteenYearPercent,
      );
    }
    return prorateDepreciablePools(depreciable, {
      five: i.costSeg.basisDollarFive,
      seven: i.costSeg.basisDollarSeven,
      fifteen: i.costSeg.basisDollarFifteen,
      building: i.costSeg.basisDollarBuilding,
    });
  }
  return poolsFromPercents(
    depreciable,
    i.costSeg.allocFiveYearPercent,
    i.costSeg.allocSevenYearPercent,
    i.costSeg.allocFifteenYearPercent,
  );
}

function buildCostSegMeta(
  i: ScenarioInputsParsed,
  totalCostBasis: number,
  landValue: number,
  depreciableBasis: number,
  pools: { five: number; seven: number; fifteen: number; building: number },
  bonusTakenYear1: number,
): CostSegMeta {
  const eligible = pools.five + pools.seven + pools.fifteen;
  const share = eligible > 0 ? bonusTakenYear1 / eligible : 0;
  const remFive = round2(pools.five - pools.five * share);
  const remSeven = round2(pools.seven - pools.seven * share);
  const remFifteen = round2(pools.fifteen - pools.fifteen * share);
  const buildingSL = round2(pools.building / i.costSeg.buildingLifeYears);
  const imp = (x: number) =>
    depreciableBasis > 0 ? round2((x / depreciableBasis) * 100) : 0;
  return {
    allocationMode: i.costSeg.allocateByDollars ? "dollar" : "percent",
    totalCostBasis,
    landValue,
    landPercentOfTotalEffective:
      totalCostBasis > 0 ? round2((landValue / totalCostBasis) * 100) : 0,
    depreciableBasis,
    pools: { ...pools },
    impliedPercentOfDepreciable: {
      five: imp(pools.five),
      seven: imp(pools.seven),
      fifteen: imp(pools.fifteen),
      building: imp(pools.building),
    },
    buildingLifeYears: i.costSeg.buildingLifeYears,
    bonusDepreciationPercent: i.costSeg.bonusDepreciationPercent,
    bonusEligibleSharePercent: i.costSeg.bonusEligibleSharePercent,
    eligiblePersonalPropertyBasis: eligible,
    bonusTakenYear1,
    bonusPortionPerPoolYear1: {
      five: round2(pools.five * share),
      seven: round2(pools.seven * share),
      fifteen: round2(pools.fifteen * share),
    },
    remainingBasisAfterBonus: {
      five: remFive,
      seven: remSeven,
      fifteen: remFifteen,
    },
    buildingAnnualStraightLine: buildingSL,
    macrsConventionLabel: "GDS MACRS, half-year convention (simplified)",
  };
}

function macrsAnnual(
  remainingBasis: number,
  life: "5" | "7" | "15",
  yearIndex: number,
): number {
  const table = MACRS_PCT[life];
  if (yearIndex < 0 || yearIndex >= table.length) return 0;
  return round2((remainingBasis * table[yearIndex]) / 100);
}

function baselineDepreciationYear(
  depreciable: number,
  buildingLife: number,
  mode: ScenarioInputsParsed["baseline"]["mode"],
): number {
  if (mode === "no_rental_depreciation") return 0;
  return round2(depreciable / buildingLife);
}

function costSegDepreciationByYear(
  pools: ReturnType<typeof allocatePools>,
  i: ScenarioInputsParsed,
  years: number,
): { byYear: number[]; bonusY1: number; poolRemainders: typeof pools & { eligible: number } } {
  const eligible = pools.five + pools.seven + pools.fifteen;
  const bonusFactor =
    (i.costSeg.bonusDepreciationPercent / 100) *
    (i.costSeg.bonusEligibleSharePercent / 100);
  const totalBonus = round2(eligible * bonusFactor);

  const share = eligible > 0 ? totalBonus / eligible : 0;
  const remFive = round2(pools.five - pools.five * share);
  const remSeven = round2(pools.seven - pools.seven * share);
  const remFifteen = round2(pools.fifteen - pools.fifteen * share);

  const buildingLife = i.costSeg.buildingLifeYears;
  const buildingAnnual = round2(pools.building / buildingLife);

  const byYear: number[] = [];
  for (let y = 0; y < years; y++) {
    const mac =
      macrsAnnual(remFive, "5", y) +
      macrsAnnual(remSeven, "7", y) +
      macrsAnnual(remFifteen, "15", y);
    const bonus = y === 0 ? totalBonus : 0;
    byYear.push(round2(bonus + buildingAnnual + mac));
  }

  return {
    byYear,
    bonusY1: totalBonus,
    poolRemainders: { ...pools, eligible },
  };
}

function deductionAppliedAmount(i: ScenarioInputsParsed): number {
  if (i.tax.deductionMode === "itemized") {
    return round2(Math.max(0, i.tax.itemizedDeductions));
  }
  return standardDeductionFor(i.tax.filingStatus);
}

function computeYearTaxes(
  year: number,
  grossOrdinaryIncome: number,
  depreciation: number,
  i: ScenarioInputsParsed,
): TaxYearBreakdown {
  const apply = i.tax.depreciationAppliesToActiveIncomePercent;
  const depApplied = round2((depreciation * apply) / 100);
  const adjustedGrossApprox = round2(grossOrdinaryIncome - depApplied);
  const ded = deductionAppliedAmount(i);
  const taxableFederal = round2(Math.max(0, adjustedGrossApprox - ded));
  const federal = federalIncomeTax2026(taxableFederal, i.tax.filingStatus);
  const marginalFed = federalMarginalRate2026(
    taxableFederal,
    i.tax.filingStatus,
  );
  const effectiveFed = federalEffectiveRatePercent(federal, taxableFederal);

  let taxableState: number;
  let state: number;
  let marginalState: number;
  let effectiveState: number;

  if (i.tax.stateTaxScheme === "california") {
    const caDed =
      i.tax.deductionMode === "itemized"
        ? round2(Math.max(0, i.tax.itemizedDeductions))
        : caStandardDeductionFor(i.tax.filingStatus);
    taxableState = round2(Math.max(0, adjustedGrossApprox - caDed));
    state = caIncomeTax2026(taxableState, i.tax.filingStatus);
    marginalState = caMarginalRate2026(taxableState, i.tax.filingStatus);
    effectiveState = caEffectiveRatePercent(state, taxableState);
  } else {
    taxableState = taxableFederal;
    state = round2(
      (taxableFederal * i.tax.stateMarginalRatePercent) / 100,
    );
    marginalState = i.tax.stateMarginalRatePercent;
    effectiveState =
      taxableFederal > 0
        ? round2((state / taxableFederal) * 10_000) / 100
        : 0;
  }

  return {
    year,
    grossOrdinaryIncome,
    depreciationApplied: depApplied,
    adjustedGrossApprox,
    deductionApplied: ded,
    taxableIncomeFederal: taxableFederal,
    taxableIncomeState: taxableState,
    federal,
    state,
    total: round2(federal + state),
    marginalRateFederalPercent: marginalFed,
    marginalRateStatePercent: marginalState,
    effectiveFederalRateOnTaxablePercent: effectiveFed,
    effectiveStateRateOnStateTaxablePercent: effectiveState,
  };
}

/** Spouse 1 + spouse 2 + business (no passive); handles Y2/Y3 total overrides */
function ordinaryIncomeForYear(
  y: number,
  i: ScenarioInputsParsed,
  g: number,
): number {
  if (y === 2 && i.income.year2OrdinaryIncomeOverride != null) {
    return round2(i.income.year2OrdinaryIncomeOverride);
  }
  if (y === 3 && i.income.year3OrdinaryIncomeOverride != null) {
    return round2(i.income.year3OrdinaryIncomeOverride);
  }
  if (y >= 4) {
    const y3 = ordinaryIncomeForYear(3, i, g);
    return round2(y3 * (1 + g) ** (y - 3));
  }
  const s1 = round2(i.income.spouseOneIncomeYear1 * (1 + g) ** (y - 1));
  const s2 = round2(i.income.spouseTwoIncomeYear1 * (1 + g) ** (y - 1));
  const biz = round2(i.income.businessIncomeLossYear1 * (1 + g) ** (y - 1));
  return round2(s1 + s2 + biz);
}

function grossIncomeForYear(
  y: number,
  i: ScenarioInputsParsed,
  g: number,
): number {
  return round2(ordinaryIncomeForYear(y, i, g) + i.income.passiveIncome);
}

function reinvestmentRate(i: ScenarioInputsParsed): number {
  switch (i.reinvestment.profile) {
    case "cash":
      return i.reinvestment.annualReturnCashPercent;
    case "sp500":
      return i.reinvestment.annualReturnSp500Percent;
    case "private_credit":
      return i.reinvestment.annualReturnPrivateCreditPercent;
    case "custom":
    default:
      return i.reinvestment.customAnnualReturnPercent;
  }
}

function buildCostSegRows(
  i: ScenarioInputsParsed,
  landValue: number,
  depreciable: number,
  pools: ReturnType<typeof allocatePools>,
  bonusY1: number,
  years: number,
): CostSegRow[] {
  const buildingLife = i.costSeg.buildingLifeYears;
  const buildingSL = round2(pools.building / buildingLife);
  const eligible = pools.five + pools.seven + pools.fifteen;
  const bonusFactor =
    (i.costSeg.bonusDepreciationPercent / 100) *
    (i.costSeg.bonusEligibleSharePercent / 100);
  const totalBonus = round2(eligible * bonusFactor);
  const share = eligible > 0 ? totalBonus / eligible : 0;
  const remFive = round2(pools.five - pools.five * share);
  const remSeven = round2(pools.seven - pools.seven * share);
  const remFifteen = round2(pools.fifteen - pools.fifteen * share);

  const row = (
    category: string,
    basis: number,
    lifeLabel: string,
    isBonusEligible: boolean,
    bonusPortion: number,
    depFn: (y: number) => number,
  ): CostSegRow => {
    const cumulative: number[] = [];
    let run = 0;
    for (let y = 0; y < years; y++) {
      const d = depFn(y);
      run = round2(run + d);
      cumulative.push(run);
    }
    const y1 = depFn(0);
    return {
      category,
      basis,
      usefulLifeLabel: lifeLabel,
      year1Depreciation: y1,
      cumulativeDepreciationByYear: cumulative,
      isBonusEligible,
      bonusPortionYear1: bonusPortion,
      annualDepreciationStraightLine:
        lifeLabel.includes("Straight-line") ? buildingSL : undefined,
    };
  };

  const rows: CostSegRow[] = [
    row("Land (non-depreciable)", landValue, "—", false, 0, () => 0),
    row(
      `Building (${buildingLife} yr, straight-line)`,
      pools.building,
      `${buildingLife} years`,
      false,
      0,
      () => buildingSL,
    ),
    row(
      "15-year property / land improvements",
      pools.fifteen,
      "15-year MACRS",
      true,
      round2(pools.fifteen * share),
      (y) => macrsAnnual(remFifteen, "15", y),
    ),
    row(
      "7-year personal property",
      pools.seven,
      "7-year MACRS",
      true,
      round2(pools.seven * share),
      (y) => macrsAnnual(remSeven, "7", y),
    ),
    row(
      "5-year personal property",
      pools.five,
      "5-year MACRS",
      true,
      round2(pools.five * share),
      (y) => macrsAnnual(remFive, "5", y),
    ),
    row(
      "Bonus depreciation (year 1)",
      eligible,
      "Year 1 only",
      true,
      totalBonus,
      (y) => (y === 0 ? totalBonus : 0),
    ),
  ];

  return rows;
}

export function runScenarioCalculation(
  inputs: ScenarioInputs | ScenarioInputsParsed,
): ScenarioResult {
  const i = inputs as ScenarioInputsParsed;
  const { totalCostBasis, landValue, depreciableBasis } = landAndDepreciable(i);
  const pools = allocatePools(depreciableBasis, i);
  const horizon = Math.max(1, Math.min(5, i.projection.horizonYears));

  const baseDepAnnual = baselineDepreciationYear(
    depreciableBasis,
    i.costSeg.buildingLifeYears,
    i.baseline.mode,
  );
  const baselineByYear = Array.from({ length: horizon }, () => baseDepAnnual);

  const { byYear: costSegByYear, bonusY1 } = costSegDepreciationByYear(
    pools,
    i,
    horizon,
  );

  const g = i.income.incomeGrowthRateAnnual / 100;

  const baselineTaxes: TaxYearBreakdown[] = [];
  const costSegTaxes: TaxYearBreakdown[] = [];
  for (let y = 1; y <= horizon; y++) {
    const gross = grossIncomeForYear(y, i, g);
    baselineTaxes.push(
      computeYearTaxes(y, gross, baselineByYear[y - 1] ?? 0, i),
    );
    costSegTaxes.push(
      computeYearTaxes(y, gross, costSegByYear[y - 1] ?? 0, i),
    );
  }

  const savingsByYear = baselineTaxes.map((b, idx) =>
    round2(b.total - costSegTaxes[idx].total),
  );
  const cumulativeByYear: number[] = [];
  let cum = 0;
  for (const s of savingsByYear) {
    cum = round2(cum + s);
    cumulativeByYear.push(cum);
  }

  const threeYearCumulative = round2(
    savingsByYear.slice(0, 3).reduce((a, b) => a + b, 0),
  );
  const fiveYearCumulative = round2(
    savingsByYear.slice(0, 5).reduce((a, b) => a + b, 0),
  );

  const r = reinvestmentRate(i) / 100;
  let balance = 0;
  let idle = 0;
  for (const s of savingsByYear) {
    balance = round2((balance + s) * (1 + r));
    idle = round2(idle + s);
  }
  const cumulativeContributions = round2(
    savingsByYear.reduce((a, b) => a + b, 0),
  );
  const gainFromCompounding = round2(balance - cumulativeContributions);
  const idleOpportunityCost = round2(balance - idle);

  const initialCash = i.cashFlow.useCustomInitialCash && i.cashFlow.customInitialCash != null
    ? i.cashFlow.customInitialCash
    : round2(
        i.financing.downPayment +
          i.financing.closingCosts +
          i.improvements.renovationCosts,
      );

  const ncf = i.cashFlow.annualNetCashFlowBeforeTax;
  const y1Save = savingsByYear[0] ?? 0;
  const baselineCoC = initialCash > 0 ? round2((ncf / initialCash) * 100) : 0;
  const withTaxCoC =
    initialCash > 0 ? round2(((ncf + y1Save) / initialCash) * 100) : 0;

  const grossY1 = grossIncomeForYear(1, i, g);
  const effectiveBase =
    grossY1 > 0 ? round2((baselineTaxes[0].total / grossY1) * 100) : 0;
  const effectiveCs =
    grossY1 > 0 ? round2((costSegTaxes[0].total / grossY1) * 100) : 0;

  const costSegRows = buildCostSegRows(
    i,
    landValue,
    depreciableBasis,
    pools,
    bonusY1,
    horizon,
  );

  const costSegMeta = buildCostSegMeta(
    i,
    totalCostBasis,
    landValue,
    depreciableBasis,
    pools,
    bonusY1,
  );

  return {
    computedAt: new Date().toISOString(),
    taxTableYear: 2026 as const,
    stateTaxScheme: i.tax.stateTaxScheme,
    disclaimers: [
      "This tool provides educational estimates only. It is not tax, legal, or investment advice.",
      "Federal tax uses TY 2026 ordinary-income brackets and standard deductions from IRS Rev. Proc. 2025-32 / IR-2025-103. State tax is either a flat rate on federal taxable income or California progressive tax on CA taxable income (CA standard deduction when you choose standard mode)—not full CA conformity.",
      "MACRS tables use published GDS percentages with a half-year convention; AMT, NIIT, passive activity limits, and material participation are not modeled.",
    ],
    property: {
      totalCostBasis,
      landValue,
      depreciableBasis,
    },
    costSegMeta,
    costSegRows,
    baseline: {
      depreciationByYear: baselineByYear,
      taxes: baselineTaxes,
      effectiveRateYear1: effectiveBase,
    },
    withCostSeg: {
      depreciationByYear: costSegByYear,
      taxes: costSegTaxes,
      effectiveRateYear1: effectiveCs,
    },
    savings: {
      byYear: savingsByYear,
      cumulativeByYear,
      threeYearCumulative,
      fiveYearCumulative,
    },
    reinvestment: {
      profile: i.reinvestment.profile,
      annualRatePercent: reinvestmentRate(i),
      futureValueEndOfHorizon: balance,
      cumulativeContributions,
      gainFromCompounding,
      idleOpportunityCost,
    },
    cashOnCash: {
      initialCashInvested: initialCash,
      baselineAnnualized: baselineCoC,
      withTaxBenefitsAnnualized: withTaxCoC,
      year1TaxSavings: y1Save,
    },
    methodology: {
      bullets: [
        "Depreciable basis = purchase price + closing + renovations − land.",
        "Baseline scenario uses straight-line depreciation on the full depreciable basis over the selected building life, unless you choose “no rental depreciation.”",
        "Cost segregation scenario allocates basis into 5-, 7-, and 15-year MACRS pools plus remaining building straight-line, with optional bonus depreciation on the personal-property pool.",
        "Federal taxable income ≈ gross ordinary income (spouses + business + passive) minus applied depreciation shield, minus standard deduction (or itemized). Tax is computed with progressive 2026 federal brackets; marginal rate is the statutory rate on the next dollar at that taxable income level.",
        "State tax: choose flat % of federal taxable, or California progressive tax on CA taxable income (estimated AGI minus CA standard or your itemized amount). Full CA conformity, credits, and PTE are not modeled.",
      ],
    },
  };
}

export const defaultScenarioInputs = (): ScenarioInputsParsed => ({
  property: {
    address: "",
    purchasePrice: 750_000,
    purchaseDate: "",
    propertyType: "single_family",
    strPlacedInServiceDate: "",
    personalUsePercent: 10,
    rentalUsePercent: 90,
  },
  financing: {
    downPayment: 150_000,
    loanAmount: 600_000,
    interestRatePercent: 6.5,
    loanTermYears: 30,
    closingCosts: 12_000,
  },
  improvements: { renovationCosts: 35_000 },
  land: { usePercent: true, landPercentOfTotal: 20, landValueAmount: 0 },
  income: {
    spouseOneIncomeYear1: 275_000,
    spouseTwoIncomeYear1: 0,
    businessIncomeLossYear1: 0,
    passiveIncome: 5_000,
    incomeGrowthRateAnnual: 5,
    year2OrdinaryIncomeOverride: null,
    year3OrdinaryIncomeOverride: null,
  },
  tax: {
    filingStatus: "married_filing_jointly",
    deductionMode: "standard",
    itemizedDeductions: 0,
    stateTaxScheme: "flat",
    stateMarginalRatePercent: 5,
    depreciationAppliesToActiveIncomePercent: 100,
  },
  costSeg: {
    buildingLifeYears: 27.5,
    allocateByDollars: false,
    basisDollarFive: 0,
    basisDollarSeven: 0,
    basisDollarFifteen: 0,
    basisDollarBuilding: 0,
    allocFiveYearPercent: 4,
    allocSevenYearPercent: 8,
    allocFifteenYearPercent: 6,
    bonusDepreciationPercent: 60,
    bonusEligibleSharePercent: 100,
  },
  baseline: { mode: "straight_line_full_improvement" },
  projection: {
    horizonYears: 5,
    incomeGrowthRateAnnual: 5,
    rentGrowthRateAnnual: 3,
    expenseGrowthRateAnnual: 2,
  },
  cashFlow: {
    annualNetCashFlowBeforeTax: 18_000,
    useCustomInitialCash: false,
    customInitialCash: null,
  },
  reinvestment: {
    annualReturnCashPercent: 4.5,
    annualReturnSp500Percent: 9,
    annualReturnPrivateCreditPercent: 10,
    profile: "sp500",
    customAnnualReturnPercent: 7,
  },
});

/** Exposed for UI (dollar prorate, summaries) — same basis as the engine. */
export function computePropertyBasisSnapshot(i: ScenarioInputsParsed) {
  return landAndDepreciable(i);
}
