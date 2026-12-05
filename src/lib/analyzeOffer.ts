import { runDomainForensics } from "./domainForensics";
import { runGeminiFusion } from "./geminiAnalyzer";
import { runManipulationAnalysis } from "./manipulationEngine";
import type { AnalyzeRequest, AnalyzeResponse, PipelineStep } from "./types";

export async function analyzeOffer(
  input: AnalyzeRequest,
  options?: { skipNetwork?: boolean; skipAi?: boolean },
): Promise<AnalyzeResponse> {
  const pipelineSteps: PipelineStep[] = [];

  // Stage 1 + 2: Live DNS/MX + Brand Matrix & Typosquatting
  const dnsStart = Date.now();
  const domainAudit = await runDomainForensics(
    input.text,
    input.recruiterEmail,
    input.portalUrl,
    { skipNetwork: options?.skipNetwork },
  );
  const dnsDuration = Date.now() - dnsStart;

  pipelineSteps.push({
    step: "dns_mx",
    label: "DNS, MX & Safe Page Check",
    status: options?.skipNetwork ? "skipped" : "completed",
    durationMs: dnsDuration,
  });

  pipelineSteps.push({
    step: "brand_matrix",
    label: "Brand & Typosquatting Matrix",
    status: "completed",
    durationMs: 2,
  });

  // Stage 3: 5-Hook Manipulation & Clause Profiler
  const manipStart = Date.now();
  const manipulation = runManipulationAnalysis(input.text, domainAudit);
  const manipDuration = Date.now() - manipStart;

  pipelineSteps.push({
    step: "manipulation_hooks",
    label: "5-Hook Manipulation Scan",
    status: "completed",
    durationMs: Math.max(1, manipDuration),
  });

  // Stage 4: Gemini Multimodal Fusion (with deterministic fallback)
  const aiStart = Date.now();
  const gemini = options?.skipAi
    ? { usedGemini: false, modelUsed: null, data: null }
    : await runGeminiFusion({
        text: input.text,
        imageBase64: input.imageBase64,
        imageMimeType: input.imageMimeType,
        domainAudit,
        manipulation,
      });
  const aiDuration = Date.now() - aiStart;

  pipelineSteps.push({
    step: "ai_multimodal",
    label: gemini.modelUsed ? `Gemini Multimodal (${gemini.modelUsed})` : "Gemini Multimodal Fusion",
    status: gemini.usedGemini ? "completed" : "fallback",
    durationMs: Math.max(1, aiDuration),
  });

  let riskScore = manipulation.riskScore;
  let plainEnglishSummary = manipulation.plainEnglishSummary;
  const visualFindings: string[] = [];
  const redFlags = [...manipulation.redFlags];
  const trustSignals = [...manipulation.trustSignals];

  if (gemini.usedGemini && gemini.data) {
    riskScore = Math.max(
      4,
      Math.min(99, riskScore + gemini.data.contextualRiskDelta),
    );
    plainEnglishSummary = gemini.data.plainEnglishSummary;
    visualFindings.push(...gemini.data.visualFindings);
    for (const flag of gemini.data.additionalRedFlags) {
      if (!redFlags.includes(flag)) redFlags.push(flag);
    }
    for (const sig of gemini.data.additionalTrustSignals) {
      if (!trustSignals.includes(sig)) trustSignals.push(sig);
    }
  } else if (input.imageBase64) {
    visualFindings.push(
      "Attachment received. Configure GEMINI_API_KEY for pixel-level offer-letter stamp, logo, and embedded UPI QR inspection; deterministic text & domain forensics completed.",
    );
  }

  const verdict =
    riskScore >= 65 ? "DANGER" : riskScore >= 32 ? "CAUTION" : "SAFE";

  return {
    riskScore,
    verdict,
    verdictHeadline: manipulation.verdictHeadline,
    plainEnglishSummary,
    engineMode: gemini.usedGemini ? "hybrid_gemini_and_dns" : "deterministic_fallback",
    pipelineSteps,
    domainAudit,
    hooks: manipulation.hooks,
    highlightedClauses: manipulation.highlightedClauses,
    visualFindings,
    trustSignals,
    redFlags,
    actionKit: manipulation.actionKit,
  };
}
