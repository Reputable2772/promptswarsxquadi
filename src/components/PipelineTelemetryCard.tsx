"use client";

import type { AnalyzeResponse, PipelineStep } from "@/lib/types";

interface PipelineTelemetryCardProps {
  analysis: AnalyzeResponse | null;
  isLoading: boolean;
}

const DEFAULT_STEPS: PipelineStep[] = [
  { step: "dns_mx", label: "DNS, MX & Safe Page Check", status: "skipped", durationMs: 0 },
  { step: "brand_matrix", label: "Brand & Typosquatting Matrix", status: "skipped", durationMs: 0 },
  { step: "manipulation_hooks", label: "5-Hook Manipulation Scan", status: "skipped", durationMs: 0 },
  { step: "ai_multimodal", label: "AI Double-Check", status: "skipped", durationMs: 0 },
];

export function PipelineTelemetryCard({ analysis, isLoading }: PipelineTelemetryCardProps) {
  const pipelineSteps = analysis?.pipelineSteps ?? DEFAULT_STEPS;
  const totalMs = pipelineSteps.reduce((acc, s) => acc + s.durationMs, 0);

  return (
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
  );
}
