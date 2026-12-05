import type {
  ActionKit,
  DomainAuditResult,
  HighlightedClause,
  HookId,
  HookScore,
  VerdictLevel,
} from "./types";

interface RulePattern {
  regex: RegExp;
  hookId: HookId | "verified_signal";
  label: string;
  weight: number;
  reason: string;
}

const NEGATED_FEE_REGEX =
  /\b(?:does\s+not|do\s+not|never|no|without)\s+(?:charge|ask(?:\s+for)?|collect|demand|require)\s+(?:any\s+)?(?:fee|fees|deposit|money|payment|charges?)\b/i;

const RULES: RulePattern[] = [
  // 1. Fee / Deposit Trap
  {
    regex:
      /(?:refundable\s+)?(?:security|laptop|equipment|training|registration|onboarding|processing|verification|hiring|joining|interview|job|application|portal|document|background|caution)\s+(?:deposit|fee|fees|charge|charges)(?:\s+of\s+(?:₹|rs\.?|inr|\$)?\s?[\d,]+)?/gi,
    hookId: "fee_trap",
    label: "Fee / Deposit Trap",
    weight: 45,
    reason:
      "Legitimate employers never charge candidates a hiring, security, laptop, training, or onboarding fee.",
  },
  {
    regex:
      /(?:send(?:\s+us)?|pay|deposit|transfer|remit)\s+(?:a\s+|an\s+|just\s+|only\s+)?refundable\s+(?:deposit|fee|charge|amount)(?:\s+of\s+(?:only\s+)?(?:[^.,;\n]{1,35}))?/gi,
    hookId: "fee_trap",
    label: "Refundable Deposit Trap",
    weight: 48,
    reason:
      "Asking you to send a 'refundable deposit' to claim a laptop, prize, or job is a classic advance-fee scam.",
  },
  {
    regex:
      /(?:pay|deposit|transfer|send|remit|recharge|submit)\s+(?:us\s+)?(?:a\s+|an\s+|just\s+|only\s+)?(?:(?:₹|rs\.?|inr|\$)\s*)?[\d,]{3,}(?:\s+(?:via|through|using)\s+upi|\s+(?:as|for|towards)\s+(?:[a-z]+\s+){0,3}(?:fee|fees|deposit|charge|charges|onboarding|verification|registration))?/gi,
    hookId: "fee_trap",
    label: "Upfront Payment Demand",
    weight: 45,
    reason: "Hiring outreach asking you to transfer money upfront is a classic financial trap.",
  },
  {
    regex: /(?:vip|merchant)\s+(?:task\s+)?plan(?:\s+for\s+[\d.]+%\s+commission)?/gi,
    hookId: "fee_trap",
    label: "Prepaid VIP Plan",
    weight: 42,
    reason: "Requiring workers to buy a VIP or merchant tier to unlock earnings is a prepaid task scam.",
  },
  {
    regex: /[a-z0-9._-]+\.apk\b/gi,
    hookId: "fee_trap",
    label: "Malicious APK Sideload",
    weight: 42,
    reason:
      "Legitimate employers never distribute Android .apk files outside official app stores (high malware/OTP-theft risk).",
  },

  // 2. Task / Greed Ladder
  {
    regex:
      /earn\s+(?:₹|rs\.?|inr)\s?[\d,]+(?:\s*(?:to|-|–)\s*(?:₹|rs\.?|inr)?\s?[\d,]+)?\s*(?:per\s+day|daily|every\s+day)/gi,
    hookId: "task_greed",
    label: "Unrealistic Daily Pay Lure",
    weight: 35,
    reason: "Exaggerated daily income claims for simple phone tasks are the hallmark of task scams.",
  },
  {
    regex: /(?:liking|subscribe\s+to)\s+youtube\s+videos|rating\s+hotel\s+listings?|complete\s+\d+\s+trial\s+tasks/gi,
    hookId: "task_greed",
    label: "Paid-Per-Click Task Bait",
    weight: 36,
    reason: "Paying users to rate hotels or like videos is used to hook victims into prepaid recharge ladders.",
  },
  {
    regex: /(?:₹|rs\.?|inr)\s?[\d,]+\s+(?:instant\s+)?(?:upi\s+)?(?:bonus|cashback|signing\s+bonus)/gi,
    hookId: "task_greed",
    label: "Instant Bonus Bait",
    weight: 28,
    reason: "Small instant UPI payouts or urgent signing-bonus promises are used to manufacture trust quickly.",
  },
  {
    regex: /\b(?:won|win|winner\s+of)\s+(?:the\s+|a\s+)?(?:lottery|lucky\s+draw|prize|jackpot)(?:\s+(?:at|from)\s+[a-z0-9._-]+)?/gi,
    hookId: "task_greed",
    label: "Lottery / Prize Bait",
    weight: 45,
    reason: "Fake lottery or prize notifications claiming you won a laptop or cash are advance-fee scams.",
  },

  // 3. Premature KYC / Identity Harvest
  {
    regex:
      /(?:aadhaar|aadhar)(?:\s+front\/back)?(?:\s*(?:,|&|and)\s*pan(?:\s+card)?)?(?:\s*(?:,|&|and)\s*(?:cancelled\s+cheque|bank\s+passbook|copy))?/gi,
    hookId: "kyc_harvest",
    label: "Premature KYC Harvest",
    weight: 30,
    reason:
      "Collecting Aadhaar, PAN, or bank cheques over chat/unverified links risks identity theft and mule-loan fraud.",
  },
  {
    regex: /(?:share|send)\s+(?:your\s+)?(?:otp|upi\s+pin|bank\s+details)/gi,
    hookId: "kyc_harvest",
    label: "Credential / OTP Request",
    weight: 45,
    reason: "No employer ever needs your OTP or UPI PIN during hiring.",
  },

  // 4. Authority / Brand Impersonation
  {
    regex: /telegram\s+(?:receptionist|mentor|hr)\s+@[a-z0-9_]+/gi,
    hookId: "authority_impersonation",
    label: "Anonymous Telegram Recruiter",
    weight: 28,
    reason: "Scammers funnel victims to disposable Telegram handles to avoid corporate email & telecom trails.",
  },
  {
    regex: /[a-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail|rediffmail)\.(?:com|co\.in|in)/gi,
    hookId: "authority_impersonation",
    label: "Free Consumer HR Email",
    weight: 24,
    reason: "Major companies do not issue official job offers from personal consumer email accounts.",
  },

  // 5. Artificial Urgency
  {
    regex:
      /(?:before\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\s+today|within\s+\d+\s+(?:hours?|minutes?)|expires?\s+(?:tonight|today)|only\s+\d+\s+seats?\s+left|seat\s+passes\s+to\s+the\s+next\s+candidate)/gi,
    hookId: "artificial_urgency",
    label: "Artificial Urgency",
    weight: 22,
    reason: "Tight same-day countdowns are engineered to stop you from verifying with family or placement cells.",
  },
];

