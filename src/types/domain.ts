/** Traceable value: whether the user supplied it or the system estimated it */
export type ValueSource = "user" | "estimated" | "default";

export type PropertyType =
  | "single_family"
  | "condo"
  | "townhome"
  | "multi_family"
  | "other";

export type BaselineMode =
  | "straight_line_full_improvement"
  | "no_rental_depreciation";

export type ReinvestmentProfile = "cash" | "sp500" | "private_credit" | "custom";

/** IRS tax year 2026 filing statuses modeled with Rev. Proc. 2025-32 brackets */
export type FilingStatus =
  | "single"
  | "married_filing_jointly"
  | "married_filing_separately"
  | "head_of_household";

export type DeductionMode = "standard" | "itemized";

export interface ScenarioInputs {
  property: {
    address: string;
    purchasePrice: number;
    purchaseDate: string;
    propertyType: PropertyType;
    strPlacedInServiceDate: string;
    personalUsePercent: number;
    rentalUsePercent: number;
  };
  financing: {
    downPayment: number;
    loanAmount: number;
    interestRatePercent: number;
    loanTermYears: number;
    closingCosts: number;
  };
  improvements: {
    renovationCosts: number;
  };
  land: {
    usePercent: boolean;
    landPercentOfTotal: number;
    landValueAmount: number;
  };
  income: {
    spouseOneIncomeYear1: number;
    spouseTwoIncomeYear1: number;
    /** Net business / Schedule C–style ordinary income; may be negative */
    businessIncomeLossYear1: number;
    passiveIncome: number;
    incomeGrowthRateAnnual: number;
    /** If set, replaces combined ordinary income (sp1+sp2+business) for year 2 */
    year2OrdinaryIncomeOverride: number | null;
    /** If set, replaces combined ordinary income for year 3 */
    year3OrdinaryIncomeOverride: number | null;
  };
  tax: {
    filingStatus: FilingStatus;
    deductionMode: DeductionMode;
    itemizedDeductions: number;
    /** `flat`: state rate × federal taxable. `california`: CA progressive tables + CA std/itemized. */
    stateTaxScheme: "flat" | "california";
    /** Used only when stateTaxScheme is flat — applied to federal taxable income. */
    stateMarginalRatePercent: number;
    /** Portion of rental depreciation allowed to offset ordinary income in this model (0–100). */
    depreciationAppliesToActiveIncomePercent: number;
  };
  costSeg: {
    buildingLifeYears: 27.5 | 39;
    /** When false, 5/7/15 % apply to depreciable basis; building is the remainder. */
    allocateByDollars: boolean;
    /** Raw dollar targets for 5/7/15/building (prorated to match depreciable in the engine). */
    basisDollarFive: number;
    basisDollarSeven: number;
    basisDollarFifteen: number;
    basisDollarBuilding: number;
    allocFiveYearPercent: number;
    allocSevenYearPercent: number;
    allocFifteenYearPercent: number;
    bonusDepreciationPercent: number;
    /** Share of the personal-property pool that is bonus-eligible (0–100). */
    bonusEligibleSharePercent: number;
  };
  baseline: {
    mode: BaselineMode;
  };
  projection: {
    horizonYears: 1 | 3 | 5;
    incomeGrowthRateAnnual: number;
    rentGrowthRateAnnual: number;
    expenseGrowthRateAnnual: number;
  };
  cashFlow: {
    annualNetCashFlowBeforeTax: number;
    useCustomInitialCash: boolean;
    customInitialCash: number | null;
  };
  reinvestment: {
    annualReturnCashPercent: number;
    annualReturnSp500Percent: number;
    annualReturnPrivateCreditPercent: number;
    profile: ReinvestmentProfile;
    customAnnualReturnPercent: number;
  };
}

export interface CostSegRow {
  category: string;
  basis: number;
  usefulLifeLabel: string;
  annualDepreciationStraightLine?: number;
  year1Depreciation: number;
  cumulativeDepreciationByYear: number[];
  isBonusEligible: boolean;
  bonusPortionYear1: number;
}

export interface TaxYearBreakdown {
  year: number;
  /** W-2 / business / passive before depreciation shield */
  grossOrdinaryIncome: number;
  depreciationApplied: number;
  /** AGI-style amount after depreciation shield */
  adjustedGrossApprox: number;
  deductionApplied: number;
  /** Federal taxable income (after standard or itemized) */
  taxableIncomeFederal: number;
  /** Base used for state tax: federal taxable (flat mode) or CA taxable (CA mode). */
  taxableIncomeState: number;
  federal: number;
  state: number;
  total: number;
  /** Federal statutory marginal rate on the next dollar (2026 brackets) */
  marginalRateFederalPercent: number;
  /** State marginal: flat % or CA statutory rate on next dollar of state taxable */
  marginalRateStatePercent: number;
  /** Federal tax ÷ federal taxable (0 if no taxable income) */
  effectiveFederalRateOnTaxablePercent: number;
  /** State tax ÷ state taxable base (0 if none) */
  effectiveStateRateOnStateTaxablePercent: number;
}

/** Traceability for the cost seg tab — how pools and depreciation were derived */
export interface CostSegMeta {
  allocationMode: "percent" | "dollar";
  totalCostBasis: number;
  landValue: number;
  /** Land ÷ total cost × 100 */
  landPercentOfTotalEffective: number;
  depreciableBasis: number;
  pools: {
    five: number;
    seven: number;
    fifteen: number;
    building: number;
  };
  impliedPercentOfDepreciable: {
    five: number;
    seven: number;
    fifteen: number;
    building: number;
  };
  buildingLifeYears: number;
  bonusDepreciationPercent: number;
  bonusEligibleSharePercent: number;
  eligiblePersonalPropertyBasis: number;
  bonusTakenYear1: number;
  bonusPortionPerPoolYear1: { five: number; seven: number; fifteen: number };
  remainingBasisAfterBonus: { five: number; seven: number; fifteen: number };
  buildingAnnualStraightLine: number;
  macrsConventionLabel: string;
}

export interface ScenarioResult {
  computedAt: string;
  taxTableYear: 2026;
  /** Mirrors inputs — drives labels in the tax comparison table */
  stateTaxScheme: "flat" | "california";
  disclaimers: string[];
  property: {
    totalCostBasis: number;
    landValue: number;
    depreciableBasis: number;
  };
  costSegMeta: CostSegMeta;
  costSegRows: CostSegRow[];
  baseline: {
    depreciationByYear: number[];
    taxes: TaxYearBreakdown[];
    effectiveRateYear1: number;
  };
  withCostSeg: {
    depreciationByYear: number[];
    taxes: TaxYearBreakdown[];
    effectiveRateYear1: number;
  };
  savings: {
    byYear: number[];
    cumulativeByYear: number[];
    threeYearCumulative: number;
    fiveYearCumulative: number;
  };
  reinvestment: {
    profile: ReinvestmentProfile;
    annualRatePercent: number;
    futureValueEndOfHorizon: number;
    cumulativeContributions: number;
    gainFromCompounding: number;
    idleOpportunityCost: number;
  };
  cashOnCash: {
    initialCashInvested: number;
    baselineAnnualized: number;
    withTaxBenefitsAnnualized: number;
    year1TaxSavings: number;
  };
  methodology: {
    bullets: string[];
  };
}

export interface PropertyEstimateResult {
  landPercentSuggested: number;
  allocFiveYearPercent: number;
  allocSevenYearPercent: number;
  allocFifteenYearPercent: number;
  rationale: string[];
}
