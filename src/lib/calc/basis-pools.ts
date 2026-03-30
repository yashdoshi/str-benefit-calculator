import type { ScenarioInputsParsed } from "@/lib/validations/scenario";

export type DepreciablePoolBasis = {
  five: number;
  seven: number;
  fifteen: number;
  building: number;
};

/**
 * Scale 5/7/15/building basis amounts so they sum exactly to `depreciable`.
 * Remaining rounding error is applied to the building bucket.
 */
export function prorateDepreciablePools(
  depreciable: number,
  raw: DepreciablePoolBasis,
): DepreciablePoolBasis {
  const sum = raw.five + raw.seven + raw.fifteen + raw.building;
  if (depreciable <= 0) {
    return { five: 0, seven: 0, fifteen: 0, building: 0 };
  }
  if (sum <= 0) {
    return { five: 0, seven: 0, fifteen: 0, building: Math.round(depreciable * 100) / 100 };
  }
  const k = depreciable / sum;
  const five = Math.round(raw.five * k * 100) / 100;
  const seven = Math.round(raw.seven * k * 100) / 100;
  const fifteen = Math.round(raw.fifteen * k * 100) / 100;
  let building = Math.round(raw.building * k * 100) / 100;
  const total = five + seven + fifteen + building;
  const drift = Math.round((depreciable - total) * 100) / 100;
  building = Math.round((building + drift) * 100) / 100;
  return { five, seven, fifteen, building };
}

export function poolsFromPercents(
  depreciable: number,
  allocFivePct: number,
  allocSevenPct: number,
  allocFifteenPct: number,
): DepreciablePoolBasis {
  const five = Math.round(((depreciable * allocFivePct) / 100) * 100) / 100;
  const seven = Math.round(((depreciable * allocSevenPct) / 100) * 100) / 100;
  const fifteen = Math.round(((depreciable * allocFifteenPct) / 100) * 100) / 100;
  const building = Math.round(Math.max(0, depreciable - five - seven - fifteen) * 100) / 100;
  return { five, seven, fifteen, building };
}

/** Initialize dollar fields from current percentage allocation. */
export function dollarBasesFromPercents(
  depreciable: number,
  i: Pick<
    ScenarioInputsParsed["costSeg"],
    | "allocFiveYearPercent"
    | "allocSevenYearPercent"
    | "allocFifteenYearPercent"
  >,
): DepreciablePoolBasis {
  return poolsFromPercents(
    depreciable,
    i.allocFiveYearPercent,
    i.allocSevenYearPercent,
    i.allocFifteenYearPercent,
  );
}
