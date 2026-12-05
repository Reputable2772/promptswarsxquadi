import { describe, expect, it } from "vitest";
import { analyzeOffer } from "./analyzeOffer";
import {
  detectClaimedBrand,
  evaluateTyposquatting,
  isPrivateOrReservedIp,
  isUnsafeHostname,
  levenshteinDistance,
} from "./domainForensics";
import { PRESET_SCENARIOS } from "./presets";

describe("OfferShield Forensic Engine", () => {
  it("detects Fake TCS Deposit Scam with free-email impersonation and fee trap", async () => {
    const tcsScam = PRESET_SCENARIOS.find((p) => p.id === "tcs-deposit")!;
    const res = await analyzeOffer(
      {
        text: tcsScam.text,
        recruiterEmail: tcsScam.recruiterEmail,
        portalUrl: tcsScam.portalUrl,
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("DANGER");
    expect(res.riskScore).toBeGreaterThanOrEqual(75);
    expect(res.domainAudit.claimedBrand).toContain("TCS");
    expect(res.domainAudit.isFreeEmail).toBe(true);
    expect(res.domainAudit.senderDomainMatchesBrand).toBe(false);
    expect(res.domainAudit.suspiciousTld).toBe(true);
    expect(res.domainAudit.typosquatting.detected).toBe(true);
    expect(res.upiAudit?.detected).toBe(true);
    expect(res.upiAudit?.source).toBe("text_uri");
    expect(res.upiAudit?.payeeVpa).toBe("tcs.onboarddesk@ybl");
    expect(res.upiAudit?.amountInr).toBe("2499");
    expect(res.hooks.find((h) => h.id === "fee_trap")!.score).toBeGreaterThanOrEqual(40);
    expect(res.highlightedClauses.length).toBeGreaterThanOrEqual(3);
  });

  it("detects Telegram Prepaid Task Scam", async () => {
    const taskScam = PRESET_SCENARIOS.find((p) => p.id === "telegram-task")!;
    const res = await analyzeOffer(
      {
        text: taskScam.text,
        recruiterEmail: taskScam.recruiterEmail,
        portalUrl: taskScam.portalUrl,
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("DANGER");
    expect(res.riskScore).toBeGreaterThanOrEqual(75);
    expect(res.domainAudit.isShortener).toBe(true);
    expect(res.upiAudit?.detected).toBe(true);
    expect(res.upiAudit?.source).toBe("vpa_mention");
    expect(res.upiAudit?.payeeVpa).toBe("taskdesk.vip88@okicici");
    expect(res.hooks.find((h) => h.id === "task_greed")!.score).toBeGreaterThanOrEqual(60);
    expect(res.hooks.find((h) => h.id === "fee_trap")!.score).toBeGreaterThanOrEqual(40);
  });

  it("detects Fake Infosys APK + KYC harvest + lookalike domain", async () => {
    const infyScam = PRESET_SCENARIOS.find((p) => p.id === "infosys-xray")!;
    const res = await analyzeOffer(
      {
        text: infyScam.text,
        recruiterEmail: infyScam.recruiterEmail,
        portalUrl: infyScam.portalUrl,
        decodedQrPayload:
          "upi://pay?pa=infy.hrdesk@ybl&pn=Infosys%20Onboarding&am=1850&cu=INR&tn=VerificationFee",
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("DANGER");
    expect(res.domainAudit.hasApkDownload).toBe(true);
    expect(res.domainAudit.typosquatting.detected).toBe(true);
    expect(res.upiAudit?.detected).toBe(true);
    expect(res.upiAudit?.source).toBe("qr_image");
    expect(res.upiAudit?.payeeVpa).toBe("infy.hrdesk@ybl");
    expect(res.upiAudit?.amountInr).toBe("1850");
    expect(res.hooks.find((h) => h.id === "kyc_harvest")!.score).toBeGreaterThanOrEqual(30);
    expect(res.verdictHeadline).toContain("APK");
  });

  it("passes Legitimate Campus Offer Control with zero false positives", async () => {
    const legit = PRESET_SCENARIOS.find((p) => p.id === "legit-control")!;
    const res = await analyzeOffer(
      {
        text: legit.text,
        recruiterEmail: legit.recruiterEmail,
        portalUrl: legit.portalUrl,
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("SAFE");
    expect(res.riskScore).toBeLessThanOrEqual(15);
    expect(res.domainAudit.senderDomainMatchesBrand).toBe(true);
    expect(res.domainAudit.portalDomainMatchesBrand).toBe(true);
    expect(res.upiAudit).toBeNull();
    expect(res.redFlags).toHaveLength(0);
    expect(res.trustSignals.length).toBeGreaterThanOrEqual(3);
    expect(res.hooks.find((h) => h.id === "fee_trap")!.score).toBe(0);
  });

  it("computes Levenshtein/homoglyph lookalikes and blocks private SSRF hostnames", () => {
    expect(levenshteinDistance("arnazon", "amazon")).toBe(2);
    expect(levenshteinDistance("amazan", "amazon")).toBe(1);
    const brand = detectClaimedBrand("Hiring at Amazon India");
    expect(brand?.id).toBe("amazon");

    expect(evaluateTyposquatting(["arnazon-jobs.com"], brand).detected).toBe(true);
    expect(evaluateTyposquatting(["amaz0n-careers.xyz"], brand).detected).toBe(true);
    expect(evaluateTyposquatting(["amazn-hiring.com"], brand).detected).toBe(true);

    expect(isUnsafeHostname("localhost")).toBe(true);
    expect(isUnsafeHostname("127.0.0.1")).toBe(true);
    expect(isUnsafeHostname("169.254.169.254")).toBe(true);
    expect(isUnsafeHostname("192.168.1.10")).toBe(true);
    expect(isUnsafeHostname("[::1]")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("100.64.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
    expect(isUnsafeHostname("careers.tcs.com")).toBe(false);
  });

  it("supports custom checks with only recruiter email and portal URL (no body text)", async () => {
    const res = await analyzeOffer(
      {
        text: "",
        recruiterEmail: "hr@amazon-hiring-portal.xyz",
        portalUrl: "https://amazon-hiring-portal.xyz/apply",
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.domainAudit.claimedBrand).toBe("Amazon");
    expect(res.domainAudit.typosquatting.detected).toBe(true);
    expect(res.domainAudit.suspiciousTld).toBe(true);
    expect(res.verdict).toBe("CAUTION");
  });

  it("catches natural phrasing like 'pay 3,999 as hiring fee' with lookalike domain + Gmail as DANGER", async () => {
    const res = await analyzeOffer(
      {
        text: "Hi, Welcome to Google. Please pay 3,999 as hiring fee. Regards, Google Hiring",
        recruiterEmail: "google.test@gmail.com",
        portalUrl: "https://g00gle.com/careers",
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("DANGER");
    expect(res.riskScore).toBeGreaterThanOrEqual(70);
    expect(res.verdictHeadline).not.toContain("LEGITIMATE");
    expect(res.hooks.find((h) => h.id === "fee_trap")!.score).toBeGreaterThanOrEqual(45);
    expect(res.highlightedClauses.length).toBeGreaterThanOrEqual(1);
    expect(res.trustSignals.some((s) => s.includes("No upfront deposit"))).toBe(false);
  });

  it("catches written-out lottery + refundable deposit scams cleanly", async () => {
    const res = await analyzeOffer(
      {
        text: "Hello, You've won the lottery at google. We'll be shipping your laptop today. Kindly send us a refundable deposit of only three thousand rupees to receive your laptop at your home address.",
        recruiterEmail: "",
        portalUrl: "",
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(res.verdict).toBe("DANGER");
    expect(res.hooks.find((h) => h.id === "fee_trap")!.score).toBeGreaterThanOrEqual(45);
    expect(res.hooks.find((h) => h.id === "task_greed")!.score).toBeGreaterThanOrEqual(40);
    expect(res.highlightedClauses.length).toBeGreaterThanOrEqual(2);
  });

  it("decodes upi://pay QR payloads and embedded UPI URIs into structured upiAudit", async () => {
    const qrRes = await analyzeOffer(
      {
        text: "",
        decodedQrPayload:
          "upi://pay?pa=infy.hrdesk@ybl&pn=Infosys%20Onboarding&am=1850&cu=INR&tn=VerificationFee",
      },
      { skipNetwork: true, skipAi: true },
    );

    expect(qrRes.verdict).toBe("DANGER");
    expect(qrRes.riskScore).toBeGreaterThanOrEqual(85);
    expect(qrRes.upiAudit?.detected).toBe(true);
    expect(qrRes.upiAudit?.source).toBe("qr_image");
    expect(qrRes.upiAudit?.payeeVpa).toBe("infy.hrdesk@ybl");
    expect(qrRes.upiAudit?.payeeName).toBe("Infosys Onboarding");
    expect(qrRes.upiAudit?.amountInr).toBe("1850");
    expect(qrRes.hooks.find((h) => h.id === "fee_trap")!.score).toBeGreaterThanOrEqual(90);

    const textUriRes = await analyzeOffer(
      {
        text: "Pay via upi://pay?pa=hrdesk@okaxis&pn=HR&am=999 now to confirm seat",
      },
      { skipNetwork: true, skipAi: true },
    );
    expect(textUriRes.upiAudit?.detected).toBe(true);
    expect(textUriRes.upiAudit?.source).toBe("text_uri");
    expect(textUriRes.upiAudit?.payeeVpa).toBe("hrdesk@okaxis");
  });
});
