"use client";

import jsQR from "jsqr";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type {
  AnalyzeResponse,
  HighlightedClause,
  PresetScenario,
} from "@/lib/types";

interface OfferWorkbenchProps {
  presets: PresetScenario[];
  initialPresetId: string;
  initialAnalysis: AnalyzeResponse;
}

type DossierTab = "message-hooks" | "domain-signals" | "raw-json" | "all";

const SAMPLE_IMAGE_URL = "/samples/infosys-fake-offer.png";

async function loadImageUrlAsDataUrl(url: string): Promise<{ dataUrl: string; mimeType: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load sample offer image");
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
  return { dataUrl, mimeType: blob.type || "image/png" };
}

async function extractQrFromDataUrl(dataUrl: string): Promise<string | null> {
  if (typeof document === "undefined") return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height);
          resolve(decoded?.data?.trim() || null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

function buildTextReport(params: {
  analysis: AnalyzeResponse;
  analyzedText: string;
  recruiterEmail: string;
  portalUrl: string;
}): string {
  const { analysis, analyzedText, recruiterEmail, portalUrl } = params;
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
    `- Official Verify Portal: ${analysis.actionKit.officialVerifyUrl}`,
    `- Safe Reply: ${analysis.actionKit.safeReply}`,
    "- If paid or Aadhaar/PAN shared: Dial 1930 immediately or file at https://cybercrime.gov.in",
    "================================================================",
  );

  return lines.join("\n");
}

function renderHighlightedSegments(rawText: string, clauses: HighlightedClause[]) {
  if (!rawText) {
    return (
      <span className="text-light-on-surface-variant italic">
        Checked recruiter email, portal URL, or screenshot attachment (no message text entered).
      </span>
    );
  }
  if (!clauses.length) return <span>{rawText}</span>;

  const sorted = [...clauses]
    .filter((c) => c.end > c.start && c.start >= 0 && c.end <= rawText.length)
    .sort((a, b) => a.start - b.start);

  if (!sorted.length) return <span>{rawText}</span>;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  sorted.forEach((clause, idx) => {
    if (clause.start < cursor) return;
    if (clause.start > cursor) {
      nodes.push(<Fragment key={`t-${idx}`}>{rawText.slice(cursor, clause.start)}</Fragment>);
    }
    const isSafe = clause.hookId === "verified_signal";
    nodes.push(
      <mark
        key={`m-${idx}`}
        title={`${clause.label}: ${clause.reason}`}
        className={
          isSafe
            ? "px-1 py-0.5 rounded-sm bg-safe-container text-on-safe-container font-semibold"
            : "px-1 py-0.5 rounded-sm bg-light-error-container text-light-on-error-container font-semibold"
        }
      >
        {rawText.slice(clause.start, clause.end)}
      </mark>,
    );
    cursor = clause.end;
  });

  if (cursor < rawText.length) {
    nodes.push(<Fragment key="t-tail">{rawText.slice(cursor)}</Fragment>);
  }

  return nodes;
}

