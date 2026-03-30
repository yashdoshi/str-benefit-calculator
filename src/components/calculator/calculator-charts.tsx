"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ScenarioResult } from "@/types/domain";
import { formatUsd } from "@/lib/format";

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover text-popover-foreground border-border rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex justify-between gap-4">
          <span>{p.name}</span>
          <span className="font-mono">{formatUsd(p.value ?? 0)}</span>
        </div>
      ))}
    </div>
  );
}

export function TaxStackedBarChart({ result }: { result: ScenarioResult }) {
  const data = result.baseline.taxes.map((b, i) => ({
    year: `Y${b.year}`,
    baselineFederal: b.federal,
    baselineState: b.state,
    segFederal: result.withCostSeg.taxes[i].federal,
    segState: result.withCostSeg.taxes[i].state,
  }));

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis dataKey="year" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            dataKey="baselineFederal"
            name="Baseline federal"
            stackId="a"
            fill="var(--color-chart-2)"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="baselineState"
            name="Baseline state"
            stackId="a"
            fill="var(--color-chart-3)"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="segFederal"
            name="Cost seg federal"
            stackId="b"
            fill="var(--color-chart-4)"
          />
          <Bar
            dataKey="segState"
            name="Cost seg state"
            stackId="b"
            fill="var(--color-chart-5)"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ComparisonSideBySide({ result }: { result: ScenarioResult }) {
  const data = result.baseline.taxes.map((b, i) => ({
    year: `Year ${b.year}`,
    baseline: b.total,
    costSeg: result.withCostSeg.taxes[i].total,
  }));

  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis dataKey="year" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="baseline" name="Tax due (baseline)" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="costSeg" name="Tax due (cost seg)" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CumulativeSavingsLine({ result }: { result: ScenarioResult }) {
  const data = result.savings.cumulativeByYear.map((c, i) => ({
    year: `Year ${i + 1}`,
    cumulative: c,
  }));

  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis dataKey="year" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line
            type="monotone"
            dataKey="cumulative"
            name="Cumulative tax savings"
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ReinvestmentLine({ result }: { result: ScenarioResult }) {
  const r = result.reinvestment.annualRatePercent / 100;
  const years = result.savings.byYear.length;
  let bal = 0;
  const data: { year: string; invested: number; idle: number }[] = [];
  for (let i = 0; i < years; i++) {
    const s = result.savings.byYear[i] ?? 0;
    bal = Math.round((bal + s) * (1 + r) * 100) / 100;
    const idle = result.savings.cumulativeByYear[i] ?? 0;
    data.push({
      year: `Year ${i + 1}`,
      invested: bal,
      idle,
    });
  }

  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis dataKey="year" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line
            type="monotone"
            dataKey="invested"
            name="Reinvested balance"
            stroke="var(--color-chart-1)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="idle"
            name="Cash only (no return)"
            stroke="var(--color-chart-3)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
