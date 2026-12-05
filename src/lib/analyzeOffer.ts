import { runDomainForensics } from "./domainForensics";
import { runGeminiFusion } from "./geminiAnalyzer";
import { runManipulationAnalysis } from "./manipulationEngine";
import { runUpiForensics } from "./upiForensics";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  HighlightedClause,
  PipelineStep,
  VerdictLevel,
} from "./types";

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

function findFlexiblePhraseSpan(
  baseText: string,
  phrase: string,
): { start: number; end: number } | null {
  const exactIdx = baseText.toLowerCase().indexOf(phrase.toLowerCase());
  if (exactIdx !== -1) {
    return { start: exactIdx, end: exactIdx + phrase.length };
  }

  // Fallback: match ignoring collapsed whitespace differences from LLM output
  const tokens = phrase.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;
  const pattern = tokens
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const match = new RegExp(pattern, "i").exec(baseText);
  if (match && match.index !== undefined) {
    return { start: match.index, end: match.index + match[0].length };
  }
  return null;
}

function mergeHighlightedClauses(
  baseText: string,
  deterministicClauses: HighlightedClause[],
  aiPhrases: Array<{
    phrase: string;
    hookId: HighlightedClause["hookId"];
    label: string;
    reason: string;
  }>,
): HighlightedClause[] {
  const merged = [...deterministicClauses];

  for (const item of aiPhrases) {
    const span = findFlexiblePhraseSpan(baseText, item.phrase);
    if (!span) continue;
    const { start, end } = span;
    const overlaps = merged.some((existing) => start < existing.end && end > existing.start);
    if (overlaps) continue;
    merged.push({
      start,
      end,
      phrase: baseText.slice(start, end),
      hookId: item.hookId,
      label: `${item.label} (AI)`,
      reason: item.reason,
    });
  }

  return merged.sort((a, b) => a.start - b.start);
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

  // Stage 4: Gemini Multimodal & Semantic Double-Check (with deterministic fallback)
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
    label: gemini.modelUsed ? `AI Double-Check (${gemini.modelUsed})` : "AI Double-Check",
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
  let highlightedClauses = [...manipulation.highlightedClauses];

  if (gemini.usedGemini && gemini.data) {
    const ai = gemini.data;

    // 1. Double-check Brand & Impersonation (catches brands outside static 31-company list)
    if (!domainAudit.claimedBrand && ai.aiClaimedBrand) {
      domainAudit = { ...domainAudit, claimedBrand: ai.aiClaimedBrand };
    }
    if (ai.aiBrandImpersonationDetected && !domainAudit.typosquatting.detected) {
      domainAudit = {
        ...domainAudit,
        typosquatting: {
          ...domainAudit.typosquatting,
          detected: true,
          reason:
            ai.aiBrandImpersonationReason ??
            `AI flagged sender/portal impersonating ${domainAudit.claimedBrand ?? "claimed employer"}.`,
        },
      };
      if (ai.aiBrandImpersonationReason && !redFlags.includes(ai.aiBrandImpersonationReason)) {
        redFlags.push(ai.aiBrandImpersonationReason);
      }
    }

    // 2. Double-check all 5 manipulation hooks (max of deterministic & AI scores)
    if (ai.aiHookScores) {
      hooks = hooks.map((hook) => {
        const aiScore = ai.aiHookScores?.[hook.id] ?? 0;
        if (aiScore > hook.score) {
          return {
            ...hook,
            score: aiScore,
            evidence:
              hook.score === 0 && aiScore >= 30
                ? ai.aiFlaggedPhrases.find((p) => p.hookId === hook.id)?.phrase ??
                  "Detected by AI semantic double-check"
                : hook.evidence,
          };
        }
        return hook;
      });
    }

    // 3. Double-check fee trap specifically
    if (ai.aiDetectedFeeTrap) {
      hooks = hooks.map((h) =>
        h.id === "fee_trap" && h.score < 85
          ? {
              ...h,
              score: 90,
              evidence:
                ai.aiFlaggedPhrases.find((p) => p.hookId === "fee_trap")?.phrase ??
                ai.additionalRedFlags[0] ??
                "Upfront fee demand detected by AI",
            }
          : h,
      );
      trustSignals = trustSignals.filter(
        (s) => !s.toLowerCase().includes("no upfront deposit"),
      );
    }

    // 4. Merge any missed offending phrases into inline highlights
    if (ai.aiFlaggedPhrases.length > 0 && effectiveText) {
      highlightedClauses = mergeHighlightedClauses(
        effectiveText,
        highlightedClauses,
        ai.aiFlaggedPhrases,
      );
    }

    // 5. Fuse risk score while preserving deterministic high-risk floor
    const floor = manipulation.riskScore >= 70 ? Math.max(68, manipulation.riskScore - 10) : 0;
    const maxHookScore = Math.max(...hooks.map((h) => h.score));
    const hookSuggestedFloor = maxHookScore >= 85 ? 72 : 0;
    const candidateScore = Math.max(
      manipulation.riskScore + ai.contextualRiskDelta,
      ai.aiRiskScore >= 65 ? ai.aiRiskScore : 0,
      typeof ai.imageRiskScore === "number" ? ai.imageRiskScore : 0,
      hookSuggestedFloor,
    );
    riskScore = Math.max(4, Math.min(99, Math.max(floor, candidateScore)));

    plainEnglishSummary = ai.plainEnglishSummary;
    visualFindings.push(...ai.visualFindings);
    for (const flag of ai.additionalRedFlags) {
      if (!redFlags.includes(flag)) redFlags.push(flag);
    }
    for (const sig of ai.additionalTrustSignals) {
      if (!trustSignals.includes(sig)) trustSignals.push(sig);
    }
  } else if (input.imageBase64) {
    visualFindings.push(
      "Attachment received. Gemini Vision was unavailable or skipped; deterministic text & domain forensics completed.",
    );
  }

  const verdictSource = runUpiForensics(effectiveText, input.portalUrl, input.decodedQrPayload);
  if (verdictSource.detected) {
    hooks = hooks.map((h) =>
      h.id === "fee_trap" && h.score < 94
        ? {
            ...h,
            score: 94,
            evidence: verdictSource.payeeVpa
              ? `UPI Payee: ${verdictSource.payeeVpa}${verdictSource.amountInr ? ` (₹${verdictSource.amountInr})` : ""}`
              : "UPI payment QR/URI detected",
          }
        : h,
    );
    const upiFlag = `UPI payment payload decoded (${verdictSource.source === "qr_image" ? "from QR image" : "from text/URL"}): Payee "${verdictSource.payeeVpa ?? "unknown"}"${verdictSource.amountInr ? ` requesting ₹${verdictSource.amountInr}` : ""}.`;
    if (!redFlags.includes(upiFlag)) redFlags.unshift(upiFlag);
    riskScore = Math.max(riskScore, 88);
  }

  const verdict: VerdictLevel =
    riskScore >= 65 ? "DANGER" : riskScore >= 32 ? "CAUTION" : "SAFE";

  // Never emit reassuring absence claims on a confirmed high-risk scam
  if (verdict === "DANGER") {
    trustSignals = trustSignals.filter(
      (s) =>
        !s.toLowerCase().includes("no upfront deposit") &&
        !s.toLowerCase().includes("no high-pressure"),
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
    upiAudit: verdictSource.detected ? verdictSource : null,
    hooks,
    highlightedClauses,
    visualFindings,
    trustSignals,
    redFlags,
    actionKit: manipulation.actionKit,
  };
}
