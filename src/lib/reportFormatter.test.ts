import { describe, expect, it } from "vitest";
import { analyzeOffer } from "./analyzeOffer";
import { PRESET_SCENARIOS } from "./presets";
import { buildTextReport, safeExternalHttpUrl } from "./reportFormatter";

describe("Forensic Report Formatter & URL Sanitization", () => {
  it("blocks javascript:, data:, and invalid schemes in external verification URLs", () => {
    expect(safeExternalHttpUrl("javascript:alert(1)")).toBe("https://cybercrime.gov.in");
    expect(safeExternalHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(
      "https://cybercrime.gov.in",
    );
    expect(safeExternalHttpUrl("https://www.tcs.com/careers")).toBe("https://www.tcs.com/careers");
  });

  it("formats a complete downloadable forensic report with UPI and 1930 sections", async () => {
    const tcsScam = PRESET_SCENARIOS.find((p) => p.id === "tcs-deposit")!;
    const analysis = await analyzeOffer(
      {
        text: tcsScam.text,
        recruiterEmail: tcsScam.recruiterEmail,
        portalUrl: tcsScam.portalUrl,
      },
      { skipNetwork: true, skipAi: true },
    );

    const txt = buildTextReport({
      analysis,
      analyzedText: tcsScam.text,
      recruiterEmail: tcsScam.recruiterEmail,
      portalUrl: tcsScam.portalUrl,
    });

    expect(txt).toContain("OFFERXRAY — FORENSIC RECRUITMENT VERIFICATION REPORT");
    expect(txt).toContain("VERDICT: DANGER");
    expect(txt).toContain("UPI QR & PAYMENT PAYLOAD DISSECTOR:");
    expect(txt).toContain("tcs.onboarddesk@ybl");
    expect(txt).toContain("cybercrime.gov.in");
  });
});
