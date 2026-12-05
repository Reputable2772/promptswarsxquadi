import { NextResponse } from "next/server";
import { PRESET_SCENARIOS } from "@/lib/presets";

export async function GET() {
  return NextResponse.json({ presets: PRESET_SCENARIOS }, { status: 200 });
}
