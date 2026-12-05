import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeOffer } from "@/lib/analyzeOffer";

const AnalyzeRequestSchema = z.object({
  text: z.string().trim().min(5, "Offer or message text must be at least 5 characters.").max(15000),
  recruiterEmail: z.string().trim().max(320).optional().default(""),
  portalUrl: z.string().trim().max(2048).optional().default(""),
  imageBase64: z.string().max(8_000_000).optional(),
  imageMimeType: z.string().max(100).optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const result = await analyzeOffer(parsed.data);
  return NextResponse.json(result, { status: 200 });
}
