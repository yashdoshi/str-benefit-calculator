"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useMemo, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ComparisonSideBySide,
  CumulativeSavingsLine,
  ReinvestmentLine,
  TaxStackedBarChart,
} from "@/components/calculator/calculator-charts";
import { CostSegExplainSections } from "@/components/calculator/cost-seg-explain";
import { ExplainTooltip } from "@/components/calculator/explain-tooltip";
import { dollarBasesFromPercents, prorateDepreciablePools } from "@/lib/calc/basis-pools";
import {
  computePropertyBasisSnapshot,
  defaultScenarioInputs,
  runScenarioCalculation,
} from "@/lib/calc/run-scenario";
import { standardDeductionFor } from "@/lib/calc/federal-2026";
import { formatPct, formatUsd } from "@/lib/format";
import {
  scenarioInputsSchema,
  type ScenarioInputsParsed,
} from "@/lib/validations/scenario";
import type { ScenarioResult } from "@/types/domain";

const steps = [
  { id: "property", label: "Property" },
  { id: "financing", label: "Financing" },
  { id: "land", label: "Land & cost seg" },
  { id: "income", label: "Income & tax" },
  { id: "projection", label: "Horizon" },
] as const;

function computeResult(values: ScenarioInputsParsed): {
  result: ScenarioResult | null;
  error: string | null;
} {
  const parsed = scenarioInputsSchema.safeParse(values);
  if (!parsed.success) {
    return { result: null, error: parsed.error.message };
  }
  if (!parsed.data.costSeg.allocateByDollars) {
    const alloc =
      parsed.data.costSeg.allocFiveYearPercent +
      parsed.data.costSeg.allocSevenYearPercent +
      parsed.data.costSeg.allocFifteenYearPercent;
    if (alloc > 100) {
      return {
        result: null,
        error: "5/7/15-year allocations cannot exceed 100% in aggregate.",
      };
    }
  }
  return { result: runScenarioCalculation(parsed.data), error: null };
}

