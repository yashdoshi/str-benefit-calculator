export function formatUsd(n: number, opts?: { maximumFractionDigits?: number }) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: opts?.maximumFractionDigits ?? 0,
  }).format(n);
}

export function formatPct(n: number) {
  return `${n.toFixed(1)}%`;
}
