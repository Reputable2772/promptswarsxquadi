import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import type { DomainAuditResult } from "./types";
import type { ManipulationAnalysis } from "./manipulationEngine";

const GEMINI_TIMEOUT_MS = 8500;

const stringArrayCoerced = z.preprocess((val) => {
  if (Array.isArray(val)) return val.map((v) => String(v));
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || /^(none|n\/a|no image)$/i.test(trimmed)) return [];
    return [trimmed];
  }
  return [];
}, z.array(z.string().transform((s) => s.slice(0, 300))).max(8));

const GeminiOutputSchema = z.object({
  plainEnglishSummary: z.string().min(10).transform((s) => s.slice(0, 600)),
  aiRiskScore: z.preprocess(
    (val) => (val === null || val === undefined ? 50 : Number(val)),
    z.number().transform((n) => Math.max(0, Math.min(100, Math.round(n)))),
  ),
  aiDetectedFeeTrap: z.boolean().optional().default(false),
  extractedOfferText: z
    .string()
    .transform((s) => s.slice(0, 6000))
    .optional()
    .default(""),
  imageRiskScore: z.preprocess(
    (val) => (val === null || val === undefined ? null : Number(val)),
    z
      .number()
      .transform((n) => Math.max(0, Math.min(100, Math.round(n))))
      .nullable()
      .default(null),
  ),
  visualFindings: stringArrayCoerced.default([]),
  additionalRedFlags: stringArrayCoerced.default([]),
  additionalTrustSignals: stringArrayCoerced.default([]),
  contextualRiskDelta: z.preprocess(
    (val) => (typeof val === "number" && Number.isFinite(val) ? val : Number(val) || 0),
    z.number().transform((n) => Math.max(-15, Math.min(15, Math.round(n)))),
  ),
});

export type GeminiFusionResult = {
  usedGemini: boolean;
  modelUsed: string | null;
  data: z.infer<typeof GeminiOutputSchema> | null;
};

const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL?.trim(),
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
].filter((m): m is string => Boolean(m));

export async function runGeminiFusion(params: {
  text: string;
  imageBase64?: string;
  imageMimeType?: string;
  domainAudit: DomainAuditResult;
  manipulation: ManipulationAnalysis;
}): Promise<GeminiFusionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { usedGemini: false, modelUsed: null, data: null };
  }

  const ai = new GoogleGenAI({ apiKey });

  const hasImage = Boolean(params.imageBase64?.trim());
  const prompt = [
    "You are OfferShield / OfferXRay, an Indian job, internship, and task-scam forensic analyst.",
    "You are given DETERMINISTIC forensic evidence already collected from DNS/MX lookups, brand impersonation checks, and 5-hook manipulation scanning.",
    hasImage
      ? "An offer letter or chat screenshot image is ATTACHED. Carefully transcribe its key visible text (including any emails, URLs, UPI amounts, QR labels, or deadlines) into extractedOfferText, inspect it for visual forgery clues (missing CIN/office address, fake government/ministry stamps, stretched logos, embedded UPI payment QR codes), and provide imageRiskScore (0-100)."
      : "No image is attached; leave extractedOfferText empty and imageRiskScore null.",
    "Synthesize a concise, calm, plain-English 2-sentence summary for a stressed student or job seeker, rate overall aiRiskScore (0-100), set aiDetectedFeeTrap=true if any hiring/deposit/onboarding fee or payment is requested, plus up to 3 extra non-redundant red flags or trust signals.",
    "CRITICAL RULE: Never contradict deterministic findings (if an upfront fee, free consumer HR email impersonating a brand, .apk sideload, or typosquatted domain was found, treat it as high risk).",
    "",
    "Deterministic Domain Audit:",
    JSON.stringify(params.domainAudit),
    "",
    "Deterministic Manipulation Summary:",
    JSON.stringify({
      riskScore: params.manipulation.riskScore,
      verdict: params.manipulation.verdict,
      hooks: params.manipulation.hooks,
      redFlags: params.manipulation.redFlags,
      trustSignals: params.manipulation.trustSignals,
    }),
    "",
    "Submitted Message / Offer Text:",
    params.text.trim()
      ? params.text.slice(0, 4000)
      : "(No body text provided — rely on recruiter email, portal URL, DNS audit, and attached image.)",
    "",
    "Respond ONLY with JSON matching: { plainEnglishSummary, visualFindings, additionalRedFlags, additionalTrustSignals, contextualRiskDelta (-15..15) }.",
  ].join("\n");

  const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [prompt];

  if (params.imageBase64?.trim()) {
    const cleaned = params.imageBase64.replace(/^data:[^;]+;base64,/, "").trim();
    const mimeType = params.imageMimeType?.trim() || "image/png";
    // Gemini supports raster image formats directly; skip raw SVG payloads safely
    if (mimeType !== "image/svg+xml" && cleaned.length > 16) {
      contents.push({
        inlineData: {
          data: cleaned,
          mimeType,
        },
      });
    }
  }

  for (const model of CANDIDATE_MODELS) {
    try {
      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), GEMINI_TIMEOUT_MS),
      );

      const apiPromise = ai.models.generateContent({
        model,
        contents,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              plainEnglishSummary: { type: Type.STRING },
              aiRiskScore: { type: Type.INTEGER },
              aiDetectedFeeTrap: { type: Type.BOOLEAN },
              extractedOfferText: { type: Type.STRING },
              imageRiskScore: { type: Type.INTEGER, nullable: true },
              visualFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
              additionalRedFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
              additionalTrustSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
              contextualRiskDelta: { type: Type.INTEGER },
            },
            required: [
              "plainEnglishSummary",
              "aiRiskScore",
              "aiDetectedFeeTrap",
              "extractedOfferText",
              "visualFindings",
              "additionalRedFlags",
              "additionalTrustSignals",
              "contextualRiskDelta",
            ],
          },
          temperature: 0.15,
        },
      });

      const response = await Promise.race([apiPromise, timeoutPromise]);
      if (!response || !response.text) {
        console.warn(`[OfferShield] ${model} returned empty response or timed out.`);
        continue;
      }

      const rawText = response.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const parsed = GeminiOutputSchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        console.warn(`[OfferShield] ${model} schema mismatch:`, parsed.error.flatten());
        continue;
      }

      return { usedGemini: true, modelUsed: model, data: parsed.data };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[OfferShield] ${model} fallback triggered:`, msg.slice(0, 220));
    }
  }

  return { usedGemini: false, modelUsed: null, data: null };
}
