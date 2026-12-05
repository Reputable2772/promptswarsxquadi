# OfferXRay — Forensic Inspector for Job, Internship & Task Scams

**PromptWars x Quad Bengaluru** · *Stage 01: The Approach* · Built in English for Students, First-Time Job Seekers, and Automated Verification.

> **Spot it. Stop it. Before it costs anything.**  
> OfferXRay inspects recruiter emails, job offer letters, WhatsApp/Telegram task pitches, embedded UPI QR codes/`upi://pay` links, and hiring portal URLs **before** a candidate pays a "refundable deposit", sideloads malware, or shares Aadhaar/PAN documents.

---

## Forensic Pipeline Architecture

Rather than relying on an opaque LLM score, OfferXRay executes a **5-stage hybrid forensic pipeline** (`src/lib/analyzeOffer.ts`) that preserves deterministic safety invariants even when AI calls are unavailable or rate-limited:

1. **Live DNS, MX & SSRF-Safe Portal Check (`src/lib/domainForensics.ts`):**
   - Resolves `MX` and `A` DNS records via `node:dns/promises`.
   - Fetches portal titles and redirect destinations while blocking `localhost`, private/link-local IPs, URL shorteners (`bit.ly`, etc.), and `.apk` binary payloads.
2. **Employer Brand & Typosquatting Matrix (`src/lib/brands.ts`):**
   - Cross-checks 30+ major Indian & global employers (`TCS`, `Infosys`, `Wipro`, `HCLTech`, `Accenture`, `Cognizant`, `Amazon`, `Google`, `Flipkart`, `HDFC`, `SBI`, `ISRO`, `DRDO`, etc.) against free consumer HR emails (`@gmail.com`, `@outlook.com`, `@yahoo.com`), risky TLDs (`.xyz`, `.top`, etc.), Levenshtein edit distance, and visual homoglyph spoofing (`rn → m`, `0 → o`, `1 → l`).
3. **5-Hook Cognitive Manipulation Profiler (`src/lib/manipulationEngine.ts`):**
   - Scores and highlights exact clauses inline across 5 psychological hooks:
     - `fee_trap` — **Fee / Deposit Trap** *(with negated zero-fee disclaimer handling to prevent false positives on real campus offers)*
     - `authority_impersonation` — **Authority & Brand Impersonation**
     - `artificial_urgency` — **Artificial Urgency**
     - `kyc_harvest` — **Premature KYC Harvest**
     - `task_greed` — **Prepaid Task / Greed Ladder**
   - Separates **Positive Trust Signals** from **Forensic Red Flags**, automatically suppressing misleading reassuring claims on confirmed scams.
4. **Gemini Multimodal & Semantic Double-Check (`src/lib/geminiAnalyzer.ts`):**
   - Uses `gemini-3.5-flash-lite` (with `gemini-3.5-flash` fallback and structured `responseSchema`) to double-check every deterministic signal, transcribe image-only uploads for full re-analysis, inspect offer-letter screenshots for fake government stamps or missing CINs, catch natural-language scams missed by regexes, and surface `geminiSignals`.
   - Falls back gracefully to deterministic scoring (`engineMode: "deterministic_fallback"`) if `GEMINI_API_KEY` is unset or rate-limited.
5. **UPI QR & Payment Payload Dissector (`src/lib/upiForensics.ts` + `jsqr`):**
   - Client-side `jsQR` (`src/components/OfferWorkbench.tsx`) decodes QR codes inside uploaded or sample PNG/JPG/WebP offer screenshots before analysis.
   - Server-side `runUpiForensics` dissects QR payloads (`qr_image`), `upi://pay?...` deep links (`text_uri`), and explicit VPA handles (`vpa_mention`, e.g., `@ybl`, `@okicici`) to extract Payee VPA (`pa`), Payee Name (`pn`), Requested Amount (`am`), and Transaction Note (`tn`), raising `fee_trap` and issuing a push-payment trap warning.

---

## Key Workbench Features (`src/components/OfferWorkbench.tsx`)

- **4 Built-In Test Scenarios + `+ New Custom Check`**:
  1. `tcs-deposit` (`HIGH RISK · UPI + FEE`) — Free Gmail sender + `.xyz` lookalike portal + embedded `upi://pay` link + Aadhaar/PAN KYC harvest (pre-loaded initial landing case).
  2. `telegram-task` (`CRITICAL · TASK + VPA`) — Telegram task ladder + `bit.ly` URL shortener + Outlook free mail + UPI VPA (`taskdesk.vip88@okicici`).
  3. `infosys-xray` (`DANGER · QR + APK + KYC`) — Attached fake offer letter ([infosys-fake-offer.png](public/samples/infosys-fake-offer.png)) combining `jsQR` UPI QR decoding (`infy.hrdesk@ybl`, `₹1,850`), Gemini Vision inspection (fake `"MINISTRY OF LABOUR"` seal, missing CIN), `OfferApp.apk` sideloading, and lookalike domain impersonation.
  4. `legit-control` (`SAFE · CONTROL CASE`) — Authentic `campus.hiring@tcs.com` + `www.tcs.com/careers` + negated zero-fee notice proving zero false positives.
  - **`+ New Custom Check`**: Clears all previous inputs, images, QR chips, and results for clean custom testing across text, email, portal URL, or screenshot uploads.
