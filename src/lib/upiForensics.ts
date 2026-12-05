import type { UpiAuditResult } from "./types";

const UPI_VPA_REGEX =
  /\b([a-z0-9._-]{3,}@(?:ybl|okicici|okhdfcbank|oksbi|okaxis|paytm|ibl|axl|apl|sbi|icici|hdfcbank|axisbank|kotak|upi|pingpay|waicici|wahdfcbank|wasbi))\b/i;

const UPI_URI_REGEX = /upi:\/\/pay\?[^\s"'<>]+/i;

const PUSH_WARNING =
  "UPI QR codes and upi://pay links ALWAYS debit money from your account. Legitimate employers never ask candidates to scan a QR or enter a UPI PIN to verify identity or receive bonuses.";

export function parseUpiPayUri(uri: string): {
  payeeVpa: string | null;
  payeeName: string | null;
  amountInr: string | null;
  transactionNote: string | null;
} {
  try {
    const normalized = uri.replace(/^upi:\/\/pay/i, "https://upi.local/pay");
    const parsed = new URL(normalized);
    const pa = parsed.searchParams.get("pa");
    const pn = parsed.searchParams.get("pn");
    const am = parsed.searchParams.get("am");
    const tn = parsed.searchParams.get("tn");
    return {
      payeeVpa: pa ? pa.trim() : null,
      payeeName: pn ? pn.trim() : null,
      amountInr: am ? am.trim() : null,
      transactionNote: tn ? tn.trim() : null,
    };
  } catch {
    return { payeeVpa: null, payeeName: null, amountInr: null, transactionNote: null };
  }
}

export function runUpiForensics(
  text: string,
  portalUrl?: string,
  decodedQrPayload?: string,
): UpiAuditResult {
  const qr = decodedQrPayload?.trim();
  if (qr && /^upi:\/\/pay\b/i.test(qr)) {
    const parsed = parseUpiPayUri(qr);
    return {
      detected: true,
      source: "qr_image",
      rawPayload: qr,
      payeeVpa: parsed.payeeVpa,
      payeeName: parsed.payeeName,
      amountInr: parsed.amountInr,
      transactionNote: parsed.transactionNote,
      isPushPaymentTrap: true,
      warning: PUSH_WARNING,
    };
  }

  const combined = `${text} ${portalUrl ?? ""}`;
  const uriMatch = combined.match(UPI_URI_REGEX);
  if (uriMatch) {
    const parsed = parseUpiPayUri(uriMatch[0]);
    return {
      detected: true,
      source: "text_uri",
      rawPayload: uriMatch[0],
      payeeVpa: parsed.payeeVpa,
      payeeName: parsed.payeeName,
      amountInr: parsed.amountInr,
      transactionNote: parsed.transactionNote,
      isPushPaymentTrap: true,
      warning: PUSH_WARNING,
    };
  }

  const vpaMatch = combined.match(UPI_VPA_REGEX);
  if (vpaMatch) {
    return {
      detected: true,
      source: "vpa_mention",
      rawPayload: vpaMatch[1],
      payeeVpa: vpaMatch[1].toLowerCase(),
      payeeName: null,
      amountInr: null,
      transactionNote: null,
      isPushPaymentTrap: true,
      warning: PUSH_WARNING,
    };
  }

  return {
    detected: false,
    source: null,
    rawPayload: null,
    payeeVpa: null,
    payeeName: null,
    amountInr: null,
    transactionNote: null,
    isPushPaymentTrap: false,
    warning: PUSH_WARNING,
  };
}
