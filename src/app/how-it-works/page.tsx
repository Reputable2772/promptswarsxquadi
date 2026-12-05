import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";

export default function HowItWorksPage() {
  return (
    <>
      <AppHeader active="how-it-works" />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg focus:outline-none"
      >
        <section className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="max-w-prose">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              How OfferXRay Detects Recruitment Scams
            </h2>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty mt-1">
              No black-box score. OfferXRay combines deterministic DNS/MX verification, brand
              typosquatting math, a 5-hook psychological scanner, UPI QR/URI payment dissection,
              and Gemini Multimodal Vision double-checking so every verdict is backed by inspectable
              proof.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              policy
            </span>
            <span>Open Live Scanner</span>
          </Link>
        </section>

        {/* 5-Stage Hybrid Forensic Pipeline */}
        <section
          aria-label="5-Stage Hybrid Forensic Pipeline"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-stretch"
        >
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                STAGE 01 · LIVE DNS
              </span>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                dns
              </span>
            </div>
            <h3 className="font-title text-title-md text-light-on-surface">DNS &amp; MX Lookup</h3>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Verifies corporate MX records, flags free webmail (Gmail/Yahoo/Outlook) posing as HR,
              and performs SSRF-safe portal checks.
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                STAGE 02 · ~3ms
              </span>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                travel_explore
              </span>
            </div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Brand &amp; Typosquatting
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Compares 30+ employers against official domains with Levenshtein &amp; homoglyph
              math, risky TLDs, shorteners, and .apk links.
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                STAGE 03 · ~5ms
              </span>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                psychology
              </span>
            </div>
            <h3 className="font-title text-title-md text-light-on-surface">
              5-Hook Coercion Scan
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Scores coercion hooks in Indian job scams and highlights offending phrases inline with
              plain-English reasons.
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                STAGE 04 · AI VISION
              </span>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                document_scanner
              </span>
            </div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Gemini Double-Check
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Transcribes image-only uploads, spots fake seals or missing CINs, and catches
              natural-language tricks via Gemini 3.5 Flash Lite.
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                STAGE 05 · UPI/QR
              </span>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                qr_code_scanner
              </span>
            </div>
            <h3 className="font-title text-title-md text-light-on-surface">
              UPI QR &amp; URI Dissector
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Decodes QR codes in screenshots (<span className="font-mono text-mono-sm">jsQR</span>
              ), <span className="font-mono text-mono-sm">upi://pay</span> links, and VPAs to
              expose payee IDs and amounts.
            </p>
          </article>
        </section>

        {/* 5 Hooks + False-Positive Prevention */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <article className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header>
              <h3 className="font-title text-title-md text-light-on-surface">
                The 5 Cognitive Manipulation Hooks
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Every scam pitch relies on at least one of these measurable coercion patterns
              </p>
            </header>

            <div className="divide-y divide-light-outline-variant/60 flex flex-col gap-3">
              {[
                {
                  title: "1. Fee / Deposit Trap",
                  desc: "Demands refundable laptop deposits, background verification fees, or registration charges via UPI.",
                  key: "fee_trap",
                  cls: "text-light-error",
                },
                {
                  title: "2. Authority & Brand Impersonation",
                  desc: "Borrows trusted brands (TCS, Infosys) while sending from Gmail or lookalike .xyz/.top domains.",
                  key: "authority_impersonation",
                  cls: "text-light-error",
                },
                {
                  title: "3. Artificial Urgency",
                  desc: 'Enforces artificial same-day deadlines ("before 4:00 PM today") to stop candidates from verifying.',
                  key: "artificial_urgency",
                  cls: "text-caution",
                },
                {
                  title: "4. Premature KYC Harvest",
                  desc: "Requests Aadhaar, PAN, or bank passbook photos over WhatsApp/Gmail before an official portal login.",
                  key: "kyc_harvest",
                  cls: "text-caution",
                },
                {
                  title: "5. Prepaid Task / Greed Ladder",
                  desc: "Lures victims with ₹3,500–₹8,000/day for clicking videos, then locks payouts behind VIP recharges.",
                  key: "task_greed",
                  cls: "text-light-error",
                },
              ].map((hook) => (
                <div
                  key={hook.key}
                  className="pt-3 first:pt-0 flex items-start justify-between gap-gutter-md"
                >
                  <div>
                    <h4 className="font-label text-label-lg text-light-on-surface">{hook.title}</h4>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {hook.desc}
                    </p>
                  </div>
                  <span className={`font-mono text-mono-sm shrink-0 ${hook.cls}`}>{hook.key}</span>
                </div>
              ))}
            </div>
          </article>

          <div className="lg:col-span-5 flex flex-col gap-gutter-md">
            <article className="bg-safe-container/40 border border-safe/40 rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-safe" aria-hidden="true">
                  verified_user
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Preventing False Positives
                </h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface text-pretty">
                Real campus offers often mention deadlines or onboarding portals. OfferXRay
                explicitly surfaces <strong>Trust Signals</strong>—valid corporate MX records, exact
                official domains (like <span className="font-mono text-mono-sm">tcs.com</span>), and
                negated zero-fee disclosures—so legitimate offers score <strong>SAFE</strong>.
              </p>
            </article>

            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[20px] text-light-primary"
                  aria-hidden="true"
                >
                  terminal
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Graceful Deterministic Fallback
                </h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Every response declares <span className="font-mono text-mono-sm">engineMode</span> (
                <span className="font-mono text-mono-sm">hybrid_gemini_and_dns</span> or{" "}
                <span className="font-mono text-mono-sm">deterministic_fallback</span>). Even if
                Gemini Vision is unavailable or rate-limited, DNS/MX, brand matrix, and 5-hook
                scoring continue without failing.
              </p>
            </article>
          </div>
        </div>
      </main>
    </>
  );
}