- **Forensic Report Export & Print/PDF**:
  - **Download Report (`.txt`)**: Generates a timestamped plain-text evidence dossier (`OfferXRay_Report_<VERDICT>_<DATE>.txt`) with risk verdict, DNS/brand audit, decoded UPI fields, hook scores, and red flags for submission at `cybercrime.gov.in`.
  - **Print / PDF**: Print-formatted dossier layout (`print:hidden` intake chrome, full-width report layout via `window.print()`).
- **Candidate Defense & Accessibility**:
  - **Read Verdict Aloud** (Web Speech API TTS), **Copy Safe Reply**, **Copy 1930 Report**, and one-click links to verified corporate career portals (`/recovery`).

---

## API Endpoints

- `GET /api/health` — Operational status and Gemini configuration readiness.
- `GET /api/presets` — Returns the 4 curated scenarios (`src/lib/presets.ts`).
- `POST /api/analyze` — Runs the 5-stage pipeline (`text`, `recruiterEmail`, `portalUrl`, `imageBase64`, `imageMimeType`, `decodedQrPayload`) and returns `riskScore`, `verdict`, `verdictHeadline`, `plainEnglishSummary`, `engineMode`, `geminiSignals`, `pipelineSteps`, `domainAudit`, `upiAudit`, `hooks`, `highlightedClauses`, `visualFindings`, `trustSignals`, `redFlags`, and `actionKit`.

## Pages

- `/` — Interactive OfferXRay Forensic Workbench.
- `/how-it-works` — Breakdown of the 5-stage hybrid pipeline, 5 coercion hooks, and false-positive prevention.
- `/recovery` — Golden-hour **1930** cybercrime helpline checklist, `cybercrime.gov.in` guidance, safe bluff-caller reply, and verified official employer portals.

---

## Reproducible Local Setup (Nix Flake)

All dependencies (`nodejs_22`, `git`) are pinned via `flake.nix` and `flake.lock`.

```bash
cp .env.example .env.local
# Add GEMINI_API_KEY=... (optional — deterministic DNS/MX, UPI/QR & 5-hook forensics run without it)

nix develop --command bash -c 'npm install && npx tsc --noEmit && npm test && npm run build'
nix develop --command npx next start -p 3000
```

## Security, Accessibility & Quality Highlights

- **Security (`next.config.ts`, `src/lib/domainForensics.ts`, `src/app/api/analyze/route.ts`):**
  - HTTP hardening headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `poweredByHeader: false`).
  - Manual HTTP redirect loop in live URL inspection (`safeInspectPage`) validating every hop against SSRF targets (`localhost`, `.local`, `.internal`, RFC1918 IPv4, CGNAT `100.64.0.0/10`, link-local/ULA IPv6, IPv4-mapped `::ffff:*`), bounded 32 KB HTML chunk streaming, strict MIME allowlist (`PNG`/`JPEG`/`WebP`), and sanitized outbound anchor URLs (`safeExternalHttpUrl`).
- **Accessibility:** Skip-to-main-content navigation, semantic landmarks, `aria-live="polite"` scan announcements, keyboard-navigable `tablist`/`tabpanel` controls (`ArrowLeft`/`ArrowRight`), `role="progressbar"` meters with `aria-valuenow`, and high-contrast focus rings.
- **Modular Architecture:** Separated domain forensics, UPI/QR dissector, Gemini fusion, report formatter (`src/lib/reportFormatter.ts`), and focused React components (`ScenarioSelector`, `OfferIntakeForm`, `PipelineTelemetryCard`, `VerdictSummaryCard`, `ForensicDossierTabs`).

## Verification

- `npx tsc --noEmit` and `npm run build` (includes Next ESLint) pass cleanly inside `nix develop`.
- Automated Vitest suite (**4 suites, 20/20 tests passing**):
  - `src/lib/analyzeOffer.test.ts` (9 tests): TCS `upi://pay`, Telegram VPA + shortener, Infosys QR + `.apk` + KYC, SAFE campus control, Levenshtein/homoglyphs, IPv6/CGNAT SSRF guards, metadata-only checks, natural fee phrasing, written-out lottery scams.
  - `src/lib/upiForensics.test.ts` (4 tests): UPI URI parsing, `qr_image > text_uri > vpa_mention` priority, clean-email non-interference, malformed URI safety.
  - `src/lib/reportFormatter.test.ts` (2 tests): `javascript:`/`data:` URL sanitization and complete `.txt` dossier generation.
  - `src/app/api/analyze/route.test.ts` (5 tests): malformed JSON `400`, empty input `400`, dangerous `javascript:` URL `400`, unsafe `image/svg+xml` MIME `400`, valid `200` analysis.
