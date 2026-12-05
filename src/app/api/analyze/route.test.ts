import { describe, expect, it, vi } from "vitest";
import * as analyzeOfferModule from "@/lib/analyzeOffer";
import { POST } from "./route";

function makeJsonRequest(body: unknown) {
  return new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/analyze API Validation & Handling", () => {
  it("rejects malformed JSON bodies with HTTP 400", async () => {
    const res = await POST(makeJsonRequest("{invalid-json"));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Invalid JSON");
  });

  it("rejects completely empty submissions with HTTP 400", async () => {
    const res = await POST(makeJsonRequest({ text: "", recruiterEmail: "", portalUrl: "" }));
    expect(res.status).toBe(400);
  });

  it("rejects dangerous javascript: URLs in portalUrl with HTTP 400", async () => {
    const res = await POST(
      makeJsonRequest({
        text: "Welcome to Google Hiring",
        portalUrl: "javascript:alert(document.cookie)",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects unsupported image MIME types (e.g. SVG XSS risk) with HTTP 400", async () => {
    const res = await POST(
      makeJsonRequest({
        text: "Offer letter attached",
        imageBase64: "data:image/svg+xml;base64,PHN2Zz4=",
        imageMimeType: "image/svg+xml",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("returns HTTP 200 for valid deterministic requests", async () => {
    const spy = vi
      .spyOn(analyzeOfferModule, "analyzeOffer")
      .mockImplementationOnce((input) =>
        analyzeOfferModule.analyzeOffer(input, { skipNetwork: true, skipAi: true }),
      );

    const res = await POST(
      makeJsonRequest({
        text: "Please pay 2499 security deposit",
        recruiterEmail: "hr.tcs@gmail.com",
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.verdict).toBe("DANGER");
    expect(data.riskScore).toBeGreaterThanOrEqual(70);
    spy.mockRestore();
  });
});
