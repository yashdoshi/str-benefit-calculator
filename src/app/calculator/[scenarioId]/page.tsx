import { notFound } from "next/navigation";
import { CalculatorClient } from "@/components/calculator/calculator-client";
import { getPrisma } from "@/lib/db";
import { parseScenarioInputs } from "@/lib/validations/scenario";
import { defaultScenarioInputs } from "@/lib/calc/run-scenario";

export default async function SavedCalculatorPage({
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
          Database not configured. Set{" "}
          <code className="bg-muted rounded px-1 py-0.5 text-xs">DATABASE_URL</code> to
          load saved scenarios. Open a new worksheet on{" "}
          <a href="/calculator" className="text-primary underline">
            /calculator
          </a>
          .
        </p>
      </div>
    );
  }

  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
  });
  if (!scenario) notFound();

  const parsed = parseScenarioInputs(scenario.inputs);
  const initialInputs = parsed.ok ? parsed.data : defaultScenarioInputs();

  return (
    <CalculatorClient scenarioId={scenario.id} initialInputs={initialInputs} />
  );
}
