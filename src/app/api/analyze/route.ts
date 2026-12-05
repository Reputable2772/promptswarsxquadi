import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeOffer } from "@/lib/analyzeOffer";

const AnalyzeRequestSchema = z
  .object({
    text: z.string().trim().max(15000).optional().default(""),
    recruiterEmail: z.string().trim().max(320).optional().default(""),
    portalUrl: z.string().trim().max(2048).optional().default(""),
    imageBase64: z.string().max(8_000_000).optional(),
    imageMimeType: z.string().max(100).optional(),
    decodedQrPayload: z.string().trim().max(2048).optional(),
  })
  .refine(
    (data) =>
      data.text.length >= 3 ||
      data.recruiterEmail.length >= 3 ||
      data.portalUrl.length >= 4 ||
      Boolean(data.imageBase64?.trim()) ||
      Boolean(data.decodedQrPayload?.trim()),
    {
      message: "Provide offer text, a recruiter email, a portal URL, or a screenshot image.",
      path: ["text"],
    },
  );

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
        error: "Provide offer text, a recruiter email, a portal URL, or a screenshot image.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const result = await analyzeOffer(parsed.data);
  return NextResponse.json(result, { status: 200 });
}
