import { NextResponse } from "next/server";
import { ScenarioStatus } from "@/generated/prisma";
import { getPrisma } from "@/lib/db";
import { parseScenarioInputs } from "@/lib/validations/scenario";
import {
  defaultScenarioInputs,
  runScenarioCalculation,
} from "@/lib/calc/run-scenario";
import { z } from "zod";

const createBody = z.object({
  title: z.string().optional(),
  inputs: z.unknown().optional(),
  status: z.enum(["DRAFT", "SAVED"]).optional(),
  parentScenarioId: z.string().optional(),
});

export async function GET() {
  const prisma = getPrisma();
  if (!prisma) {
    return NextResponse.json(
      { error: "Database not configured. Set DATABASE_URL." },
      { status: 503 },
    );
  }
  const scenarios = await prisma.scenario.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      updatedAt: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ scenarios });
}

export async function POST(req: Request) {
  const prisma = getPrisma();
  if (!prisma) {
    return NextResponse.json(
      { error: "Database not configured. Set DATABASE_URL." },
      { status: 503 },
    );
  }
  try {
    const json = await req.json().catch(() => ({}));
    const body = createBody.safeParse(json);
    if (!body.success) {
      return NextResponse.json({ error: body.error.message }, { status: 400 });
    }
    let rawInputs = body.data.inputs ?? defaultScenarioInputs();
    if (body.data.parentScenarioId) {
      const parent = await prisma.scenario.findUnique({
        where: { id: body.data.parentScenarioId },
      });
      if (parent?.inputs) {
        rawInputs = parent.inputs as typeof rawInputs;
      }
    }
    const parsed = parseScenarioInputs(rawInputs);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const result = runScenarioCalculation(parsed.data);
    const scenario = await prisma.scenario.create({
      data: {
        title: body.data.title ?? "Untitled scenario",
        status: body.data.status ?? ScenarioStatus.DRAFT,
        ...(body.data.parentScenarioId
          ? { parentScenarioId: body.data.parentScenarioId }
          : {}),
        inputs: parsed.data as object,
        lastResult: result as object,
      },
    });
    await prisma.scenarioVersion.create({
      data: {
        scenarioId: scenario.id,
        version: 1,
        inputs: parsed.data as object,
        result: result as object,
      },
    });
    return NextResponse.json({ scenarioId: scenario.id, result });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to create scenario." },
      { status: 500 },
    );
  }
}
