import { AppHeader } from "@/components/AppHeader";
import { OfferWorkbench } from "@/components/OfferWorkbench";
import { analyzeOffer } from "@/lib/analyzeOffer";
import { PRESET_SCENARIOS } from "@/lib/presets";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialPreset = PRESET_SCENARIOS[0];
  const initialAnalysis = await analyzeOffer(
    {
      text: initialPreset.text,
      recruiterEmail: initialPreset.recruiterEmail,
      portalUrl: initialPreset.portalUrl,
    },
    { skipAi: true },
  );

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
