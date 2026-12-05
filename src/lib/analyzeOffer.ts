import { runDomainForensics } from "./domainForensics";
import { runGeminiFusion } from "./geminiAnalyzer";
import { runManipulationAnalysis } from "./manipulationEngine";
import type { AnalyzeRequest, AnalyzeResponse, PipelineStep } from "./types";

export async function analyzeOffer(
  input: AnalyzeRequest,
  options?: { skipNetwork?: boolean; skipAi?: boolean },
): Promise<AnalyzeResponse> {
  const pipelineSteps: PipelineStep[] = [];
  const rawText = input.text.trim();

  // Stage 1 + 2: Live DNS/MX + Brand Matrix & Typosquatting
  const dnsStart = Date.now();
  let domainAudit = await runDomainForensics(
    rawText,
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
  let manipulation = runManipulationAnalysis(rawText, domainAudit);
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
        text: rawText,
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

  // If user uploaded an image with little/no body text and Gemini transcribed it,
  // re-run deterministic domain & 5-hook forensics on the extracted OCR text!
  let effectiveText = rawText;
  if (
    gemini.usedGemini &&
    gemini.data?.extractedOfferText &&
    rawText.length < 20 &&
    gemini.data.extractedOfferText.trim().length >= 15
  ) {
    effectiveText = gemini.data.extractedOfferText.trim();
    domainAudit = await runDomainForensics(
      effectiveText,
      input.recruiterEmail,
      input.portalUrl,
      { skipNetwork: options?.skipNetwork },
    );
    manipulation = runManipulationAnalysis(effectiveText, domainAudit);
  }

  let riskScore = manipulation.riskScore;
  let plainEnglishSummary = manipulation.plainEnglishSummary;
  const visualFindings: string[] = [];
  const redFlags = [...manipulation.redFlags];
  const trustSignals = [...manipulation.trustSignals];

  if (gemini.usedGemini && gemini.data) {
    if (
      typeof gemini.data.imageRiskScore === "number" &&
      (rawText.length < 20 || gemini.data.imageRiskScore > riskScore)
    ) {
      riskScore = Math.max(riskScore, gemini.data.imageRiskScore);
    } else {
      riskScore = Math.max(
        4,
        Math.min(99, riskScore + gemini.data.contextualRiskDelta),
      );
    }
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
      "Attachment received. Gemini Vision was unavailable or skipped; deterministic text & domain forensics completed.",
    );
  }

  const verdict =
    riskScore >= 65 ? "DANGER" : riskScore >= 32 ? "CAUTION" : "SAFE";

  const verdictHeadline =
    verdict === "DANGER" && manipulation.verdict !== "DANGER"
      ? "DO NOT PAY · VISUAL SCAM SIGNALS DETECTED"
      : manipulation.verdictHeadline;

  return {
    riskScore,
    verdict,
    verdictHeadline,
    plainEnglishSummary,
    ...(effectiveText !== rawText ? { extractedText: effectiveText } : {}),
    engineMode: gemini.usedGemini ? "hybrid_gemini_and_dns" : "deterministic_fallback",
    geminiSignals:
      gemini.usedGemini && gemini.data
        ? {
            model: gemini.modelUsed ?? "gemini-3.5-flash-lite",
            contextualRiskDelta: gemini.data.contextualRiskDelta,
            redFlags: gemini.data.additionalRedFlags,
            trustSignals: gemini.data.additionalTrustSignals,
            visualFindings: gemini.data.visualFindings,
          }
        : null,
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
