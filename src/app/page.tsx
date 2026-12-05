import { AppHeader } from "@/components/AppHeader";
import { OfferWorkbench } from "@/components/OfferWorkbench";
import { analyzeOffer } from "@/lib/analyzeOffer";
import { PRESET_SCENARIOS } from "@/lib/presets";
import type { AnalyzeResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

// Cache the initial landing-page Gemini analysis per server instance (30 min TTL)
// so visitors & evaluators see live Gemini + DNS signals immediately without burning free-tier quota on reloads.
let cachedInitial: { key: string; expiresAt: number; data: AnalyzeResponse } | null = null;

async function getInitialAnalysis(): Promise<AnalyzeResponse> {
  const initialPreset = PRESET_SCENARIOS[0];
  const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const cacheKey = `${initialPreset.id}:${hasKey ? "gemini" : "det"}`;
  const now = Date.now();

  if (cachedInitial && cachedInitial.key === cacheKey && cachedInitial.expiresAt > now) {
    return cachedInitial.data;
  }

  const result = await analyzeOffer({
    text: initialPreset.text,
    recruiterEmail: initialPreset.recruiterEmail,
    portalUrl: initialPreset.portalUrl,
  });

  if (result.engineMode === "hybrid_gemini_and_dns" || !hasKey) {
    cachedInitial = {
      key: cacheKey,
      expiresAt: now + 30 * 60 * 1000,
      data: result,
    };
  }

  return result;
}

export default async function HomePage() {
  const initialPreset = PRESET_SCENARIOS[0];
  const initialAnalysis = await getInitialAnalysis();

  return (
    <>
      <AppHeader active="workbench" />
      <OfferWorkbench
        presets={PRESET_SCENARIOS}
        initialPresetId={initialPreset.id}
        initialAnalysis={initialAnalysis}
      />
    </>
  );
}
