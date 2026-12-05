"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildTextReport } from "@/lib/reportFormatter";
import type { AnalyzeResponse, PresetScenario } from "@/lib/types";
import { ForensicDossierTabs, type DossierTab } from "./ForensicDossierTabs";
import { OfferIntakeForm } from "./OfferIntakeForm";
import { PipelineTelemetryCard } from "./PipelineTelemetryCard";
import { ScenarioSelector } from "./ScenarioSelector";
import { VerdictSummaryCard } from "./VerdictSummaryCard";

interface OfferWorkbenchProps {
  presets: PresetScenario[];
  initialPresetId: string;
  initialAnalysis: AnalyzeResponse;
}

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
      setIsLoading(true);
      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            recruiterEmail: payload.recruiterEmail.trim(),
            portalUrl: payload.portalUrl.trim(),
            ...(payload.imageBase64
              ? {
                  imageBase64: payload.imageBase64,
                  imageMimeType: payload.imageMimeType ?? "image/png",
                }
              : {}),
            ...(payload.decodedQrPayload
              ? { decodedQrPayload: payload.decodedQrPayload }
              : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error ?? "Analysis failed. Check your input and try again.");
          return;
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
    <main
      id="main-content"
      tabIndex={-1}
      className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-gutter-lg py-gutter-md flex flex-col gap-gutter-md focus:outline-none"
    >
      <div className="sr-only" aria-live="polite">
        {isLoading
          ? "Running OfferXRay forensic scan..."
          : analysis
            ? `Scan complete. Verdict ${analysis.verdict}, risk score ${analysis.riskScore} out of 100.`
            : "Ready for custom forensic check."}
      </div>

      <ScenarioSelector
        presets={presets}
        activePresetId={activePresetId}
        isLoading={isLoading}
        onSelectPreset={handleSelectPreset}
        onStartCustomCheck={startBlankCustomCheck}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section
          className="print:hidden lg:col-span-5 flex flex-col gap-gutter-md"
          aria-label="Offer Intake"
        >
          <OfferIntakeForm
            recruiterEmail={recruiterEmail}
            portalUrl={portalUrl}
            offerText={offerText}
            imageBase64={imageBase64}
            imageName={imageName}
            decodedQrPayload={decodedQrPayload}
            uploadStatus={uploadStatus}
            errorMsg={errorMsg}
            isLoading={isLoading}
            fileInputRef={fileInputRef}
            textAreaRef={textAreaRef}
            onChangeEmail={setRecruiterEmail}
            onChangePortalUrl={setPortalUrl}
            onChangeOfferText={setOfferText}
            onFileSelected={handleFileSelected}
            onLoadSampleImage={handleLoadSampleImage}
            onClearImage={clearImage}
            onClearAll={startBlankCustomCheck}
            onSubmit={() => {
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
          />

          <PipelineTelemetryCard analysis={analysis} isLoading={isLoading} />
        </section>

        <section
          className="lg:col-span-7 print:col-span-12 flex flex-col gap-gutter-md"
          aria-label="Forensic Verdict"
        >
          {!analysis ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
              <div className="w-12 h-12 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center text-light-primary">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  {isLoading ? "sync" : "policy"}
                </span>
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  {isLoading ? "Running Forensic X-Ray..." : "Ready for Custom Forensic Check"}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isLoading
                    ? "Checking corporate DNS/MX records, brand typosquatting, 5 manipulation hooks, UPI QR payloads, and Gemini AI signals."
                    : "Enter any recruiter email, portal URL, job offer message, or upload an offer-letter screenshot on the left, then click Check This Offer."}
                </p>
              </div>
            </div>
          ) : (
            <>
              <VerdictSummaryCard
                analysis={analysis}
                isSpeaking={isSpeaking}
                copiedKey={copiedKey}
                onSpeakVerdict={handleSpeakVerdict}
                onDownloadReport={handleDownloadReport}
                onCopy={handleCopy}
              />

              <ForensicDossierTabs
                analysis={analysis}
                analyzedText={analyzedText}
                imageBase64={imageBase64}
                activeTab={activeTab}
                copiedKey={copiedKey}
                onSelectTab={setActiveTab}
                onCopy={handleCopy}
              />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