export interface ManipulationAnalysis {
  riskScore: number;
  verdict: VerdictLevel;
  verdictHeadline: string;
  plainEnglishSummary: string;
  hooks: HookScore[];
  highlightedClauses: HighlightedClause[];
  trustSignals: string[];
  redFlags: string[];
  actionKit: ActionKit;
}

function addEvidence(
  bucket: Record<HookId, { score: number; evidences: string[] }>,
  hookId: HookId,
  delta: number,
  evidence: string,
) {
  bucket[hookId].score = Math.min(100, bucket[hookId].score + delta);
  if (evidence && !bucket[hookId].evidences.includes(evidence)) {
    bucket[hookId].evidences.push(evidence);
  }
}

export function runManipulationAnalysis(
  text: string,
  domainAudit: DomainAuditResult,
): ManipulationAnalysis {
  const hookState: Record<HookId, { score: number; evidences: string[] }> = {
    fee_trap: { score: 0, evidences: [] },
    authority_impersonation: { score: 0, evidences: [] },
    artificial_urgency: { score: 0, evidences: [] },
    kyc_harvest: { score: 0, evidences: [] },
    task_greed: { score: 0, evidences: [] },
  };

  const candidates: HighlightedClause[] = [];
  const redFlags: string[] = [];
  const trustSignals: string[] = [];

  // Check for explicit zero-fee compliance statement first
  const negatedMatch = text.match(NEGATED_FEE_REGEX);
  if (negatedMatch && negatedMatch.index !== undefined) {
    trustSignals.push("Message explicitly states no hiring or recruitment fee is charged.");
    candidates.push({
      start: negatedMatch.index,
      end: negatedMatch.index + negatedMatch[0].length,
      phrase: negatedMatch[0],
      hookId: "verified_signal",
      label: "Zero-Fee Compliance",
      reason: "Explicitly confirms no recruitment or security deposit fee.",
    });
  }

  // Run regex clause detection
  for (const rule of RULES) {
    rule.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;

      // Skip fee rules if the matched window overlaps a negated fee disclaimer
      if (
        rule.hookId === "fee_trap" &&
        negatedMatch &&
        negatedMatch.index !== undefined &&
        start >= negatedMatch.index - 25 &&
        end <= negatedMatch.index + negatedMatch[0].length + 25
      ) {
        continue;
      }

      if (rule.hookId !== "verified_signal") {
        addEvidence(hookState, rule.hookId, rule.weight, match[0]);
      }

      candidates.push({
        start,
        end,
        phrase: match[0],
        hookId: rule.hookId,
        label: rule.label,
        reason: rule.reason,
      });
    }
  }

  // Highlight sender/portal mentions inside text if present
  if (domainAudit.senderEmail) {
    const idx = text.toLowerCase().indexOf(domainAudit.senderEmail.toLowerCase());
    if (idx !== -1 && domainAudit.senderDomainMatchesBrand === true) {
      candidates.push({
        start: idx,
        end: idx + domainAudit.senderEmail.length,
        phrase: text.slice(idx, idx + domainAudit.senderEmail.length),
        hookId: "verified_signal",
        label: "Verified Corporate Sender",
        reason: `Matches official corporate domain ${domainAudit.officialDomain}.`,
      });
    }
  }

  if (domainAudit.portalUrl) {
    const idx = text.toLowerCase().indexOf(domainAudit.portalUrl.toLowerCase());
    if (idx !== -1) {
      if (domainAudit.portalDomainMatchesBrand === true) {
        candidates.push({
          start: idx,
          end: idx + domainAudit.portalUrl.length,
          phrase: text.slice(idx, idx + domainAudit.portalUrl.length),
          hookId: "verified_signal",
          label: "Official Corporate Portal",
          reason: `Hosted cleanly under official domain ${domainAudit.officialDomain}.`,
        });
      } else if (
        domainAudit.typosquatting.detected ||
        domainAudit.suspiciousTld ||
        domainAudit.isShortener ||
        domainAudit.hasApkDownload
      ) {
        candidates.push({
          start: idx,
          end: idx + domainAudit.portalUrl.length,
          phrase: text.slice(idx, idx + domainAudit.portalUrl.length),
          hookId: "authority_impersonation",
          label: domainAudit.hasApkDownload
            ? "Malicious APK Link"
            : domainAudit.isShortener
              ? "Obfuscated Short Link"
              : "Suspicious / Lookalike Portal",
          reason:
            domainAudit.typosquatting.reason ??
            "Link does not belong to an official verified corporate domain.",
        });
      }
    }
  }

  // Domain-driven forensic signals
  if (domainAudit.claimedBrand && domainAudit.isFreeEmail) {
    addEvidence(
      hookState,
      "authority_impersonation",
      45,
      `${domainAudit.senderEmail} impersonating ${domainAudit.claimedBrand}`,
    );
    redFlags.push(
      `Recruiter uses free consumer email (${domainAudit.senderDomain}) while claiming to represent ${domainAudit.claimedBrand} (official: ${domainAudit.officialDomain}).`,
    );
  } else if (domainAudit.isFreeEmail && domainAudit.senderEmail) {
    addEvidence(hookState, "authority_impersonation", 20, domainAudit.senderEmail);
    redFlags.push(`Outreach comes from unverified consumer email (${domainAudit.senderEmail}).`);
  }

  if (domainAudit.senderDomainMatchesBrand === false && !domainAudit.isFreeEmail) {
    addEvidence(
      hookState,
      "authority_impersonation",
      48,
      `${domainAudit.senderDomain} vs ${domainAudit.officialDomain}`,
    );
    redFlags.push(
      `Sender domain "${domainAudit.senderDomain}" does NOT match official ${domainAudit.claimedBrand} domain (${domainAudit.officialDomain}).`,
    );
  }

  if (domainAudit.typosquatting.detected && domainAudit.typosquatting.reason) {
    addEvidence(hookState, "authority_impersonation", 45, domainAudit.portalHost ?? "lookalike");
    redFlags.push(domainAudit.typosquatting.reason);
  }

  if (domainAudit.suspiciousTld && domainAudit.portalHost) {
    addEvidence(hookState, "authority_impersonation", 25, domainAudit.portalHost);
    redFlags.push(`Portal "${domainAudit.portalHost}" uses a high-risk disposable TLD.`);
  }

  if (domainAudit.isShortener && domainAudit.portalHost) {
    addEvidence(hookState, "authority_impersonation", 25, domainAudit.portalHost);
    redFlags.push(`Uses URL shortener (${domainAudit.portalHost}) to mask final destination.`);
  }

  if (domainAudit.hasApkDownload) {
    addEvidence(hookState, "fee_trap", 45, ".apk download link");
    redFlags.push("Link distributes an Android .apk file instead of an official portal or Play Store app.");
  }

  if (domainAudit.senderMxValid === false && domainAudit.senderDomain) {
    addEvidence(hookState, "authority_impersonation", 25, "Missing MX records");
    redFlags.push(`Sender domain "${domainAudit.senderDomain}" has no active mail (MX) records.`);
  }

  // Positive trust signals
  if (domainAudit.claimedBrand && domainAudit.senderDomainMatchesBrand === true) {
    trustSignals.push(
      `Sender domain (@${domainAudit.senderDomain}) matches official ${domainAudit.claimedBrand} domain.`,
    );
  }
  if (domainAudit.senderMxValid === true && domainAudit.senderDomainMatchesBrand === true) {
    trustSignals.push(`Verified active corporate MX records for ${domainAudit.senderDomain}.`);
  }
  if (domainAudit.claimedBrand && domainAudit.portalDomainMatchesBrand === true) {
    trustSignals.push(
      `Portal URL (${domainAudit.portalHost}) is an official subdomain of ${domainAudit.officialDomain}.`,
    );
  }
  if (hookState.fee_trap.score === 0 && !domainAudit.hasApkDownload) {
    trustSignals.push("No upfront deposit, onboarding fee, or .apk sideload trap detected.");
  }
  if (hookState.artificial_urgency.score === 0) {
    trustSignals.push("No high-pressure same-day countdown detected.");
  }

  // Deduplicate & sort non-overlapping highlighted clauses
  candidates.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const highlightedClauses: HighlightedClause[] = [];
  let cursor = 0;
  for (const clause of candidates) {
    if (clause.start < cursor) continue;
    highlightedClauses.push(clause);
    cursor = clause.end;
  }

  // Add text-derived red flags if any hook fired without domain flag
  if (hookState.fee_trap.score >= 30) {
    redFlags.push(
      `Payment-direction inversion: ${hookState.fee_trap.evidences.join("; ")} (real employers pay you, never vice versa).`,
    );
  }
  if (hookState.task_greed.score >= 30) {
    redFlags.push(
      `Task/greed bait detected: ${hookState.task_greed.evidences.join("; ")}.`,
    );
  }
  if (hookState.kyc_harvest.score >= 25) {
    redFlags.push(
      `Premature sensitive KYC/credential request: ${hookState.kyc_harvest.evidences.join("; ")}.`,
    );
  }
  if (hookState.artificial_urgency.score >= 20) {
    redFlags.push(
      `Artificial urgency pressure: ${hookState.artificial_urgency.evidences.join("; ")}.`,
    );
  }

  // Compute calibrated score
  const rawScore =
    hookState.fee_trap.score * 0.42 +
    hookState.authority_impersonation.score * 0.34 +
    hookState.task_greed.score * 0.3 +
    hookState.kyc_harvest.score * 0.24 +
    hookState.artificial_urgency.score * 0.16;

  // Boost when multiple distinct manipulation vectors combine
  const activeHooksCount = Object.values(hookState).filter((h) => h.score >= 25).length;
  const comboBoost = activeHooksCount >= 3 ? 18 : activeHooksCount === 2 ? 12 : 0;
  const fraudPairFloor =
    hookState.fee_trap.score >= 40 && hookState.task_greed.score >= 40
      ? 72
      : hookState.fee_trap.score >= 85
        ? 70
        : 0;
  const trustDiscount =
    domainAudit.senderDomainMatchesBrand === true &&
    domainAudit.portalDomainMatchesBrand === true &&
    hookState.fee_trap.score === 0
      ? 20
      : 0;

  const riskScore = Math.max(
    4,
    fraudPairFloor,
    Math.min(99, Math.round(rawScore + comboBoost - trustDiscount)),
  );

  const verdict: VerdictLevel =
    riskScore >= 65 ? "DANGER" : riskScore >= 32 ? "CAUTION" : "SAFE";

  const verdictHeadline =
    verdict === "DANGER"
      ? hookState.task_greed.score >= 60
        ? "CRITICAL SCAM · PREPAID TASK / BAIT TRAP"
        : domainAudit.hasApkDownload
          ? "DANGER · MALWARE APK & IDENTITY THEFT"
          : "DO NOT PAY · HIGH-CONFIDENCE SCAM"
      : verdict === "CAUTION"
        ? "CAUTION · UNVERIFIED HIRING SIGNALS"
        : "LOOKS LEGITIMATE · VERIFIED OFFICIAL SIGNALS";

  const plainEnglishSummary =
    verdict === "DANGER"
      ? `${redFlags[0] ?? "Multiple scam indicators detected."} Never pay a deposit, install an APK, or send Aadhaar/PAN to unverified recruiters.`
      : verdict === "CAUTION"
        ? "Some details could not be independently matched to an official corporate domain. Verify directly on the company's official careers site before sharing documents or money."
        : `All core checks align cleanly${domainAudit.claimedBrand ? ` with ${domainAudit.claimedBrand}` : ""}. No upfront fees, lookalike domains, or pressure tactics were detected.`;

  const hooks: HookScore[] = [
    {
      id: "fee_trap",
      name: "Fee / Deposit Trap",
      score: hookState.fee_trap.score,
      evidence: hookState.fee_trap.evidences[0] ?? "Zero upfront payment or APK demand",
    },
    {
      id: "authority_impersonation",
      name: "Authority & Brand Impersonation",
      score: hookState.authority_impersonation.score,
      evidence:
        hookState.authority_impersonation.evidences[0] ??
        (domainAudit.senderDomainMatchesBrand ? `Verified @${domainAudit.senderDomain}` : "No brand spoofing spotted"),
    },
    {
      id: "artificial_urgency",
      name: "Artificial Urgency",
      score: hookState.artificial_urgency.score,
      evidence: hookState.artificial_urgency.evidences[0] ?? "No same-day panic countdown",
    },
    {
      id: "kyc_harvest",
      name: "Premature KYC Harvest",
      score: hookState.kyc_harvest.score,
      evidence: hookState.kyc_harvest.evidences[0] ?? "No premature Aadhaar/PAN/OTP demand",
    },
    {
      id: "task_greed",
      name: "Prepaid Task / Greed Ladder",
      score: hookState.task_greed.score,
      evidence: hookState.task_greed.evidences[0] ?? "No paid-per-click task lure",
    },
  ];

  const officialVerifyUrl = domainAudit.officialCareersUrl ?? "https://cybercrime.gov.in";
  const officialVerifyLabel = domainAudit.claimedBrand
    ? `${domainAudit.claimedBrand} Official Careers`
    : "National Cybercrime Portal";

  const safeReply =
    verdict === "SAFE"
      ? `Thank you! I will verify and confirm my offer directly through ${officialVerifyUrl}.`
      : domainAudit.officialDomain
        ? `Thank you for reaching out. Please email this offer from an official @${domainAudit.officialDomain} address with my portal reference ID. Legitimate hiring never requires any deposit or third-party app.`
        : "I do not participate in upfront-fee hiring or Telegram task schemes. Please do not contact this number again.";

  const cybercrimeReportSummary = [
    `[OfferXRay Incident Summary]`,
    `Verdict: ${verdictHeadline} (Risk ${riskScore}/100)`,
    domainAudit.claimedBrand ? `Impersonated Brand: ${domainAudit.claimedBrand}` : null,
    domainAudit.senderEmail ? `Sender Email: ${domainAudit.senderEmail}` : null,
    domainAudit.portalUrl ? `Suspicious URL: ${domainAudit.portalUrl}` : null,
    `Top Red Flags: ${redFlags.slice(0, 3).join(" | ") || "None"}`,
    `Helpline: Call 1930 or report at https://cybercrime.gov.in`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    riskScore,
    verdict,
    verdictHeadline,
    plainEnglishSummary,
    hooks,
    highlightedClauses,
    trustSignals,
    redFlags: Array.from(new Set(redFlags)),
    actionKit: {
      officialVerifyUrl,
      officialVerifyLabel,
      safeReply,
      cybercrimeReportSummary,
    },
  };
}
