import { NextResponse } from "next/server";
import { z } from "zod";
import { mockPropertyEstimate } from "@/lib/property-estimation/mock-estimator";

const bodySchema = z.object({
  address: z.string().default(""),
  propertyType: z
    .enum([
      "single_family",
      "condo",
      "townhome",
      "multi_family",
      "other",
    ])
    .default("single_family"),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.message },
        { status: 400 },
      );
    }
    const estimate = mockPropertyEstimate(parsed.data);
    return NextResponse.json({ estimate });
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }
}
