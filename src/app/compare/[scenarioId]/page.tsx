import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ComparisonSideBySide } from "@/components/calculator/calculator-charts";
import { getPrisma } from "@/lib/db";
import { parseScenarioInputs } from "@/lib/validations/scenario";
import { defaultScenarioInputs, runScenarioCalculation } from "@/lib/calc/run-scenario";
import { formatUsd } from "@/lib/format";

export default async function ComparePage({
  params,
}: {
  params: Promise<{ scenarioId: string }>;
}) {
  const { scenarioId } = await params;
  const prisma = getPrisma();
  if (!prisma) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-muted-foreground text-sm">
          Connect a database to load this comparison, or use the main calculator.
        </p>
        <Link
          href="/calculator"
          className={cn(buttonVariants(), "mt-4 inline-flex")}
        >
          Calculator
        </Link>
      </div>
    );
  }

  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
  });
  if (!scenario) notFound();

  const parsed = parseScenarioInputs(scenario.inputs);
  const inputs = parsed.ok ? parsed.data : defaultScenarioInputs();
  const result = runScenarioCalculation(inputs);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comparison focus</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Baseline vs cost segregation for{" "}
            <span className="text-foreground font-medium">{scenario.title}</span>
          </p>
        </div>
        <Link
          href={`/calculator/${scenarioId}`}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Edit scenario
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-muted-foreground text-xs font-medium">
              Baseline tax (Y1)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            {formatUsd(result.baseline.taxes[0]?.total ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-muted-foreground text-xs font-medium">
              Cost seg tax (Y1)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            {formatUsd(result.withCostSeg.taxes[0]?.total ?? 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-muted-foreground text-xs font-medium">
              Y1 savings
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">
            {formatUsd(result.savings.byYear[0] ?? 0)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tax due by scenario</CardTitle>
          <CardDescription>
            Stacked view of total tax under each modeling path across the selected horizon.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ComparisonSideBySide result={result} />
        </CardContent>
      </Card>
    </div>
  );
}
