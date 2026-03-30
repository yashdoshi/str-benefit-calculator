/**
 * California personal income tax (TY 2026-style progressive schedule).
 * Bracket thresholds and rates aligned with published 2026 CA tables (indexed annually).
 * Standard deduction amounts follow CA filing-status rules (differs from federal).
 * Educational estimate only — CA nonconformity, credits, AMT, and PTE are not modeled.
 */

import type { FilingStatus } from "@/types/domain";

/** 10 marginal rates from 1% through 13.3% (incl. MHSA surcharge band). */
const CA_RATES = [
  0.01, 0.02, 0.04, 0.06, 0.08, 0.093, 0.103, 0.113, 0.123, 0.133,
] as const;

/** Single / MFS / HOH — upper bounds of taxable income per bracket (same schedule in common 2026 tables). */
const CA_UPPERS_SINGLE: readonly number[] = [
  11_079, 26_264, 41_452, 57_542, 72_724, 371_479, 445_771, 742_953, 1_000_000,
];

/** MFJ — upper bounds (wider bands). */
const CA_UPPERS_MFJ: readonly number[] = [
  22_158, 52_528, 82_904, 115_084, 145_448, 742_958, 891_542, 1_000_000,
  1_485_906,
];

function uppersFor(status: FilingStatus): readonly number[] {
  if (status === "married_filing_jointly") return CA_UPPERS_MFJ;
  return CA_UPPERS_SINGLE;
}

/**
 * CA standard deduction (not the same as federal). 2026 illustrative amounts.
 */
export const CA_STANDARD_DEDUCTION_2026: Record<FilingStatus, number> = {
  single: 5_706,
  married_filing_separately: 5_706,
  head_of_household: 11_412,
  married_filing_jointly: 11_412,
};

export function caStandardDeductionFor(status: FilingStatus): number {
  return CA_STANDARD_DEDUCTION_2026[status];
}

function progressiveCaTax(taxableIncome: number, status: FilingStatus): number {
  const t = Math.max(0, taxableIncome);
  const uppers = uppersFor(status);
  let tax = 0;
  let lower = 0;
  for (let i = 0; i < CA_RATES.length; i++) {
    const upper =
      i < uppers.length ? uppers[i]! : Number.POSITIVE_INFINITY;
    const sliceTop = Math.min(t, upper);
    const slice = Math.max(0, sliceTop - lower);
    tax += slice * CA_RATES[i]!;
    lower = upper;
    if (t <= upper) break;
  }
  return Math.round(tax * 100) / 100;
}

export function caIncomeTax2026(
  taxableIncome: number,
  status: FilingStatus,
): number {
  return progressiveCaTax(taxableIncome, status);
}

export function caMarginalRate2026(
  taxableIncome: number,
  status: FilingStatus,
): number {
  const t = Math.max(0, taxableIncome);
  const uppers = uppersFor(status);
  for (let i = 0; i < uppers.length; i++) {
    if (t < uppers[i]!) return CA_RATES[i]! * 100;
  }
  return CA_RATES[CA_RATES.length - 1]! * 100;
}

export function caEffectiveRatePercent(
  stateTax: number,
  taxableIncome: number,
): number {
  if (taxableIncome <= 0) return 0;
  return Math.round((stateTax / taxableIncome) * 10_000) / 100;
}
