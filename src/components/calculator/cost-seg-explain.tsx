import type { ReactNode } from "react";
import type { CostSegMeta } from "@/types/domain";
import { formatPct, formatUsd } from "@/lib/format";

function DetailBlock({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="border-border group open:bg-muted/30 rounded-lg border">
      <summary className="hover:bg-muted/50 cursor-pointer list-none px-4 py-3 font-medium transition-colors [&::-webkit-details-marker]:hidden">
        <span className="text-muted-foreground mr-2 inline-block transition-transform group-open:rotate-90">
          ▸
        </span>
        {title}
      </summary>
      <div className="text-muted-foreground border-border space-y-2 border-t px-4 py-3 text-sm leading-relaxed">
        {children}
      </div>
    </details>
  );
}

export function CostSegExplainSections({ meta }: { meta: CostSegMeta }) {
  return (
    <div className="space-y-3">
      <h3 className="text-foreground text-sm font-semibold">
        How each value is calculated
      </h3>
      <p className="text-muted-foreground text-xs">
        Educational model — not a substitute for an engineering-based cost segregation report.
      </p>

      <DetailBlock title="Total cost basis & land">
        <p>
          <strong>Total cost basis</strong> = purchase price + closing costs + renovation /
          improvement costs (from your inputs).
        </p>
        <p>
          <strong>Land value</strong> is either total cost × land % (when using %) or your
          dollar amount (capped at total cost). Land is <strong>not depreciated</strong> for
          federal income tax purposes in this model.
        </p>
        <p className="font-mono text-xs">
          Land % (effective) = {formatPct(meta.landPercentOfTotalEffective)} → land ={" "}
          {formatUsd(meta.landValue)} of {formatUsd(meta.totalCostBasis)} total.
        </p>
      </DetailBlock>

      <DetailBlock title="Depreciable basis">
        <p>
          <strong>Depreciable basis</strong> = total cost basis − land value. All MACRS pools
          and building basis below are carved from this amount (they are forced to sum to
          100% of depreciable basis in the engine).
        </p>
        <p className="font-mono text-xs">
          Depreciable = {formatUsd(meta.depreciableBasis)}
        </p>
      </DetailBlock>

      <DetailBlock title="Allocating 5 / 7 / 15 / building buckets">
        <p>
          <strong>Percent mode:</strong> 5-yr, 7-yr, and 15-yr % apply to depreciable basis;
          the <strong>building</strong> bucket is the remainder so the four buckets always
          equal depreciable basis.
        </p>
        <p>
          <strong>Dollar mode:</strong> you enter dollar targets for 5 / 7 / 15 / building.
          The engine <strong>prorates</strong> them so the four amounts sum exactly to
          depreciable basis (same proportions, scaled to 100%). If all four dollars are zero,
          the model falls back to percent mode.
        </p>
        <p className="font-mono text-xs">
          Implied % of depreciable — 5yr: {formatPct(meta.impliedPercentOfDepreciable.five)},
          7yr: {formatPct(meta.impliedPercentOfDepreciable.seven)}, 15yr:{" "}
          {formatPct(meta.impliedPercentOfDepreciable.fifteen)}, building:{" "}
          {formatPct(meta.impliedPercentOfDepreciable.building)}
        </p>
      </DetailBlock>

      <DetailBlock title="Building (straight-line)">
        <p>
          The <strong>building</strong> residual is depreciated straight-line over{" "}
          {meta.buildingLifeYears} years (residential 27.5 or nonresidential 39, per your
          selection).
        </p>
        <p className="font-mono text-xs">
          Annual building depreciation = building basis ÷ {meta.buildingLifeYears} ={" "}
          {formatUsd(meta.buildingAnnualStraightLine)} / yr
        </p>
      </DetailBlock>

      <DetailBlock title="Bonus depreciation (year 1)">
        <p>
          Eligible basis = 5-yr + 7-yr + 15-yr pool basis (personal property / land
          improvements pool). Bonus taken in year 1 = eligible × bonus % × bonus-eligible
          share %.
        </p>
        <p className="font-mono text-xs">
          Eligible pool = {formatUsd(meta.eligiblePersonalPropertyBasis)} → bonus Y1 ={" "}
          {formatUsd(meta.bonusTakenYear1)}
        </p>
        <p>
          Bonus is allocated <strong>pro-rata</strong> across the three pools; each
          pool&apos;s bonus portion is subtracted before MACRS is applied to the remainder.
        </p>
      </DetailBlock>

      <DetailBlock title="MACRS (5, 7, 15-year classes)">
        <p>
          After bonus, remaining basis in each short-life class uses{" "}
          <strong>GDS MACRS</strong> with published annual percentages ({meta.macrsConventionLabel}
          ). Year-1 row shows the sum of bonus (if any) + building SL + MACRS layer for that
          year.
        </p>
        <p className="font-mono text-xs">
          Remaining basis after bonus — 5yr: {formatUsd(meta.remainingBasisAfterBonus.five)},
          7yr: {formatUsd(meta.remainingBasisAfterBonus.seven)}, 15yr:{" "}
          {formatUsd(meta.remainingBasisAfterBonus.fifteen)}
        </p>
      </DetailBlock>
    </div>
  );
}