export function OfferWorkbench({
  presets,
  initialPresetId,
  initialAnalysis,
}: OfferWorkbenchProps) {
  const initialPreset = presets.find((p) => p.id === initialPresetId) ?? presets[0];

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [recruiterEmail, setRecruiterEmail] = useState(initialPreset.recruiterEmail);
  const [portalUrl, setPortalUrl] = useState(initialPreset.portalUrl);
  const [offerText, setOfferText] = useState(initialPreset.text);
  const [analyzedText, setAnalyzedText] = useState(initialPreset.text);

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [decodedQrPayload, setDecodedQrPayload] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState(
    "Drop .png, .jpg, or .webp here, or click to browse",
  );

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(initialAnalysis);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>("all");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const clearImage = useCallback(() => {
    setImageBase64(null);
    setImageMimeType(null);
    setImageName(null);
    setDecodedQrPayload(null);
    setUploadStatus("Drop .png, .jpg, or .webp here, or click to browse");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const runAnalysis = useCallback(
    async (payload: {
      text: string;
      recruiterEmail: string;
      portalUrl: string;
      imageBase64?: string | null;
      imageMimeType?: string | null;
      decodedQrPayload?: string | null;
    }) => {
      const trimmed = payload.text.trim();
      const trimmedEmail = payload.recruiterEmail.trim();
      const trimmedUrl = payload.portalUrl.trim();
      if (
        trimmed.length < 3 &&
        trimmedEmail.length < 3 &&
        trimmedUrl.length < 4 &&
        !payload.imageBase64 &&
        !payload.decodedQrPayload
      ) {
        setErrorMsg(
          "Enter offer text, a recruiter email, a portal URL, or attach a screenshot to run a custom check.",
        );
        return;
      }

      setErrorMsg(null);
      setIsSpeaking(false);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setAnalysis(null);
      setAnalyzedText("");
      setIsLoading(true);

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            recruiterEmail: trimmedEmail,
            portalUrl: trimmedUrl,
            ...(payload.imageBase64 ? { imageBase64: payload.imageBase64 } : {}),
            ...(payload.imageMimeType ? { imageMimeType: payload.imageMimeType } : {}),
            ...(payload.decodedQrPayload ? { decodedQrPayload: payload.decodedQrPayload } : {}),
          }),
        });
        const data = (await res.json()) as AnalyzeResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Analysis failed");
        }
        setAnalyzedText(data.extractedText || trimmed);
        setAnalysis(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not reach /api/analyze.");
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const handleSelectPreset = async (preset: PresetScenario) => {
    setActivePresetId(preset.id);
    setRecruiterEmail(preset.recruiterEmail);
    setPortalUrl(preset.portalUrl);
    setOfferText(preset.text);
    setActiveTab("all");

    let nextImg: string | null = null;
    let nextMime: string | null = null;
    let nextQr: string | null = null;

    if (preset.hasSampleImage) {
      try {
        const loaded = await loadImageUrlAsDataUrl(SAMPLE_IMAGE_URL);
        nextImg = loaded.dataUrl;
        nextMime = loaded.mimeType;
        nextQr = await extractQrFromDataUrl(loaded.dataUrl);
        setImageBase64(loaded.dataUrl);
        setImageMimeType(loaded.mimeType);
        setImageName(preset.sampleImageTitle ?? "infosys-fake-offer.png");
        setDecodedQrPayload(nextQr);
        setUploadStatus("Sample offer letter attached");
      } catch {
        clearImage();
      }
    } else {
      clearImage();
    }

    await runAnalysis({
      text: preset.text,
      recruiterEmail: preset.recruiterEmail,
      portalUrl: preset.portalUrl,
      imageBase64: nextImg,
      imageMimeType: nextMime,
      decodedQrPayload: nextQr,
    });
  };

  const handleLoadSampleImage = async () => {
    try {
      const loaded = await loadImageUrlAsDataUrl(SAMPLE_IMAGE_URL);
      const qr = await extractQrFromDataUrl(loaded.dataUrl);
      setImageBase64(loaded.dataUrl);
      setImageMimeType(loaded.mimeType);
      setImageName("infosys-fake-offer.png");
      setDecodedQrPayload(qr);
      setUploadStatus("Sample offer letter attached");
    } catch {
      setErrorMsg("Could not load built-in sample image.");
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please select a .png, .jpg, or .webp image file.");
      return;
    }
    setErrorMsg(null);

    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });

      const qr = await extractQrFromDataUrl(rawDataUrl);
      setDecodedQrPayload(qr);

      // Keep payload safely under Vercel's 4.5 MB serverless limit for large phone screenshots
      if (file.size > 1_200_000) {
        const compressed = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1400;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            if (!ctx) return reject(new Error("Canvas unavailable"));
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          };
          img.onerror = () => reject(new Error("Image decode failed"));
          img.src = rawDataUrl;
        });
        setImageBase64(compressed);
        setImageMimeType("image/jpeg");
      } else {
        setImageBase64(rawDataUrl);
        setImageMimeType(file.type || "image/png");
      }

      setImageName(file.name);
      setUploadStatus(`Attached: ${file.name}`);
    } catch {
      setErrorMsg("Could not read that image. Please try a .png or .jpg screenshot.");
    }
  };

  const handleSpeakVerdict = () => {
    if (!analysis || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (synth.speaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(
      `${analysis.verdict}. Risk score ${analysis.riskScore} out of 100. ${analysis.plainEnglishSummary}`,
    );
    utter.rate = 0.96;
    utter.onend = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synth.speak(utter);
  };

  const handleCopy = (key: string, value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  };

  const handleDownloadReport = () => {
    if (!analysis) return;
    const report = buildTextReport({
      analysis,
      analyzedText,
      recruiterEmail,
      portalUrl,
    });
    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `OfferXRay_Report_${analysis.verdict}_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const pipelineSteps =
    analysis?.pipelineSteps ??
    [
      { step: "dns_mx", label: "DNS, MX & Safe Page Check", status: "skipped", durationMs: 0 },
      { step: "brand_matrix", label: "Brand & Typosquatting Matrix", status: "skipped", durationMs: 0 },
      { step: "manipulation_hooks", label: "5-Hook Manipulation Scan", status: "skipped", durationMs: 0 },
      { step: "ai_multimodal", label: "AI Double-Check", status: "skipped", durationMs: 0 },
    ];

  const totalMs = pipelineSteps.reduce((acc, s) => acc + s.durationMs, 0);

  const verdictStyles =
    analysis?.verdict === "SAFE"
      ? {
          banner: "bg-safe-container border-safe",
          pill: "bg-safe text-on-safe",
          icon: "verified_user",
          text: "text-on-safe-container",
          score: "text-safe",
        }
      : analysis?.verdict === "CAUTION"
        ? {
            banner: "bg-caution-container border-caution",
            pill: "bg-caution text-on-caution",
            icon: "warning",
            text: "text-on-caution-container",
            score: "text-caution",
          }
        : {
            banner: "bg-light-error-container border-light-error",
            pill: "bg-light-error text-light-on-error",
            icon: "dangerous",
            text: "text-light-on-error-container",
            score: "text-light-error",
          };

  const audit = analysis?.domainAudit;
  const auditRows = audit
    ? [
        { label: "Claimed Brand", value: audit.claimedBrand ?? "Unverified Employer", badge: null },
        { label: "Official Domain", value: audit.officialDomain ?? "None detected", badge: null },
        {
          label: "Sender Domain",
          value: audit.senderDomain ?? "None provided",
          badge: audit.senderDomainMatchesBrand
            ? { text: "MATCH", cls: "bg-safe-container text-on-safe-container" }
            : audit.isFreeEmail
              ? { text: "FREE WEBMAIL", cls: "bg-light-error-container text-light-on-error-container" }
              : audit.senderDomain
                ? { text: "MISMATCH", cls: "bg-caution-container text-on-caution-container" }
                : null,
        },
        {
          label: "Sender MX Record",
          value:
            audit.senderMxValid === true
              ? "Valid MX Found"
              : audit.senderMxValid === false
                ? "No MX Found"
                : "Not checked",
          badge:
            audit.senderMxValid === true
              ? { text: "MX VALID", cls: "bg-safe-container text-on-safe-container" }
              : audit.senderMxValid === false
                ? { text: "NO MX", cls: "bg-caution-container text-on-caution-container" }
                : null,
        },
        {
          label: "Portal Host",
          value: audit.portalHost ?? "None provided",
          badge: audit.hasApkDownload
            ? { text: ".APK PAYLOAD", cls: "bg-light-error-container text-light-on-error-container" }
            : audit.suspiciousTld
              ? { text: "RISKY TLD", cls: "bg-light-error-container text-light-on-error-container" }
              : audit.isShortener
                ? { text: "SHORTENER", cls: "bg-caution-container text-on-caution-container" }
                : audit.portalDnsValid === true
                  ? { text: "DNS OK", cls: "bg-safe-container text-on-safe-container" }
                  : audit.portalDnsValid === false
                    ? { text: "NXDOMAIN", cls: "bg-light-error-container text-light-on-error-container" }
                    : null,
        },
        {
          label: "Typosquatting",
          value:
            audit.typosquatting.reason ??
            (audit.portalDomainMatchesBrand
              ? `Exact match under ${audit.officialDomain}`
              : "No lookalike domain detected"),
          badge: audit.typosquatting.detected
            ? { text: "DETECTED", cls: "bg-light-error-container text-light-on-error-container" }
            : { text: "CLEAR", cls: "bg-safe-container text-on-safe-container" },
        },
        {
          label: "Live Page Fetch",
          value: audit.livePageFetch.pageTitle
            ? `${audit.livePageFetch.note} · "${audit.livePageFetch.pageTitle}"`
            : audit.livePageFetch.note,
          badge: null,
        },
      ]
    : [];

  const showMessageHooks = activeTab === "message-hooks" || activeTab === "all";
  const showDomainSignals = activeTab === "domain-signals" || activeTab === "all";
  const showRawJson = activeTab === "raw-json" || activeTab === "all";

  const threatClauses = (analysis?.highlightedClauses ?? []).filter(
    (c) => c.hookId !== "verified_signal",
  );
  const verifiedClauses = (analysis?.highlightedClauses ?? []).filter(
    (c) => c.hookId === "verified_signal",
  );
  const totalThreatFindings = analysis
    ? Math.max(
        threatClauses.length + analysis.visualFindings.length,
        analysis.verdict !== "SAFE" ? analysis.redFlags.length : 0,
      )
    : 0;

  const startBlankCustomCheck = () => {
    setActivePresetId("custom");
    setRecruiterEmail("");
    setPortalUrl("");
    setOfferText("");
    setAnalyzedText("");
    setAnalysis(null);
    setErrorMsg(null);
    setIsSpeaking(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    clearImage();
    setTimeout(() => textAreaRef.current?.focus(), 0);
  };

  return (
    <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-gutter-lg py-gutter-md flex flex-col gap-gutter-md">
      {/* 1-Click Scenario Bar + Custom Check Card */}
      <section aria-label="Test Scenarios and Custom Check" className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm">
        {presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          const isSafe = preset.expectedVerdict === "SAFE";
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              disabled={isLoading}
              className={`text-left rounded-md px-3.5 py-2.5 flex flex-col gap-1 border transition-colors duration-150 ease-out cursor-pointer disabled:opacity-60 ${
                isActive
                  ? "bg-light-surface-container-low border-light-primary"
                  : "bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary hover:bg-light-surface-container-low"
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm uppercase ${
                    isSafe
                      ? "bg-safe-container text-on-safe-container"
                      : "bg-light-error-container text-light-on-error-container"
                  }`}
                >
                  {preset.tag}
                </span>
                {isActive && (
                  <span className="font-label text-label-sm text-light-primary">Active</span>
                )}
              </div>
              <span className="font-label text-label-lg text-light-on-surface">
                {preset.shortTitle}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant truncate w-full">
                {preset.recruiterEmail}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={startBlankCustomCheck}
          className={`text-left rounded-md px-3.5 py-2.5 flex flex-col gap-1 border border-dashed transition-colors duration-150 ease-out cursor-pointer ${
            activePresetId === "custom"
              ? "bg-light-surface-container-low border-light-primary"
              : "bg-light-surface-container-lowest border-light-primary/50 hover:border-light-primary hover:bg-light-surface-container-low"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container text-light-primary font-label text-label-sm uppercase">
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                edit_square
              </span>
              CUSTOM INPUT
            </span>
            {activePresetId === "custom" && (
              <span className="font-label text-label-sm text-light-primary">Active</span>
            )}
          </div>
          <span className="font-label text-label-lg text-light-primary">
            + New Custom Check
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant truncate w-full">
            Paste email, link, text, or image
          </span>
        </button>
      </section>

      {/* Two-Column Forensic Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* LEFT: Intake Form + Pipeline Telemetry */}
        <section className="print:hidden lg:col-span-5 flex flex-col gap-gutter-md" aria-label="Offer Intake">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActivePresetId("custom");
              runAnalysis({
                text: offerText,
                recruiterEmail,
                portalUrl,
                imageBase64,
                imageMimeType,
                decodedQrPayload,
              });
            }}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Custom Offer &amp; Link Check
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Edit any field or paste your own text, email, link, or screenshot
                </p>
              </div>
              <button
                type="button"
                onClick={startBlankCustomCheck}
                aria-label="Clear form for custom check"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:border-light-primary font-label text-label-sm transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  ink_eraser
                </span>
                <span>Clear</span>
              </button>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Recruiter Email (optional)
                </span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                  >
                    alternate_email
                  </span>
                  <input
                    type="text"
                    value={recruiterEmail}
                    onChange={(e) => setRecruiterEmail(e.target.value)}
                    placeholder="hr.tcs.onboarding@gmail.com"
                    inputMode="email"
                    className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-mono text-mono-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  Website / Portal Link (optional)
                </span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                  >
                    link
                  </span>
                  <input
                    type="text"
                    value={portalUrl}
                    onChange={(e) => setPortalUrl(e.target.value)}
                    placeholder="https://tcs-careers-onboarding.xyz/verify-slot"
                    className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-mono text-mono-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </div>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface">
                Offer Letter or Chat Message
              </span>
              <textarea
                ref={textAreaRef}
                rows={5}
                value={offerText}
                onChange={(e) => setOfferText(e.target.value)}
                placeholder="Paste any custom offer letter text, WhatsApp message, or Telegram pitch (or check just an email/URL/screenshot)..."
                className="w-full p-3 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>

            {/* Multimodal Screenshot Upload */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface">
                  Offer Letter / Chat Screenshot (optional)
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Browse Image
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleImage}
                    className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Load Sample
                  </button>
                </div>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
                }}
                className="border border-dashed border-light-outline rounded bg-light-surface-container-low px-3 py-2.5 flex items-center justify-between gap-gutter-sm hover:border-light-primary transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-primary shrink-0"
                    aria-hidden="true"
                  >
                    document_scanner
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface truncate">
                    {uploadStatus}
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  className="sr-only"
                />
                {imageBase64 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearImage();
                    }}
                    aria-label="Remove uploaded image"
                    className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-error cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </div>

              {imageBase64 && (
                <div className="flex items-center gap-gutter-sm p-2 rounded bg-light-surface-container-low border border-light-outline-variant">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageBase64}
                    alt="Uploaded offer letter preview"
                    className="w-10 h-12 object-cover rounded-sm border border-light-outline-variant shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-label-md text-light-on-surface truncate">
                      {imageName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {decodedQrPayload
                        ? `QR decoded: ${decodedQrPayload.slice(0, 46)}`
                        : "Ready for Gemini Vision inspection"}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-2 rounded bg-light-error-container text-light-on-error-container text-body-sm font-medium border border-light-error/40"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {isLoading ? "sync" : "policy"}
              </span>
              <span>{isLoading ? "Running Forensic X-Ray..." : "Check This Offer"}</span>
            </button>
          </form>

          {/* Compact 4-Stage Pipeline Telemetry */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md px-gutter-md py-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant uppercase">
                  Checks Run
                </span>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface font-mono text-[11px]">
                  {isLoading
                    ? "Running..."
                    : !analysis
                      ? "Standby"
                      : analysis.engineMode === "hybrid_gemini_and_dns"
                        ? "Hybrid: Gemini + Live DNS"
                        : "Deterministic Forensics"}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {isLoading ? "Running..." : analysis ? `Total: ${totalMs}ms` : "Ready"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {pipelineSteps.map((step) => {
                const isDone = Boolean(analysis) && !isLoading && step.status === "completed";
                const isFallback = Boolean(analysis) && !isLoading && step.status === "fallback";
                const isStandby = !analysis && !isLoading;
                return (
                  <div
                    key={step.step}
                    className="px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[15px] shrink-0 ${
                          isDone
                            ? "text-safe"
                            : isFallback
                              ? "text-caution"
                              : isStandby
                                ? "text-light-outline"
                                : "text-light-primary"
                        }`}
                        aria-hidden="true"
                      >
                        {isDone
                          ? "check_circle"
                          : isFallback
                            ? "shield"
                            : isStandby
                              ? "radio_button_unchecked"
                              : "sync"}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface truncate">
                        {step.label}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {isLoading ? "..." : analysis ? `${step.durationMs}ms` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT: Verdict Banner + Tabbed Forensic Dossier (or Blank Ready State) */}
        <section className="lg:col-span-7 print:col-span-12 flex flex-col gap-gutter-md" aria-label="Forensic Verdict">
          {!analysis ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
              <div className="w-12 h-12 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center text-light-primary">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  {isLoading ? "sync" : "policy"}
                </span>
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  {isLoading
                    ? "Running 4-Stage Forensic X-Ray..."
                    : "Ready for Custom Forensic Check"}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isLoading
                    ? "Checking corporate DNS/MX records, brand typosquatting, 5 manipulation hooks, and Gemini AI signals."
                    : "Enter any recruiter email, portal URL, job offer message, or upload an offer-letter screenshot on the left, then click Check This Offer."}
                </p>
              </div>
            </div>
          ) : (
            <>
          {/* 1. Traffic-Light Verdict Banner + Action Kit */}
          <article
            className={`rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm border ${verdictStyles.banner}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-1.5 flex-1 min-w-[240px]">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <span
                    role="status"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm uppercase ${verdictStyles.pill}`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {verdictStyles.icon}
                    </span>
                    <span>{analysis.verdict}</span>
                  </span>
                  <span className={`font-title text-title-md ${verdictStyles.text}`}>
                    {analysis.verdictHeadline}
                  </span>
                </div>
                <p className={`font-body text-body-md text-pretty ${verdictStyles.text}`}>
                  {analysis.plainEnglishSummary}
                </p>
              </div>

              <div className="flex flex-col items-end shrink-0 bg-light-surface-container-lowest/90 border border-light-outline-variant rounded px-3.5 py-2">
                <span className="font-label text-label-sm text-light-on-surface-variant uppercase">
                  Risk Score
                </span>
                <div className="flex items-center gap-1">
                  <span
                    className={`font-display text-display-lg-mobile sm:text-display-lg tabular-nums ${verdictStyles.score}`}
                  >
                    {analysis.riskScore}
                  </span>
                  <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                    /100
                  </span>
                </div>
              </div>
            </div>

            {/* Spot It -> Stop It Action Row */}
            <div className="print:hidden flex flex-wrap items-center justify-between gap-gutter-sm pt-3 border-t border-light-outline-variant/60">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={handleSpeakVerdict}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[17px] text-light-primary"
                    aria-hidden="true"
                  >
                    volume_up
                  </span>
                  <span>{isSpeaking ? "Stop Reading" : "Read Aloud"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[16px] text-light-primary"
                    aria-hidden="true"
                  >
                    download
                  </span>
                  <span>Download Report (.txt)</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[16px] text-light-primary"
                    aria-hidden="true"
                  >
                    print
                  </span>
                  <span>Print / PDF</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <a
                  href={analysis.actionKit.officialVerifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    verified_user
                  </span>
                  <span>{analysis.actionKit.officialVerifyLabel}</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    open_in_new
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => handleCopy("reply", analysis.actionKit.safeReply)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    content_copy
                  </span>
                  <span>{copiedKey === "reply" ? "Copied!" : "Copy Safe Reply"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy("1930", analysis.actionKit.cybercrimeReportSummary)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-label-md transition-opacity cursor-pointer ${
                    analysis.verdict === "SAFE"
                      ? "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low"
                      : "bg-light-error text-light-on-error hover:opacity-90"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    report
                  </span>
                  <span>{copiedKey === "1930" ? "Copied!" : "Copy 1930 Report"}</span>
                </button>
              </div>
            </div>
          </article>

          {/* 2. Tabbed Forensic Dossier */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
            <div
              className="border-b border-light-outline-variant bg-light-surface-container-low px-gutter-md py-1 sm:py-0 flex flex-wrap items-center justify-between gap-2"
              role="tablist"
              aria-label="Evidence Views"
            >
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ["all", "All Proof"],
                    ["message-hooks", "Lines & Tricks"],
                    ["domain-signals", "Website & Email"],
                    ["raw-json", "JSON"],
                  ] as const
                ).map(([key, label]) => {
                  const selected = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(key)}
                      className={
                        selected
                          ? "px-3 py-2.5 border-b-2 border-light-primary text-light-primary font-label text-label-md whitespace-nowrap cursor-pointer"
                          : "px-3 py-2.5 border-b-2 border-transparent text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md whitespace-nowrap cursor-pointer"
                      }
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm tabular-nums shrink-0 whitespace-nowrap ${
                  analysis.verdict === "SAFE" && threatClauses.length === 0
                    ? "bg-safe-container text-on-safe-container"
                    : analysis.verdict === "CAUTION" && threatClauses.length === 0
                      ? "bg-caution-container text-on-caution-container"
                      : "bg-light-error-container text-light-on-error-container"
                }`}
              >
                {threatClauses.length > 0
                  ? `${threatClauses.length} ${threatClauses.length === 1 ? "Threat Flagged" : "Threats Flagged"}`
                  : analysis.verdict !== "SAFE"
                    ? `${totalThreatFindings} ${totalThreatFindings === 1 ? "Risk Signal" : "Risk Signals"}`
                    : verifiedClauses.length > 0
                      ? `${verifiedClauses.length} Verified ${verifiedClauses.length === 1 ? "Signal" : "Signals"}`
                      : "0 Threats Flagged"}
              </span>
            </div>

            {/* Panel 1: Flagged Lines & 5 Manipulation Hooks */}
            {showMessageHooks && (
              <div className="p-gutter-lg flex flex-col gap-gutter-lg">
                {analysis.upiAudit?.detected && (
                  <div className="p-gutter-md rounded bg-light-error-container/50 border border-light-error flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="material-symbols-outlined text-[18px] text-light-error"
                          aria-hidden="true"
                        >
                          qr_code_scanner
                        </span>
                        <h3 className="font-label text-label-lg text-light-on-error-container">
                          UPI QR &amp; Payment Payload Dissector
                        </h3>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-light-error text-light-on-error font-label text-label-sm uppercase">
                        OUTGOING DEBIT TRAP
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                        <span className="text-light-on-surface-variant block">Payee UPI ID (pa)</span>
                        <span className="font-mono font-semibold text-light-on-surface break-all">
                          {analysis.upiAudit.payeeVpa ?? "Unspecified"}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                        <span className="text-light-on-surface-variant block">Beneficiary (pn)</span>
                        <span className="font-mono font-semibold text-light-on-surface break-all">
                          {analysis.upiAudit.payeeName ?? "Unspecified"}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                        <span className="text-light-on-surface-variant block">Debit Amount (am)</span>
                        <span className="font-mono font-semibold text-light-error tabular-nums">
                          {analysis.upiAudit.amountInr
                            ? `₹${analysis.upiAudit.amountInr}`
                            : "Open Amount"}
                        </span>
                      </div>
                    </div>
                    <p className="font-body text-body-sm text-light-on-error-container">
                      {analysis.upiAudit.warning}
                    </p>
                  </div>
                )}

                {analysis.visualFindings.length > 0 && (
                  <div className="p-gutter-md rounded bg-light-error-container/40 border border-light-error/40 flex flex-col gap-gutter-sm">
                    <div className="flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-error"
                        aria-hidden="true"
                      >
                        document_scanner
                      </span>
                      <h3 className="font-label text-label-lg text-light-on-surface">
                        What We Found in the Image
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-start">
                      {imageBase64 && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imageBase64}
                          alt="Analyzed offer letter document"
                          className="sm:col-span-3 w-full h-32 object-cover rounded border border-light-outline-variant"
                        />
                      )}
                      <ul
                        className={`${
                          imageBase64 ? "sm:col-span-9" : "sm:col-span-12"
                        } flex flex-col gap-1.5`}
                      >
                        {analysis.visualFindings.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span
                              className="material-symbols-outlined text-[16px] text-light-error shrink-0 mt-0.5"
                              aria-hidden="true"
                            >
                              visibility
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface">
                              {item}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-gutter-sm">
                  <h3 className="font-title text-title-md text-light-on-surface">
                    {analysis.verdict === "SAFE" && threatClauses.length === 0
                      ? "Verified Signals in Your Message"
                      : threatClauses.length > 0
                        ? "Suspicious Lines in Your Message"
                        : "Submitted Message"}
                  </h3>
                  <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface leading-relaxed whitespace-pre-wrap">
                    {renderHighlightedSegments(analyzedText, analysis.highlightedClauses)}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {analysis.highlightedClauses.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {analysis.verdict === "SAFE"
                          ? "No coercive or deceptive clauses were flagged in this message."
                          : "Primary scam indicators were detected in the attached image, sender email, or domain audit."}
                      </p>
                    ) : (
                      analysis.highlightedClauses.map((clause, i) => {
                        const isSafe = clause.hookId === "verified_signal";
                        return (
                          <div
                            key={`${clause.start}-${i}`}
                            className="flex items-start gap-gutter-sm px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant"
                          >
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                                isSafe
                                  ? "bg-safe-container text-on-safe-container"
                                  : "bg-light-error-container text-light-on-error-container"
                              }`}
                            >
                              {clause.label}
                            </span>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              <strong className="text-light-on-surface font-mono text-mono-sm">
                                &ldquo;{clause.phrase}&rdquo;
                              </strong>{" "}
                              — {clause.reason}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Gemini AI Signals Card */}
                {analysis.geminiSignals && (
                  <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-primary/30 flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="material-symbols-outlined text-[18px] text-light-primary"
                          aria-hidden="true"
                        >
                          auto_awesome
                        </span>
                        <h3 className="font-title text-title-md text-light-on-surface">
                          Gemini AI Signals
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-primary font-mono text-[11px]">
                          {analysis.geminiSignals.model}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[11px] tabular-nums text-light-on-surface">
                          Risk Adj:{" "}
                          {analysis.geminiSignals.contextualRiskDelta >= 0
                            ? `+${analysis.geminiSignals.contextualRiskDelta}`
                            : analysis.geminiSignals.contextualRiskDelta}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <p className="font-label text-label-sm uppercase text-light-error">
                          AI Risk Observations
                        </p>
                        {analysis.geminiSignals.redFlags.length === 0 ? (
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            No extra AI risk flags beyond deterministic findings.
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {analysis.geminiSignals.redFlags.map((flag, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span
                                  className="material-symbols-outlined text-[15px] text-light-error shrink-0 mt-0.5"
                                  aria-hidden="true"
                                >
                                  psychology_alt
                                </span>
                                <span className="font-body text-body-sm text-light-on-surface">
                                  {flag}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-label text-label-sm uppercase text-safe">
                          AI Trust Observations
                        </p>
                        {analysis.geminiSignals.trustSignals.length === 0 ? (
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            No AI trust signals observed.
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {analysis.geminiSignals.trustSignals.map((sig, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span
                                  className="material-symbols-outlined text-[15px] text-safe shrink-0 mt-0.5"
                                  aria-hidden="true"
                                >
                                  verified
                                </span>
                                <span className="font-body text-body-sm text-light-on-surface">
                                  {sig}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Scam Tricks Used (5-Hook Manipulation Profile)
                    </h3>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Risk level (0–100)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-gutter-lg gap-y-gutter-md">
                    {analysis.hooks.map((hook) => {
                      const barColor =
                        hook.score >= 70
                          ? "bg-light-error"
                          : hook.score >= 35
                            ? "bg-caution"
                            : "bg-safe";
                      const scoreColor =
                        hook.score >= 70
                          ? "text-light-error"
                          : hook.score >= 35
                            ? "text-caution"
                            : "text-safe";
                      return (
                        <div key={hook.id} className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-md text-light-on-surface">
                              {hook.name}
                            </span>
                            <span className={`font-mono text-mono-md tabular-nums ${scoreColor}`}>
                              {hook.score}/100
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-300`}
                              style={{ width: `${hook.score}%` }}
                            />
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {hook.evidence}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Panel 2: Website & Email Check + Trust vs Warning Signals */}
            {showDomainSignals && (
              <div
                className={`p-gutter-lg flex flex-col gap-gutter-lg ${
                  activeTab === "all" ? "border-t border-light-outline-variant" : ""
                }`}
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Email, DNS &amp; Brand Check
                    </h3>
                    <span
                      className="material-symbols-outlined text-[20px] text-light-primary"
                      aria-hidden="true"
                    >
                      travel_explore
                    </span>
                  </div>
                  <dl className="flex flex-col gap-2 divide-y divide-light-outline-variant/60 bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md">
                    {auditRows.map((row) => (
                      <div
                        key={row.label}
                        className="pt-2 first:pt-0 flex items-center justify-between gap-gutter-md"
                      >
                        <dt className="font-label text-label-sm text-light-on-surface-variant shrink-0">
                          {row.label}
                        </dt>
                        <dd className="flex items-center gap-2 flex-wrap justify-end text-right">
                          <span className="font-mono text-mono-sm text-light-on-surface break-all">
                            {row.value}
                          </span>
                          {row.badge && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm ${row.badge.cls}`}
                            >
                              {row.badge.text}
                            </span>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="p-gutter-md rounded bg-safe-container/30 border border-safe/30 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-[18px] text-safe"
                        aria-hidden="true"
                      >
                        verified
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface">Good Signs</h3>
                    </div>
                    <ul className="flex flex-col gap-2">
                      {analysis.trustSignals.length === 0 ? (
                        <li className="font-body text-body-sm text-light-on-surface-variant">
                          No positive verification signals found.
                        </li>
                      ) : (
                        analysis.trustSignals.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span
                              className="material-symbols-outlined text-[16px] text-safe shrink-0 mt-0.5"
                              aria-hidden="true"
                            >
                              check_circle
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface">
                              {item}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>

                  <div className="p-gutter-md rounded bg-light-error-container/30 border border-light-error/30 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-error"
                        aria-hidden="true"
                      >
                        gpp_bad
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface">
                        Warning Signs
                      </h3>
                    </div>
                    <ul className="flex flex-col gap-2">
                      {analysis.redFlags.length === 0 ? (
                        <li className="font-body text-body-sm text-light-on-surface-variant">
                          No forensic red flags detected. Always confirm directly on the official
                          company portal.
                        </li>
                      ) : (
                        analysis.redFlags.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span
                              className="material-symbols-outlined text-[16px] text-light-error shrink-0 mt-0.5"
                              aria-hidden="true"
                            >
                              error
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface">
                              {item}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Panel 3: Technical Data (JSON) */}
            {showRawJson && (
              <div
                className={`p-gutter-lg flex flex-col gap-gutter-sm ${
                  activeTab === "all" ? "border-t border-light-outline-variant" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-title-md text-light-on-surface">
                    Full Technical Report (JSON)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy("json", JSON.stringify(analysis, null, 2))}
                    className="px-3 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === "json" ? "Copied!" : "Copy JSON"}
                  </button>
                </div>
                <div className="rounded bg-light-inverse-surface text-light-inverse-on-surface p-gutter-md overflow-x-auto max-h-[520px]">
                  <pre className="font-mono text-mono-sm whitespace-pre-wrap break-words">
                    {JSON.stringify(analysis, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
