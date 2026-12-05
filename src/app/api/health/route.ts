import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      service: "OfferShield Forensic API",
      stage: "01_THE_APPROACH",
      focus: "Fake Job, Internship & Prepaid Task Scams",
      status: "operational",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      fallbackReady: true,
    },
    { status: 200 },
  );
}