export function CalculatorClient({
  scenarioId: initialScenarioId,
  initialInputs,
}: {
  scenarioId?: string;
  initialInputs?: ScenarioInputsParsed;
}) {
  const router = useRouter();
  const [scenarioId, setScenarioId] = useState<string | undefined>(
    initialScenarioId,
  );
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<string>("property");

  const form = useForm<ScenarioInputsParsed>({
    resolver: zodResolver(
      scenarioInputsSchema,
    ) as Resolver<ScenarioInputsParsed>,
    defaultValues: initialInputs ?? defaultScenarioInputs(),
    mode: "onChange",
  });

  const watched = useWatch({ control: form.control });
  const { result, error } = useMemo(
    () => computeResult(watched as ScenarioInputsParsed),
    [watched],
  );

  const applyEstimate = useCallback(async () => {
    const address = form.getValues("property.address");
    const propertyType = form.getValues("property.propertyType");
    const res = await fetch("/api/property-estimate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, propertyType }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSaveMsg(data.error ?? "Estimate failed");
      return;
    }
    const e = data.estimate;
    form.setValue("land.landPercentOfTotal", e.landPercentSuggested);
    form.setValue("land.usePercent", true);
    form.setValue("costSeg.allocFiveYearPercent", e.allocFiveYearPercent);
    form.setValue("costSeg.allocSevenYearPercent", e.allocSevenYearPercent);
    form.setValue("costSeg.allocFifteenYearPercent", e.allocFifteenYearPercent);
    setSaveMsg("Applied mock estimate — review and override as needed.");
  }, [form]);

  const saveScenario = useCallback(async () => {
    const values = form.getValues();
    const parsed = scenarioInputsSchema.safeParse(values);
    if (!parsed.success) {
      setSaveMsg("Fix validation errors before saving.");
      return;
    }
    setSaveMsg(null);
    if (scenarioId) {
      const res = await fetch(`/api/scenarios/${scenarioId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs: parsed.data, saveVersion: true, status: "SAVED" }),
      });
      if (!res.ok) {
        const j = await res.json();
        setSaveMsg(j.error ?? "Save failed");
        return;
      }
      setSaveMsg("Saved with new version snapshot.");
      router.refresh();
      return;
    }
    const res = await fetch("/api/scenarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: parsed.data, status: "SAVED" }),
    });
    const j = await res.json();
    if (!res.ok) {
      setSaveMsg(j.error ?? "Save failed");
      return;
    }
    setScenarioId(j.scenarioId);
    router.push(`/calculator/${j.scenarioId}`);
  }, [form, router, scenarioId]);

  const cloneScenario = useCallback(async () => {
    const values = form.getValues();
    const res = await fetch("/api/scenarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parentScenarioId: scenarioId,
        inputs: values,
        title: "Cloned scenario",
        status: "DRAFT",
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setSaveMsg(j.error ?? "Clone failed");
      return;
    }
    router.push(`/calculator/${j.scenarioId}`);
  }, [form, router, scenarioId]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 lg:flex-row lg:items-start">
      <nav className="border-border bg-card flex shrink-0 flex-row gap-1 overflow-x-auto rounded-lg border p-1 lg:w-44 lg:flex-col">
        {steps.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveStep(s.id)}
            className={`rounded-md px-3 py-2 text-left text-sm transition-colors ${
              activeStep === s.id
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-normal">
            Estimates only — not tax advice
          </Badge>
          {scenarioId ? (
            <Link
              href={`/compare/${scenarioId}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Comparison layout
            </Link>
          ) : null}
          <Button variant="outline" size="sm" type="button" onClick={applyEstimate}>
            Apply address estimate
          </Button>
          <Button size="sm" type="button" onClick={saveScenario}>
            Save scenario
          </Button>
          {scenarioId ? (
            <Button variant="secondary" size="sm" type="button" onClick={cloneScenario}>
              Clone
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" type="button" onClick={() => window.print()}>
            Print summary
          </Button>
        </div>
        {saveMsg ? (
          <p className="text-muted-foreground text-sm">{saveMsg}</p>
        ) : null}
        {error ? (
          <p className="text-destructive text-sm">{error}</p>
        ) : null}

        <div className="print:hidden">
          {activeStep === "property" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  Property
                  <ExplainTooltip
                    label="Property inputs"
                    detail="Purchase and STR timing drive depreciable basis and placed-in-service assumptions in this educational model."
                  />
                </CardTitle>
                <CardDescription>Address and acquisition details.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-2">
                  <Label htmlFor="address">Property address</Label>
                  <Input id="address" {...form.register("property.address")} />
                </div>
                <div className="space-y-2">
                  <Label>Purchase price</Label>
                  <Input
                    type="number"
                    {...form.register("property.purchasePrice", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Purchase date</Label>
                  <Input type="date" {...form.register("property.purchaseDate")} />
                </div>
                <div className="space-y-2">
                  <Label>Property type</Label>
                  <Select
                    value={form.watch("property.propertyType")}
                    onValueChange={(v) =>
                      form.setValue(
                        "property.propertyType",
                        v as ScenarioInputsParsed["property"]["propertyType"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single_family">Single family</SelectItem>
                      <SelectItem value="condo">Condo</SelectItem>
                      <SelectItem value="townhome">Townhome</SelectItem>
                      <SelectItem value="multi_family">Multi-family</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>STR placed in service</Label>
                  <Input
                    type="date"
                    {...form.register("property.strPlacedInServiceDate")}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Personal use %</Label>
                  <Input
                    type="number"
                    {...form.register("property.personalUsePercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Rental use %</Label>
                  <Input
                    type="number"
                    {...form.register("property.rentalUsePercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {activeStep === "financing" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Financing & improvements</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Down payment</Label>
                  <Input
                    type="number"
                    {...form.register("financing.downPayment", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Loan amount</Label>
                  <Input
                    type="number"
                    {...form.register("financing.loanAmount", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Interest rate %</Label>
                  <Input
                    type="number"
                    step="0.01"
                    {...form.register("financing.interestRatePercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Loan term (years)</Label>
                  <Input
                    type="number"
                    {...form.register("financing.loanTermYears", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Closing costs</Label>
                  <Input
                    type="number"
                    {...form.register("financing.closingCosts", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Renovation / improvements</Label>
                  <Input
                    type="number"
                    {...form.register("improvements.renovationCosts", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {activeStep === "land" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Land & cost segregation</CardTitle>
                <CardDescription>
                  Override any estimated split. Building life applies to the residual
                  structure bucket.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center justify-between sm:col-span-2">
                  <Label>Land as % of total cost</Label>
                  <Switch
                    checked={form.watch("land.usePercent")}
                    onCheckedChange={(c) => form.setValue("land.usePercent", c)}
                  />
                </div>
                {form.watch("land.usePercent") ? (
                  <div className="space-y-2">
                    <Label>Land %</Label>
                    <Input
                      type="number"
                      {...form.register("land.landPercentOfTotal", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Land value ($)</Label>
                    <Input
                      type="number"
                      {...form.register("land.landValueAmount", { valueAsNumber: true })}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Building life</Label>
                  <Select
                    value={String(form.watch("costSeg.buildingLifeYears"))}
                    onValueChange={(v) =>
                      form.setValue(
                        "costSeg.buildingLifeYears",
                        Number(v) as 27.5 | 39,
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="27.5">27.5 years (residential)</SelectItem>
                      <SelectItem value="39">39 years (commercial)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>5-year allocation %</Label>
                  <Input
                    type="number"
                    disabled={form.watch("costSeg.allocateByDollars")}
                    {...form.register("costSeg.allocFiveYearPercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>7-year allocation %</Label>
                  <Input
                    type="number"
                    disabled={form.watch("costSeg.allocateByDollars")}
                    {...form.register("costSeg.allocSevenYearPercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>15-year allocation %</Label>
                  <Input
                    type="number"
                    disabled={form.watch("costSeg.allocateByDollars")}
                    {...form.register("costSeg.allocFifteenYearPercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="flex flex-col gap-2 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Allocate depreciable basis by dollars (vs %)</Label>
                    <Switch
                      checked={form.watch("costSeg.allocateByDollars")}
                      onCheckedChange={(c) => {
                        form.setValue("costSeg.allocateByDollars", c);
                        if (c) {
                          const parsed = scenarioInputsSchema.safeParse(
                            form.getValues(),
                          );
                          if (parsed.success) {
                            const dep = computePropertyBasisSnapshot(
                              parsed.data,
                            ).depreciableBasis;
                            const d = dollarBasesFromPercents(
                              dep,
                              parsed.data.costSeg,
                            );
                            form.setValue("costSeg.basisDollarFive", d.five);
                            form.setValue("costSeg.basisDollarSeven", d.seven);
                            form.setValue("costSeg.basisDollarFifteen", d.fifteen);
                            form.setValue(
                              "costSeg.basisDollarBuilding",
                              d.building,
                            );
                          }
                        }
                      }}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Dollar mode: enter targets for 5/7/15/building, then use{" "}
                    <strong>Prorate to 100%</strong> so they match depreciable basis. If all
                    four are zero, the model uses % mode.
                  </p>
                </div>
                {form.watch("costSeg.allocateByDollars") ? (
                  <>
                    <div className="space-y-2">
                      <Label>5-yr basis ($)</Label>
                      <Input
                        type="number"
                        {...form.register("costSeg.basisDollarFive", {
                          valueAsNumber: true,
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>7-yr basis ($)</Label>
                      <Input
                        type="number"
                        {...form.register("costSeg.basisDollarSeven", {
                          valueAsNumber: true,
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>15-yr basis ($)</Label>
                      <Input
                        type="number"
                        {...form.register("costSeg.basisDollarFifteen", {
                          valueAsNumber: true,
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Building basis ($)</Label>
                      <Input
                        type="number"
                        {...form.register("costSeg.basisDollarBuilding", {
                          valueAsNumber: true,
                        })}
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:col-span-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-fit"
                        onClick={() => {
                          const parsed = scenarioInputsSchema.safeParse(
                            form.getValues(),
                          );
                          if (!parsed.success) return;
                          const dep = computePropertyBasisSnapshot(
                            parsed.data,
                          ).depreciableBasis;
                          const p = prorateDepreciablePools(dep, {
                            five: parsed.data.costSeg.basisDollarFive,
                            seven: parsed.data.costSeg.basisDollarSeven,
                            fifteen: parsed.data.costSeg.basisDollarFifteen,
                            building: parsed.data.costSeg.basisDollarBuilding,
                          });
                          form.setValue("costSeg.basisDollarFive", p.five);
                          form.setValue("costSeg.basisDollarSeven", p.seven);
                          form.setValue("costSeg.basisDollarFifteen", p.fifteen);
                          form.setValue("costSeg.basisDollarBuilding", p.building);
                        }}
                      >
                        Prorate pool $ to 100% of depreciable basis
                      </Button>
                      {(() => {
                        const parsed = scenarioInputsSchema.safeParse(
                          form.getValues(),
                        );
                        if (!parsed.success) return null;
                        const dep = computePropertyBasisSnapshot(
                          parsed.data,
                        ).depreciableBasis;
                        const sum =
                          parsed.data.costSeg.basisDollarFive +
                          parsed.data.costSeg.basisDollarSeven +
                          parsed.data.costSeg.basisDollarFifteen +
                          parsed.data.costSeg.basisDollarBuilding;
                        return (
                          <p className="text-muted-foreground text-xs">
                            Pool sum: {formatUsd(sum)} · Depreciable target:{" "}
                            {formatUsd(dep)}
                            {Math.abs(sum - dep) > 1 ? (
                              <span className="text-amber-600 dark:text-amber-400">
                                {" "}
                                — click Prorate to align.
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {" "}
                                — aligned (engine still normalizes on calculate).
                              </span>
                            )}
                          </p>
                        );
                      })()}
                    </div>
                  </>
                ) : null}
                <div className="space-y-2">
                  <Label>Bonus depreciation %</Label>
                  <Input
                    type="number"
                    {...form.register("costSeg.bonusDepreciationPercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Bonus-eligible share of personal-property pool %</Label>
                  <Input
                    type="number"
                    {...form.register("costSeg.bonusEligibleSharePercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <Label>Baseline comparison</Label>
                  <Select
                    value={form.watch("baseline.mode")}
                    onValueChange={(v) =>
                      form.setValue(
                        "baseline.mode",
                        v as ScenarioInputsParsed["baseline"]["mode"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="straight_line_full_improvement">
                        Straight-line on full depreciable basis (no study)
                      </SelectItem>
                      <SelectItem value="no_rental_depreciation">
                        No rental depreciation against wages (conservative)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          )}

          {activeStep === "income" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Income & tax</CardTitle>
                <CardDescription>
                  Ordinary income is split for clarity. Federal tax uses{" "}
                  <strong>2026</strong> brackets (Rev. Proc. 2025-32) after standard or
                  itemized deduction. TY 2026 standard deduction for your filing status:{" "}
                  {formatUsd(standardDeductionFor(form.watch("tax.filingStatus")))}.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Spouse 1 — wages / ordinary (Y1)</Label>
                  <Input
                    type="number"
                    {...form.register("income.spouseOneIncomeYear1", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Spouse 2 — wages / ordinary (Y1)</Label>
                  <Input
                    type="number"
                    {...form.register("income.spouseTwoIncomeYear1", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Business income or loss (Y1, e.g. Schedule C net)</Label>
                  <Input
                    type="number"
                    {...form.register("income.businessIncomeLossYear1", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Passive / other ordinary (Y1+)</Label>
                  <Input
                    type="number"
                    {...form.register("income.passiveIncome", { valueAsNumber: true })}
                  />
                  <p className="text-muted-foreground text-xs">
                    Added each year; not grown by the income growth % unless you override
                    years below.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Income growth % (on spouse + business components)</Label>
                  <Input
                    type="number"
                    {...form.register("income.incomeGrowthRateAnnual", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Year 2 — combined ordinary override</Label>
                  <Input
                    type="number"
                    placeholder="Empty = grow spouse 1+2+business from Y1"
                    value={form.watch("income.year2OrdinaryIncomeOverride") ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      form.setValue(
                        "income.year2OrdinaryIncomeOverride",
                        raw === "" ? null : Number(raw),
                        { shouldValidate: true, shouldDirty: true },
                      );
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Year 3 — combined ordinary override</Label>
                  <Input
                    type="number"
                    placeholder="Empty = growth path from Y1"
                    value={form.watch("income.year3OrdinaryIncomeOverride") ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      form.setValue(
                        "income.year3OrdinaryIncomeOverride",
                        raw === "" ? null : Number(raw),
                        { shouldValidate: true, shouldDirty: true },
                      );
                    }}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Filing status (2026 tables)</Label>
                  <Select
                    value={form.watch("tax.filingStatus")}
                    onValueChange={(v) =>
                      form.setValue(
                        "tax.filingStatus",
                        v as ScenarioInputsParsed["tax"]["filingStatus"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Single</SelectItem>
                      <SelectItem value="married_filing_jointly">
                        Married filing jointly
                      </SelectItem>
                      <SelectItem value="married_filing_separately">
                        Married filing separately
                      </SelectItem>
                      <SelectItem value="head_of_household">
                        Head of household
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Deduction</Label>
                  <Select
                    value={form.watch("tax.deductionMode")}
                    onValueChange={(v) =>
                      form.setValue(
                        "tax.deductionMode",
                        v as ScenarioInputsParsed["tax"]["deductionMode"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="standard">Standard (2026 amount)</SelectItem>
                      <SelectItem value="itemized">Itemized (enter amount)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.watch("tax.deductionMode") === "itemized" ? (
                  <div className="space-y-2">
                    <Label>Itemized deductions ($)</Label>
                    <Input
                      type="number"
                      {...form.register("tax.itemizedDeductions", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                ) : null}
                <div className="space-y-2 sm:col-span-2">
                  <Label>State income tax</Label>
                  <Select
                    value={form.watch("tax.stateTaxScheme")}
                    onValueChange={(v) =>
                      form.setValue(
                        "tax.stateTaxScheme",
                        v as ScenarioInputsParsed["tax"]["stateTaxScheme"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="flat">
                        Flat % × federal taxable income
                      </SelectItem>
                      <SelectItem value="california">
                        California (2026-style progressive + CA standard deduction)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-muted-foreground text-xs">
                    California mode uses CA brackets and CA standard deduction (or your
                    itemized $ as a simplified CA deduction). Not full FTB conformity.
                  </p>
                </div>
                {form.watch("tax.stateTaxScheme") === "flat" ? (
                  <div className="space-y-2">
                    <Label>State rate % (of federal taxable)</Label>
                    <Input
                      type="number"
                      {...form.register("tax.stateMarginalRatePercent", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                ) : null}
                <div className="space-y-2">
                  <Label>Depreciation shield vs ordinary income %</Label>
                  <Input
                    type="number"
                    {...form.register("tax.depreciationAppliesToActiveIncomePercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {activeStep === "projection" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Horizon & cash flow</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Analysis horizon</Label>
                  <Select
                    value={String(form.watch("projection.horizonYears"))}
                    onValueChange={(v) =>
                      form.setValue(
                        "projection.horizonYears",
                        Number(v) as 1 | 3 | 5,
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 year</SelectItem>
                      <SelectItem value="3">3 years</SelectItem>
                      <SelectItem value="5">5 years</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Projection income growth %</Label>
                  <Input
                    type="number"
                    {...form.register("projection.incomeGrowthRateAnnual", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Annual net cash flow (before tax)</Label>
                  <Input
                    type="number"
                    {...form.register("cashFlow.annualNetCashFlowBeforeTax", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label>Custom initial cash invested</Label>
                  <Switch
                    checked={form.watch("cashFlow.useCustomInitialCash")}
                    onCheckedChange={(c) =>
                      form.setValue("cashFlow.useCustomInitialCash", c)
                    }
                  />
                </div>
                {form.watch("cashFlow.useCustomInitialCash") ? (
                  <div className="space-y-2">
                    <Label>Initial cash ($)</Label>
                    <Input
                      type="number"
                      value={form.watch("cashFlow.customInitialCash") ?? ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        form.setValue(
                          "cashFlow.customInitialCash",
                          raw === "" ? null : Number(raw),
                          { shouldValidate: true, shouldDirty: true },
                        );
                      }}
                    />
                  </div>
                ) : null}
                <div className="space-y-2">
                  <Label>Reinvestment profile</Label>
                  <Select
                    value={form.watch("reinvestment.profile")}
                    onValueChange={(v) =>
                      form.setValue(
                        "reinvestment.profile",
                        v as ScenarioInputsParsed["reinvestment"]["profile"],
                      )
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">High-yield cash</SelectItem>
                      <SelectItem value="sp500">Broad index (illustrative)</SelectItem>
                      <SelectItem value="private_credit">Private credit (illustrative)</SelectItem>
                      <SelectItem value="custom">Custom return</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Custom annual return %</Label>
                  <Input
                    type="number"
                    {...form.register("reinvestment.customAnnualReturnPercent", {
                      valueAsNumber: true,
                    })}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <Tabs defaultValue="overview" className="print:block">
          <TabsList className="print:hidden flex flex-wrap">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="costseg">Cost seg table</TabsTrigger>
            <TabsTrigger value="tax">Tax comparison</TabsTrigger>
            <TabsTrigger value="reinvest">Reinvestment</TabsTrigger>
            <TabsTrigger value="coc">Cash-on-cash</TabsTrigger>
            <TabsTrigger value="method">Methodology</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="space-y-4">
            {result ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <SummaryCard
                    title="Tax due (baseline)"
                    value={formatUsd(result.baseline.taxes[0]?.total ?? 0)}
                    hint="2026 federal brackets + state flat rate on federal taxable income."
                  />
                  <SummaryCard
                    title="Tax due (cost seg)"
                    value={formatUsd(result.withCostSeg.taxes[0]?.total ?? 0)}
                  />
                  <SummaryCard
                    title="Year 1 tax savings"
                    value={formatUsd(result.savings.byYear[0] ?? 0)}
                  />
                  <SummaryCard
                    title="3-year cumulative savings"
                    value={formatUsd(result.savings.threeYearCumulative)}
                  />
                </div>
                <ComparisonSideBySide result={result} />
                <CumulativeSavingsLine result={result} />
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Enter valid inputs to see charts.</p>
            )}
          </TabsContent>
          <TabsContent value="costseg" className="space-y-6">
            {result ? (
              <>
                <CostSegTable
                  rows={result.costSegRows}
                  meta={result.costSegMeta}
                />
                <CostSegExplainSections meta={result.costSegMeta} />
              </>
            ) : null}
          </TabsContent>
          <TabsContent value="tax" className="space-y-4">
            {result ? (
              <>
                <TaxStackedBarChart result={result} />
                <TaxTable
                  baseline={result.baseline.taxes}
                  costSeg={result.withCostSeg.taxes}
                  stateTaxScheme={result.stateTaxScheme}
                />
              </>
            ) : null}
          </TabsContent>
          <TabsContent value="reinvest" className="space-y-4">
            {result ? (
              <>
                <ReinvestmentLine result={result} />
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Reinvestment summary</CardTitle>
                  </CardHeader>
                  <CardContent className="text-muted-foreground grid gap-2 text-sm">
                    <p>
                      Ending balance (reinvested):{" "}
                      <span className="text-foreground font-medium">
                        {formatUsd(result.reinvestment.futureValueEndOfHorizon)}
                      </span>
                    </p>
                    <p>
                      Gain from compounding:{" "}
                      {formatUsd(result.reinvestment.gainFromCompounding)}
                    </p>
                    <p>
                      Opportunity cost vs idle cash:{" "}
                      {formatUsd(result.reinvestment.idleOpportunityCost)}
                    </p>
                    <p>
                      Assumed annual return:{" "}
                      {formatPct(result.reinvestment.annualRatePercent)}
                    </p>
                  </CardContent>
                </Card>
              </>
            ) : null}
          </TabsContent>
          <TabsContent value="coc">
            {result ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Cash-on-cash</CardTitle>
                  <CardDescription>
                    Uses year 1 tax savings plus your entered net cash flow.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  <Row
                    k="Initial cash invested"
                    v={formatUsd(result.cashOnCash.initialCashInvested)}
                  />
                  <Row
                    k="Baseline CoC (pre-tax cash only)"
                    v={formatPct(result.cashOnCash.baselineAnnualized)}
                  />
                  <Row
                    k="Adjusted CoC (includes Y1 tax benefit)"
                    v={formatPct(result.cashOnCash.withTaxBenefitsAnnualized)}
                  />
                </CardContent>
              </Card>
            ) : null}
          </TabsContent>
          <TabsContent value="method">
            {result ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Methodology & disclaimers</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                    {result.disclaimers.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                    {result.methodology.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </TabsContent>
        </Tabs>
      </div>

      <aside className="border-border bg-card print:hidden sticky top-20 hidden h-fit w-full max-w-sm shrink-0 rounded-xl border p-4 lg:block">
        <h3 className="text-sm font-semibold">Live summary</h3>
        <Separator className="my-3" />
        {result ? (
          <ScrollArea className="h-[calc(100vh-12rem)] pr-3">
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                Depreciable basis{" "}
                <span className="text-foreground font-medium">
                  {formatUsd(result.property.depreciableBasis)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Y1 depreciation — baseline{" "}
                <span className="text-foreground font-medium">
                  {formatUsd(result.baseline.depreciationByYear[0] ?? 0)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Y1 depreciation — cost seg{" "}
                <span className="text-foreground font-medium">
                  {formatUsd(result.withCostSeg.depreciationByYear[0] ?? 0)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Effective rate Y1 — baseline{" "}
                <span className="text-foreground font-medium">
                  {formatPct(result.baseline.effectiveRateYear1)}
                </span>{" "}
                <span className="text-xs">(total tax ÷ gross ordinary)</span>
              </p>
              <p className="text-muted-foreground">
                Effective rate Y1 — cost seg{" "}
                <span className="text-foreground font-medium">
                  {formatPct(result.withCostSeg.effectiveRateYear1)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Marginal fed Y1 — baseline{" "}
                <span className="text-foreground font-medium">
                  {formatPct(result.baseline.taxes[0]?.marginalRateFederalPercent ?? 0)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Marginal fed Y1 — cost seg{" "}
                <span className="text-foreground font-medium">
                  {formatPct(result.withCostSeg.taxes[0]?.marginalRateFederalPercent ?? 0)}
                </span>
              </p>
              <p className="text-muted-foreground">
                {form.watch("projection.horizonYears")}-year cumulative savings{" "}
                <span className="text-foreground font-medium">
                  {formatUsd(
                    result.savings.cumulativeByYear[
                      form.watch("projection.horizonYears") - 1
                    ] ?? 0,
                  )}
                </span>
              </p>
            </div>
          </ScrollArea>
        ) : (
          <p className="text-muted-foreground text-sm">Waiting for valid inputs…</p>
        )}
      </aside>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-muted-foreground text-xs font-medium">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xl font-semibold tracking-tight">{value}</p>
        {hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}

function CostSegTable({
  rows,
  meta,
}: {
  rows: ScenarioResult["costSegRows"];
  meta: ScenarioResult["costSegMeta"];
}) {
  const poolSum =
    meta.pools.five +
    meta.pools.seven +
    meta.pools.fifteen +
    meta.pools.building;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Cost segregation breakdown</CardTitle>
        <CardDescription>
          Pool basis ({meta.allocationMode === "dollar" ? "dollar targets, normalized" : "% of depreciable"}) sums to{" "}
          <strong>{formatUsd(poolSum)}</strong> = depreciable{" "}
          <strong>{formatUsd(meta.depreciableBasis)}</strong>
          {meta.landValue > 0 ? (
            <>
              {" "}
              + land {formatUsd(meta.landValue)} = total cost {formatUsd(meta.totalCostBasis)}
            </>
          ) : null}
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-muted-foreground border-b">
              <th className="py-2 pr-2">Category</th>
              <th className="py-2 pr-2">Basis</th>
              <th className="py-2 pr-2">Life</th>
              <th className="py-2 pr-2">Year 1 dep</th>
              <th className="py-2">Cumulative (end)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={`${r.category}-${idx}`} className="border-border border-b">
                <td className="py-2 pr-2">{r.category}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(r.basis)}</td>
                <td className="py-2 pr-2">{r.usefulLifeLabel}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(r.year1Depreciation)}</td>
                <td className="py-2 font-mono">
                  {formatUsd(
                    r.cumulativeDepreciationByYear[
                      r.cumulativeDepreciationByYear.length - 1
                    ] ?? 0,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function TaxYearDetailTable({
  title,
  description,
  rows,
  stateTaxScheme,
}: {
  title: string;
  description: string;
  rows: ScenarioResult["baseline"]["taxes"];
  stateTaxScheme: ScenarioResult["stateTaxScheme"];
}) {
  const stLabel =
    stateTaxScheme === "california" ? "St. taxable (CA)" : "St. taxable (= fed.)";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="text-foreground w-full min-w-[1000px] text-left text-sm">
          <thead>
            <tr className="text-muted-foreground border-b">
              <th className="py-2 pr-2">Year</th>
              <th className="py-2 pr-2">Gross ordinary</th>
              <th className="py-2 pr-2">AGI (est.)</th>
              <th className="py-2 pr-2">Fed. ded.</th>
              <th className="py-2 pr-2">Fed. taxable</th>
              <th className="py-2 pr-2">{stLabel}</th>
              <th className="py-2 pr-2">Fed. tax</th>
              <th className="py-2 pr-2">Marg. fed</th>
              <th className="py-2 pr-2">Eff. fed</th>
              <th className="py-2 pr-2">State tax</th>
              <th className="py-2 pr-2">Marg. st</th>
              <th className="py-2 pr-2">Eff. st</th>
              <th className="py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.year} className="border-border border-b">
                <td className="py-2 pr-2">{b.year}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.grossOrdinaryIncome)}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.adjustedGrossApprox)}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.deductionApplied)}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.taxableIncomeFederal)}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.taxableIncomeState)}</td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.federal)}</td>
                <td className="py-2 pr-2 font-mono">
                  {formatPct(b.marginalRateFederalPercent)}
                </td>
                <td className="py-2 pr-2 font-mono">
                  {formatPct(b.effectiveFederalRateOnTaxablePercent)}
                </td>
                <td className="py-2 pr-2 font-mono">{formatUsd(b.state)}</td>
                <td className="py-2 pr-2 font-mono">
                  {formatPct(b.marginalRateStatePercent)}
                </td>
                <td className="py-2 pr-2 font-mono">
                  {formatPct(b.effectiveStateRateOnStateTaxablePercent)}
                </td>
                <td className="py-2 font-mono font-medium">{formatUsd(b.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-muted-foreground mt-3 text-xs">
          {stateTaxScheme === "california" ? (
            <>
              Marg. fed / Eff. fed = federal. California: state tax uses CA taxable (AGI
              estimate minus CA standard or your itemized amount), progressive CA brackets,
              and Eff. st = state tax ÷ CA taxable.
            </>
          ) : (
            <>
              Marg. fed = 2026 federal statutory rate on next dollar of federal taxable.
              Flat state: St. taxable equals federal taxable; Marg. st = your flat %; Eff. st
              = state ÷ that base.
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}

function TaxTable({
  baseline,
  costSeg,
  stateTaxScheme,
}: {
  baseline: ScenarioResult["baseline"]["taxes"];
  costSeg: ScenarioResult["withCostSeg"]["taxes"];
  stateTaxScheme: ScenarioResult["stateTaxScheme"];
}) {
  return (
    <div className="space-y-6">
      <TaxYearDetailTable
        title="Before cost seg study (baseline depreciation)"
        description="Taxable income and tax computed with baseline STR depreciation only."
        rows={baseline}
        stateTaxScheme={stateTaxScheme}
      />
      <TaxYearDetailTable
        title="After cost seg study"
        description="Same income and deductions with accelerated depreciation from the cost seg scenario."
        rows={costSeg}
        stateTaxScheme={stateTaxScheme}
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Total tax savings by year</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[360px] text-sm">
            <thead>
              <tr className="text-muted-foreground border-b">
                <th className="py-2 text-left">Year</th>
                <th className="py-2 text-left">Savings</th>
              </tr>
            </thead>
            <tbody>
              {baseline.map((b, i) => (
                <tr key={b.year} className="border-border border-b">
                  <td className="py-2">{b.year}</td>
                  <td className="py-2 font-mono text-emerald-600 dark:text-emerald-400">
                    {formatUsd(b.total - costSeg[i].total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
