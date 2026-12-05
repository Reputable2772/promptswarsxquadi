import { PRESET_SCENARIOS } from "@/lib/presets";

export default function HomePage() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-12 space-y-6">
      <div className="space-y-2">
        <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
          OfferShield Backend Live · Stage 01: The Approach
        </span>
        <h1 className="text-3xl font-bold tracking-tight">
          OfferShield Forensic API &amp; Engine Ready
        </h1>
        <p className="text-slate-600 text-sm">
          Frontend UI from Google Stitch is ready to be wired into{" "}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">POST /api/analyze</code>,{" "}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">GET /api/presets</code>, and{" "}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">GET /api/health</code>.
        </p>
      </div>

      <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
        <h2 className="text-base font-semibold">Loaded Forensic Presets ({PRESET_SCENARIOS.length})</h2>
        <ul className="space-y-2 text-sm">
          {PRESET_SCENARIOS.map((preset) => (
            <li key={preset.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold">{preset.shortTitle}</div>
                <div className="text-xs text-slate-500 font-mono">{preset.recruiterEmail} · {preset.portalUrl}</div>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-200 text-slate-800">
                {preset.expectedVerdict}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
