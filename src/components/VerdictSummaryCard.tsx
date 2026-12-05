"use client";

import { safeExternalHttpUrl } from "@/lib/reportFormatter";
import type { AnalyzeResponse } from "@/lib/types";

interface VerdictSummaryCardProps {
  analysis: AnalyzeResponse;
  isSpeaking: boolean;
  copiedKey: string | null;
  onSpeakVerdict: () => void;
  onDownloadReport: () => void;
  onCopy: (key: string, text: string) => void;
}

export function VerdictSummaryCard({
  analysis,
  isSpeaking,
  copiedKey,
  onSpeakVerdict,
  onDownloadReport,
  onCopy,
}: VerdictSummaryCardProps) {
  const verdictStyles =
    analysis.verdict === "SAFE"
      ? {
          banner: "bg-safe-container border-safe",
          pill: "bg-safe text-on-safe",
          icon: "verified_user",
          text: "text-on-safe-container",
          score: "text-safe",
        }
      : analysis.verdict === "CAUTION"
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

  const officialVerifyHref = safeExternalHttpUrl(analysis.actionKit.officialVerifyUrl);

  return (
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
            <h2 className={`font-title text-title-md ${verdictStyles.text}`}>
              {analysis.verdictHeadline}
            </h2>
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
            onClick={onSpeakVerdict}
            aria-pressed={isSpeaking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px] text-light-primary" aria-hidden="true">
              volume_up
            </span>
            <span>{isSpeaking ? "Stop Reading" : "Read Aloud"}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
              download
            </span>
            <span>Download Report (.txt)</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
              print
            </span>
            <span>Print / PDF</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <a
            href={officialVerifyHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-1 transition-colors"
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
            onClick={() => onCopy("reply", analysis.actionKit.safeReply)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              content_copy
            </span>
            <span>{copiedKey === "reply" ? "Copied!" : "Copy Safe Reply"}</span>
          </button>

          <button
            type="button"
            onClick={() => onCopy("1930", analysis.actionKit.cybercrimeReportSummary)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity cursor-pointer ${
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
  );
}
