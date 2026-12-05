import { runDomainForensics } from "./domainForensics";
import { runGeminiFusion } from "./geminiAnalyzer";
import { runManipulationAnalysis } from "./manipulationEngine";
import type { AnalyzeRequest, AnalyzeResponse, PipelineStep, VerdictLevel } from "./types";

function deriveVerdictHeadline(params: {
  verdict: VerdictLevel;
  taskGreedScore: number;
  hasApkDownload: boolean;
  hasImageRisk: boolean;
}): string {
  if (params.verdict === "DANGER") {
    if (params.taskGreedScore >= 60) return "CRITICAL SCAM · PREPAID TASK / BAIT TRAP";
    if (params.hasApkDownload) return "DANGER · MALWARE APK & IDENTITY THEFT";
    if (params.hasImageRisk) return "DO NOT PAY · VISUAL SCAM SIGNALS DETECTED";
    return "DO NOT PAY · HIGH-CONFIDENCE SCAM";
  }
  if (params.verdict === "CAUTION") {
    return "CAUTION · UNVERIFIED HIRING SIGNALS";
  }
  return "LOOKS LEGITIMATE · VERIFIED OFFICIAL SIGNALS";
}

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
  let trustSignals = [...manipulation.trustSignals];
  let hooks = manipulation.hooks.map((h) => ({ ...h }));

  if (gemini.usedGemini && gemini.data) {
    // Allow AI to elevate risk when it spots novel scam phrasing or visual forgeries,
    // while preserving deterministic high-confidence scam floors.
    const floor = manipulation.riskScore >= 70 ? Math.max(68, manipulation.riskScore - 10) : 0;
    const candidateScore = Math.max(
      manipulation.riskScore + gemini.data.contextualRiskDelta,
      gemini.data.aiRiskScore >= 65 ? gemini.data.aiRiskScore : 0,
      typeof gemini.data.imageRiskScore === "number" ? gemini.data.imageRiskScore : 0,
    );
    riskScore = Math.max(4, Math.min(99, Math.max(floor, candidateScore)));

    // Keep hook scores and Good Signs consistent with AI-detected fee traps
    if (gemini.data.aiDetectedFeeTrap) {
      hooks = hooks.map((h) =>
        h.id === "fee_trap" && h.score < 85
          ? {
              ...h,
              score: 90,
              evidence: gemini.data!.additionalRedFlags[0] ?? "Upfront hiring/onboarding fee detected by AI",
            }
          : h,
      );
      trustSignals = trustSignals.filter(
        (s) => !s.toLowerCase().includes("no upfront deposit"),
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

  const verdict: VerdictLevel =
    riskScore >= 65 ? "DANGER" : riskScore >= 32 ? "CAUTION" : "SAFE";

  // Never emit reassuring absence claims on a confirmed high-risk scam
  if (verdict === "DANGER") {
    trustSignals = trustSignals.filter(
      (s) => !s.toLowerCase().includes("no upfront deposit") && !s.toLowerCase().includes("no high-pressure"),
    );
  }

  const taskGreedScore = hooks.find((h) => h.id === "task_greed")?.score ?? 0;
  const verdictHeadline = deriveVerdictHeadline({
    verdict,
    taskGreedScore,
    hasApkDownload: domainAudit.hasApkDownload,
    hasImageRisk: visualFindings.length > 0 && manipulation.verdict !== "DANGER",
  });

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
    hooks,
    highlightedClauses: manipulation.highlightedClauses,
    visualFindings,
    trustSignals,
    redFlags,
    actionKit: manipulation.actionKit,
  };
}
