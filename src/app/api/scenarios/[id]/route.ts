import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { parseScenarioInputs } from "@/lib/validations/scenario";
import { runScenarioCalculation } from "@/lib/calc/run-scenario";
import { z } from "zod";

const patchBody = z.object({
  title: z.string().optional(),
  inputs: z.unknown().optional(),
  status: z.enum(["DRAFT", "SAVED"]).optional(),
  saveVersion: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const prisma = getPrisma();
  if (!prisma) {
    return NextResponse.json(
      { error: "Database not configured." },
      { status: 503 },
    );
  }
  const { id } = await ctx.params;
  const scenario = await prisma.scenario.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, take: 5 } },
  });
  if (!scenario) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ scenario });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const prisma = getPrisma();
  if (!prisma) {
    return NextResponse.json(
      { error: "Database not configured." },
      { status: 503 },
    );
  }
  const { id } = await ctx.params;
  try {
    const json = await req.json();
    const body = patchBody.safeParse(json);
    if (!body.success) {
      return NextResponse.json({ error: body.error.message }, { status: 400 });
    }

    const existing = await prisma.scenario.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let nextInputs = existing.inputs;
    let nextResult = existing.lastResult;

    if (body.data.inputs !== undefined) {
      const parsed = parseScenarioInputs(body.data.inputs);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      nextInputs = parsed.data as object;
      nextResult = runScenarioCalculation(parsed.data) as object;
    }

    const updated = await prisma.scenario.update({
      where: { id },
      data: {
        title: body.data.title ?? undefined,
        status: body.data.status ?? undefined,
        inputs: nextInputs as object,
        lastResult: nextResult as object,
      },
    });

    if (body.data.saveVersion && body.data.inputs !== undefined) {
      const latest = await prisma.scenarioVersion.findFirst({
        where: { scenarioId: id },
        orderBy: { version: "desc" },
      });
      const nextVersion = (latest?.version ?? 0) + 1;
      await prisma.scenarioVersion.create({
        data: {
          scenarioId: id,
          version: nextVersion,
          inputs: nextInputs as object,
          result: nextResult as object,
        },
      });
    }

    return NextResponse.json({ scenario: updated });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to update scenario." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const prisma = getPrisma();
  if (!prisma) {
    return NextResponse.json(
      { error: "Database not configured." },
      { status: 503 },
    );
  }
  const { id } = await ctx.params;
  await prisma.scenario.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
