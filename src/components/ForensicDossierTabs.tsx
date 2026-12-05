"use client";

import { Fragment } from "react";
import type { AnalyzeResponse, HighlightedClause } from "@/lib/types";

export type DossierTab = "message-hooks" | "domain-signals" | "raw-json" | "all";

const TAB_ITEMS: ReadonlyArray<{ key: DossierTab; label: string }> = [
  { key: "all", label: "All Proof" },
  { key: "message-hooks", label: "Lines & Tricks" },
  { key: "domain-signals", label: "Website & Email" },
  { key: "raw-json", label: "JSON" },
];

interface ForensicDossierTabsProps {
  analysis: AnalyzeResponse;
  analyzedText: string;
  imageBase64: string | null;
  activeTab: DossierTab;
  copiedKey: string | null;
  onSelectTab: (tab: DossierTab) => void;
  onCopy: (key: string, text: string) => void;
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

function buildAuditRows(audit: AnalyzeResponse["domainAudit"]) {
  return [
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
  ];
}

export function ForensicDossierTabs({
  analysis,
  analyzedText,
  imageBase64,
  activeTab,
  copiedKey,
  onSelectTab,
  onCopy,
}: ForensicDossierTabsProps) {
  const showMessageHooks = activeTab === "message-hooks" || activeTab === "all";
  const showDomainSignals = activeTab === "domain-signals" || activeTab === "all";
  const showRawJson = activeTab === "raw-json" || activeTab === "all";

  const threatClauses = analysis.highlightedClauses.filter((c) => c.hookId !== "verified_signal");
  const verifiedClauses = analysis.highlightedClauses.filter((c) => c.hookId === "verified_signal");
  const totalThreatFindings = Math.max(
    threatClauses.length + analysis.visualFindings.length,
    analysis.verdict !== "SAFE" ? analysis.redFlags.length : 0,
  );
  const auditRows = buildAuditRows(analysis.domainAudit);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onSelectTab(TAB_ITEMS[(idx + 1) % TAB_ITEMS.length].key);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSelectTab(TAB_ITEMS[(idx - 1 + TAB_ITEMS.length) % TAB_ITEMS.length].key);
    }
  };

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
      <div
        className="border-b border-light-outline-variant bg-light-surface-container-low px-gutter-md py-1 sm:py-0 flex flex-wrap items-center justify-between gap-2"
        role="tablist"
        aria-label="Evidence Views"
      >
        <div className="flex flex-wrap items-center gap-1">
          {TAB_ITEMS.map(({ key, label }, idx) => {
            const selected = activeTab === key;
            return (
              <button
                key={key}
                id={`tab-${key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="dossier-tabpanel"
                onClick={() => onSelectTab(key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                  selected
                    ? "px-3 py-2.5 border-b-2 border-light-primary text-light-primary font-label text-label-md whitespace-nowrap cursor-pointer"
                    : "px-3 py-2.5 border-b-2 border-transparent text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md whitespace-nowrap cursor-pointer"
                }`}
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

      <div id="dossier-tabpanel" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
        {showMessageHooks && (
          <div className="p-gutter-lg flex flex-col gap-gutter-lg">
            {analysis.upiAudit?.detected && (
              <div className="p-gutter-md rounded bg-light-error-container/50 border border-light-error flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-light-error" aria-hidden="true">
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
                      {analysis.upiAudit.amountInr ? `₹${analysis.upiAudit.amountInr}` : "Open Amount"}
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
                  <span className="material-symbols-outlined text-[18px] text-light-error" aria-hidden="true">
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
                        <span className="font-body text-body-sm text-light-on-surface">{item}</span>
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

            {analysis.geminiSignals && (
              <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-primary/30 flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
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
                      <div
                        role="progressbar"
                        aria-label={`${hook.name} risk score`}
                        aria-valuenow={hook.score}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden"
                      >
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
                <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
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
                  <span className="material-symbols-outlined text-[18px] text-safe" aria-hidden="true">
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
                        <span className="font-body text-body-sm text-light-on-surface">{item}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="p-gutter-md rounded bg-light-error-container/30 border border-light-error/30 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-light-error" aria-hidden="true">
                    gpp_bad
                  </span>
                  <h3 className="font-title text-title-md text-light-on-surface">Warning Signs</h3>
                </div>
                <ul className="flex flex-col gap-2">
                  {analysis.redFlags.length === 0 ? (
                    <li className="font-body text-body-sm text-light-on-surface-variant">
                      No forensic red flags detected. Always confirm directly on the official company
                      portal.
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
                        <span className="font-body text-body-sm text-light-on-surface">{item}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}

        {showRawJson && (
          <div
            className={`p-gutter-lg flex flex-col gap-gutter-sm ${
              activeTab === "all" ? "border-t border-light-outline-variant" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-title text-title-md text-light-on-surface">
                Full Technical Report (JSON)
              </h3>
              <button
                type="button"
                onClick={() => onCopy("json", JSON.stringify(analysis, null, 2))}
                className="px-3 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer whitespace-nowrap"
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
    </div>
  );
}
