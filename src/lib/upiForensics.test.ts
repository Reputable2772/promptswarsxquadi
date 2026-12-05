import { describe, expect, it } from "vitest";
import { parseUpiPayUri, runUpiForensics } from "./upiForensics";

describe("UPI QR & URI Forensics", () => {
  it("parses valid upi://pay URIs accurately", () => {
    const parsed = parseUpiPayUri(
      "upi://pay?pa=infy.hrdesk@ybl&pn=Infosys%20Onboarding&am=1850&cu=INR&tn=VerificationFee",
    );
    expect(parsed).toEqual({
      payeeVpa: "infy.hrdesk@ybl",
      payeeName: "Infosys Onboarding",
      amountInr: "1850",
      transactionNote: "VerificationFee",
    });
  });

  it("prioritizes decoded QR image payload over inline text URIs and VPAs", () => {
    const result = runUpiForensics(
      "Send fee to backup@okicici or upi://pay?pa=text@ybl&am=500",
      undefined,
      "upi://pay?pa=qrpayee@paytm&pn=ScamDesk&am=1999",
    );
    expect(result.detected).toBe(true);
    expect(result.source).toBe("qr_image");
    expect(result.payeeVpa).toBe("qrpayee@paytm");
    expect(result.amountInr).toBe("1999");
    expect(result.isPushPaymentTrap).toBe(true);
  });

  it("detects standalone VPA handles without leaking non-UPI corporate emails", () => {
    const scam = runUpiForensics("Transfer ₹2,000 to taskdesk.vip88@okicici to unlock payouts.");
    expect(scam.detected).toBe(true);
    expect(scam.source).toBe("vpa_mention");
    expect(scam.payeeVpa).toBe("taskdesk.vip88@okicici");

    const clean = runUpiForensics("Contact campus.hiring@tcs.com and visit www.tcs.com/careers.");
    expect(clean.detected).toBe(false);
    expect(clean.source).toBeNull();
  });

  it("handles malformed URIs gracefully without throwing", () => {
    expect(parseUpiPayUri("not a url :///")).toEqual({
      payeeVpa: null,
      payeeName: null,
      amountInr: null,
      transactionNote: null,
    });
  });
});
