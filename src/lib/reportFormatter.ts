import type { AnalyzeResponse } from "./types";

/** Ensures external links strictly use http(s) before rendering in anchor hrefs. */
export function safeExternalHttpUrl(rawUrl: string | null | undefined, fallback = "https://cybercrime.gov.in"): string {
  if (!rawUrl) return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe fallback
  }
  return fallback;
}

export interface TextReportParams {
  analysis: AnalyzeResponse;
  analyzedText: string;
  recruiterEmail: string;
  portalUrl: string;
}

/** Builds a plain-text forensic evidence dossier for 1930 / cybercrime.gov.in submissions. */
export function buildTextReport({
  analysis,
  analyzedText,
  recruiterEmail,
  portalUrl,
}: TextReportParams): string {
  const lines: string[] = [
    "================================================================",
    "OFFERXRAY — FORENSIC RECRUITMENT VERIFICATION REPORT",
    `Generated: ${new Date().toISOString()}`,
    "================================================================",
    `VERDICT: ${analysis.verdict} — ${analysis.verdictHeadline}`,
    `RISK SCORE: ${analysis.riskScore} / 100`,
    `ENGINE MODE: ${analysis.engineMode}`,
    "",
    "SUMMARY:",
    analysis.plainEnglishSummary,
    "",
    "SUBMITTED DETAILS:",
    `- Recruiter Email: ${recruiterEmail || analysis.domainAudit.senderEmail || "None"}`,
    `- Portal URL: ${portalUrl || analysis.domainAudit.portalUrl || "None"}`,
    `- Message Text: ${analyzedText || "(None provided)"}`,
    "",
    "DOMAIN, DNS & BRAND AUDIT:",
    `- Claimed Brand: ${analysis.domainAudit.claimedBrand ?? "Unverified"}`,
    `- Official Domain: ${analysis.domainAudit.officialDomain ?? "None"}`,
    `- Sender Domain Matches Brand: ${String(analysis.domainAudit.senderDomainMatchesBrand)}`,
    `- Sender MX Valid: ${String(analysis.domainAudit.senderMxValid)}`,
    `- Portal DNS Valid: ${String(analysis.domainAudit.portalDnsValid)}`,
    `- Typosquatting Detected: ${analysis.domainAudit.typosquatting.detected} (${analysis.domainAudit.typosquatting.reason ?? "Clear"})`,
  ];

  if (analysis.upiAudit?.detected) {
    lines.push(
      "",
      "UPI QR & PAYMENT PAYLOAD DISSECTOR:",
      `- Source: ${analysis.upiAudit.source}`,
      `- Payee UPI ID (pa): ${analysis.upiAudit.payeeVpa ?? "Unknown"}`,
      `- Payee Name (pn): ${analysis.upiAudit.payeeName ?? "Unknown"}`,
      `- Requested Debit (am): ${analysis.upiAudit.amountInr ? `INR ${analysis.upiAudit.amountInr}` : "Unspecified"}`,
      `- Warning: ${analysis.upiAudit.warning}`,
    );
  }

  lines.push(
    "",
    "5-HOOK MANIPULATION PROFILE:",
    ...analysis.hooks.map((h) => `- ${h.name}: ${h.score}/100 (${h.evidence})`),
    "",
    "WARNING SIGNS / RED FLAGS:",
    ...(analysis.redFlags.length ? analysis.redFlags.map((r) => `- ${r}`) : ["- None"]),
    "",
    "GOOD SIGNS / TRUST SIGNALS:",
    ...(analysis.trustSignals.length ? analysis.trustSignals.map((t) => `- ${t}`) : ["- None"]),
    "",
    "RECOMMENDED ACTIONS:",
    `- Official Verify Portal: ${safeExternalHttpUrl(analysis.actionKit.officialVerifyUrl)}`,
    `- Safe Reply: ${analysis.actionKit.safeReply}`,
    analysis.verdict === "SAFE"
      ? "- No scam indicators detected. Always confirm final onboarding directly on the verified corporate portal above."
      : "- If paid or Aadhaar/PAN shared: Dial 1930 immediately or file at https://cybercrime.gov.in",
    "================================================================",
  );

  return lines.join("\n");
}
