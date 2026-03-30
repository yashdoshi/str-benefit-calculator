import { NextResponse } from "next/server";
import { runScenarioCalculation } from "@/lib/calc/run-scenario";
import { parseScenarioInputs } from "@/lib/validations/scenario";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = parseScenarioInputs(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const result = runScenarioCalculation(parsed.data);
    return NextResponse.json({ inputs: parsed.data, result });
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }
}
