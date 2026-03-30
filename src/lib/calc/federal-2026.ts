/**
 * Tax year 2026 ordinary income brackets and standard deductions
 * per IRS IR-2025-103 / Revenue Procedure 2025-32 (Oct. 9, 2025).
 * Educational use only — not a substitute for professional tax preparation.
 */

import type { FilingStatus } from "@/types/domain";

/** Upper bounds of each bracket (taxable income). Last bucket extends to infinity. */
const BRACKET_UPPERS: Record<
  FilingStatus,
  readonly [number, number, number, number, number, number]
> = {
  single: [12_400, 50_400, 105_700, 201_775, 256_225, 640_600],
  married_filing_separately: [12_400, 50_400, 105_700, 201_775, 256_225, 640_600],
  head_of_household: [17_700, 67_450, 105_700, 201_775, 256_200, 640_600],
  married_filing_jointly: [24_800, 100_800, 211_400, 403_550, 512_450, 768_700],
};

const RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37] as const;

export const STANDARD_DEDUCTION_2026: Record<FilingStatus, number> = {
  single: 16_100,
  married_filing_separately: 16_100,
  head_of_household: 24_150,
  married_filing_jointly: 32_200,
};

export function standardDeductionFor(status: FilingStatus): number {
  return STANDARD_DEDUCTION_2026[status];
}

/**
 * Progressive ordinary income tax on taxable income (after deductions).
 */
export function federalIncomeTax2026(
  taxableIncome: number,
  status: FilingStatus,
): number {
  const t = Math.max(0, taxableIncome);
  const uppers = BRACKET_UPPERS[status];
  let tax = 0;
  let lower = 0;
  for (let i = 0; i < RATES.length; i++) {
    const upper = i < uppers.length ? uppers[i]! : Number.POSITIVE_INFINITY;
    const sliceTop = Math.min(t, upper);
    const slice = Math.max(0, sliceTop - lower);
    tax += slice * RATES[i]!;
    lower = upper;
    if (t <= upper) break;
  }
  return Math.round(tax * 100) / 100;
}

/**
 * Statutory marginal rate on the next dollar of ordinary taxable income at this level.
 */
export function federalMarginalRate2026(
  taxableIncome: number,
  status: FilingStatus,
): number {
  const t = Math.max(0, taxableIncome);
  const uppers = BRACKET_UPPERS[status];
  for (let i = 0; i < uppers.length; i++) {
    if (t < uppers[i]!) return RATES[i]! * 100;
  }
  return RATES[RATES.length - 1]! * 100;
}

export function federalEffectiveRatePercent(
  federalTax: number,
  taxableIncome: number,
): number {
  if (taxableIncome <= 0) return 0;
  return Math.round((federalTax / taxableIncome) * 10_000) / 100;
}
