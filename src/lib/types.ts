export type VerdictLevel = "DANGER" | "CAUTION" | "SAFE";

export type HookId =
  | "fee_trap"
  | "authority_impersonation"
  | "artificial_urgency"
  | "kyc_harvest"
  | "task_greed";

export interface AnalyzeRequest {
  text: string;
  recruiterEmail?: string;
  portalUrl?: string;
  imageBase64?: string;
  imageMimeType?: string;
  decodedQrPayload?: string;
}

export interface UpiAuditResult {
  detected: boolean;
  source: "qr_image" | "text_uri" | "vpa_mention" | null;
  rawPayload: string | null;
  payeeVpa: string | null;
  payeeName: string | null;
  amountInr: string | null;
  transactionNote: string | null;
  isPushPaymentTrap: boolean;
  warning: string;
}

export interface PipelineStep {
  step: "dns_mx" | "brand_matrix" | "manipulation_hooks" | "ai_multimodal";
  label: string;
  status: "completed" | "skipped" | "fallback";
  durationMs: number;
}

export interface LivePageFetchResult {
  fetched: boolean;
  finalUrl: string | null;
  statusCode: number | null;
  pageTitle: string | null;
  redirectedToDifferentHost: boolean;
  note: string;
}

export interface DomainAuditResult {
  claimedBrand: string | null;
  officialDomain: string | null;
  officialCareersUrl: string | null;
  senderEmail: string | null;
  senderDomain: string | null;
  isFreeEmail: boolean;
  senderMxValid: boolean | null;
  senderDomainMatchesBrand: boolean | null;
  portalUrl: string | null;
  portalHost: string | null;
  portalDnsValid: boolean | null;
  portalDomainMatchesBrand: boolean | null;
  suspiciousTld: boolean;
  isShortener: boolean;
  hasApkDownload: boolean;
  typosquatting: {
    detected: boolean;
    reason: string | null;
    editDistance: number | null;
  };
  livePageFetch: LivePageFetchResult;
}

export interface HookScore {
  id: HookId;
  name: string;
  score: number;
  evidence: string;
}

export interface HighlightedClause {
  start: number;
  end: number;
  phrase: string;
  hookId: HookId | "verified_signal";
  label: string;
  reason: string;
}

export interface ActionKit {
  officialVerifyUrl: string;
  officialVerifyLabel: string;
  safeReply: string;
  cybercrimeReportSummary: string;
}

export interface GeminiSignals {
  model: string;
  contextualRiskDelta: number;
  redFlags: string[];
  trustSignals: string[];
  visualFindings: string[];
}

export interface AnalyzeResponse {
  riskScore: number;
  verdict: VerdictLevel;
  verdictHeadline: string;
  plainEnglishSummary: string;
  extractedText?: string;
  engineMode: "hybrid_gemini_and_dns" | "deterministic_fallback";
  geminiSignals?: GeminiSignals | null;
  pipelineSteps: PipelineStep[];
  domainAudit: DomainAuditResult;
  upiAudit?: UpiAuditResult | null;
  hooks: HookScore[];
  highlightedClauses: HighlightedClause[];
  visualFindings: string[];
  trustSignals: string[];
  redFlags: string[];
  actionKit: ActionKit;
}

export interface PresetScenario {
  id: string;
  shortTitle: string;
  tag: string;
  expectedVerdict: VerdictLevel;
  recruiterEmail: string;
  portalUrl: string;
  text: string;
  hasSampleImage: boolean;
  sampleImageTitle?: string;
}
