import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import type { DomainAuditResult, HookId } from "./types";
import type { ManipulationAnalysis } from "./manipulationEngine";

const GEMINI_TIMEOUT_MS = 9500;

const stringArrayCoerced = z.preprocess((val) => {
  if (Array.isArray(val)) return val.map((v) => String(v));
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || /^(none|n\/a|no image)$/i.test(trimmed)) return [];
    return [trimmed];
  }
  return [];
}, z.array(z.string().transform((s) => s.slice(0, 300))).max(8));

const HookIdSchema = z.enum([
  "fee_trap",
  "authority_impersonation",
  "artificial_urgency",
  "kyc_harvest",
  "task_greed",
]);

const clampScore = (val: unknown) => {
  const n = typeof val === "number" && Number.isFinite(val) ? val : Number(val) || 0;
  return Math.max(0, Math.min(100, Math.round(n)));
};

const GeminiOutputSchema = z.object({
  plainEnglishSummary: z.string().min(10).transform((s) => s.slice(0, 600)),
  aiRiskScore: z.preprocess(clampScore, z.number()),
  aiDetectedFeeTrap: z.boolean().optional().default(false),
  aiClaimedBrand: z.string().max(120).nullable().optional().default(null),
  aiBrandImpersonationDetected: z.boolean().optional().default(false),
  aiBrandImpersonationReason: z.string().max(260).nullable().optional().default(null),
  aiHookScores: z
    .object({
      fee_trap: z.preprocess(clampScore, z.number()),
      authority_impersonation: z.preprocess(clampScore, z.number()),
      artificial_urgency: z.preprocess(clampScore, z.number()),
      kyc_harvest: z.preprocess(clampScore, z.number()),
      task_greed: z.preprocess(clampScore, z.number()),
    })
    .optional(),
  aiFlaggedPhrases: z
    .array(
      z.object({
        phrase: z.string().min(2).max(180),
        hookId: HookIdSchema,
        label: z.string().min(2).max(60),
        reason: z.string().min(4).max(240),
      }),
    )
    .max(8)
    .optional()
    .default([]),
  extractedOfferText: z
    .string()
    .transform((s) => s.slice(0, 6000))
    .optional()
    .default(""),
  imageRiskScore: z.preprocess(
    (val) => (val === null || val === undefined ? null : clampScore(val)),
    z.number().nullable().default(null),
  ),
  visualFindings: stringArrayCoerced.default([]),
  additionalRedFlags: stringArrayCoerced.default([]),
  additionalTrustSignals: stringArrayCoerced.default([]),
  contextualRiskDelta: z.preprocess(
    (val) => (typeof val === "number" && Number.isFinite(val) ? val : Number(val) || 0),
    z.number().transform((n) => Math.max(-15, Math.min(15, Math.round(n)))),
  ),
});

export type GeminiHookScores = Record<HookId, number>;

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
    "You are OfferXRay, an Indian job, internship, and task-scam forensic analyst.",
    "You receive preliminary DETERMINISTIC outputs from DNS/MX lookups, a 31-brand matrix, and regex-based 5-hook scanning. Because regex and static brand lists can miss creative wording or lesser-known companies, DOUBLE-CHECK EVERY LAYER:",
    "1. Brand & Impersonation Double-Check: Identify any company/organization claimed in the message/email/URL (aiClaimedBrand). Check if the sender email or portal host impersonates or mismatches that company (aiBrandImpersonationDetected + aiBrandImpersonationReason).",
    "2. 5-Hook Semantic Detector (aiHookScores, 0-100 each): Independently detect ALL semantic scams that regex cannot catch — including written-out rupee amounts ('three thousand rupees', 'four thousand'), 'refundable deposit' / 'laptop shipping fee', 'won the lottery' / prize lures (task_greed), hidden coercion, and social engineering. Never mistake explicit zero-fee disclaimers ('does not charge any fee') for a fee trap.",
    "3. Exact Phrase Detector (aiFlaggedPhrases): Return exact verbatim substrings copied strictly from the Submitted Message / Offer Text (never from the attached image unless that exact text also appears in the message body) for every semantic scam phrase — e.g. lottery claims, written-out fee/deposit requests, fake urgency, or impersonation.",
    hasImage
      ? "4. Multimodal Vision: An image is ATTACHED. Transcribe its visible text (including emails, URLs, UPI amounts, QR labels) into extractedOfferText, list visual forgery clues in visualFindings (missing CIN, fake government stamps, stretched logos, embedded payment QRs), and set imageRiskScore (0-100)."
      : "4. No image attached: leave extractedOfferText empty and imageRiskScore null.",
    "5. Synthesize a calm, plain-English 2-sentence summary (plainEnglishSummary), overall aiRiskScore (0-100), aiDetectedFeeTrap (boolean), and up to 3 non-redundant additionalRedFlags or additionalTrustSignals.",
    "CRITICAL RULE: Never contradict confirmed deterministic red flags (upfront fee, free Gmail HR impersonating an employer, .apk link, or typosquatted domain).",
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
  ].join("\n");

  const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [prompt];

  if (params.imageBase64?.trim()) {
    const cleaned = params.imageBase64.replace(/^data:[^;]+;base64,/, "").trim();
    const mimeType = params.imageMimeType?.trim() || "image/png";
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
              aiClaimedBrand: { type: Type.STRING, nullable: true },
              aiBrandImpersonationDetected: { type: Type.BOOLEAN },
              aiBrandImpersonationReason: { type: Type.STRING, nullable: true },
              aiHookScores: {
                type: Type.OBJECT,
                properties: {
                  fee_trap: { type: Type.INTEGER },
                  authority_impersonation: { type: Type.INTEGER },
                  artificial_urgency: { type: Type.INTEGER },
                  kyc_harvest: { type: Type.INTEGER },
                  task_greed: { type: Type.INTEGER },
                },
                required: [
                  "fee_trap",
                  "authority_impersonation",
                  "artificial_urgency",
                  "kyc_harvest",
                  "task_greed",
                ],
              },
              aiFlaggedPhrases: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phrase: { type: Type.STRING },
                    hookId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ["phrase", "hookId", "label", "reason"],
                },
              },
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
              "aiClaimedBrand",
              "aiBrandImpersonationDetected",
              "aiBrandImpersonationReason",
              "aiHookScores",
              "aiFlaggedPhrases",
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
        console.warn(`[OfferXRay] ${model} returned empty response or timed out.`);
        continue;
      }

      const rawText = response.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const parsed = GeminiOutputSchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        console.warn(`[OfferXRay] ${model} schema mismatch:`, parsed.error.flatten());
        continue;
      }

      return { usedGemini: true, modelUsed: model, data: parsed.data };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[OfferXRay] ${model} fallback triggered:`, msg.slice(0, 220));
    }
  }

  return { usedGemini: false, modelUsed: null, data: null };
}
