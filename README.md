# OfferXRay — Forensic Inspector for Fake Job, Internship & Task Scams

**PromptWars x Quad Bengaluru** · *Fraud Shield: Fighting AI-Powered Scams* · Built in English for Students, Freshers, and Automated Evaluation.

> **Spot it. Stop it. Before it costs anything.**  
> OfferXRay inspects recruiter emails, job offer letters, WhatsApp/Telegram task pitches, embedded UPI QR codes/`upi://pay` links, and hiring portal URLs **before** a candidate pays a "refundable deposit", sideloads an `.apk`, or shares Aadhaar/PAN documents.

---

## 1. Chosen Vertical

- **Stage 01: The Approach — Fake Job, Internship & Prepaid Task Scams** *(Recruitment Fraud Prevention)*
- **Why this vertical:** Indian students and early-career job seekers actively paste recruiter messages, offer letters, and portal URLs into verification tools **before** transferring money or sending KYC documents. Common attack patterns include fake onboarding/laptop "security deposits" disguised as UPI QR scans, Telegram prepaid rating-task ladders, lookalike corporate domains (`tcs-careers-onboarding.xyz`, `infosys-india-hiring.com`), and sideloaded Android malware (`OfferApp.apk`).

---

## 2. Approach & Logic

Instead of acting as an opaque single-prompt LLM wrapper (which hallucinates scores or fails silently without an API key), OfferXRay uses a **hybrid deterministic + multimodal AI architecture** (`src/lib/analyzeOffer.ts`):

- **Inspectable Deterministic Core + AI Double-Check:** Deterministic DNS/MX resolution, brand-typosquatting math, UPI payload decoding, and 5-hook psychological scoring establish verifiable ground-truth risk signals; Gemini (`gemini-3.5-flash-lite` with `gemini-3.5-flash` fallback) then double-checks every layer to catch novel brands, image-only screenshots, and natural-language scams missed by static patterns.
- **Safety Invariants:** Reassuring claims (such as *"No upfront deposit detected"*) are automatically suppressed when risk indicators trigger, while confirmed legitimate disclosures (*"does not charge any fee at any stage"* paired with matching corporate DNS/MX records) explicitly protect genuine campus offers from false positives.
- **Fail-Open Availability with Strict Bounds:** If `GEMINI_API_KEY` is missing or rate-limited, OfferXRay switches seamlessly to `engineMode: "deterministic_fallback"` so candidates always receive domain, UPI, and manipulation proof without downtime.

---

## 3. How the Solution Works

Every submission passes through a **5-stage forensic pipeline**:

1. **Live DNS, MX & SSRF-Safe Portal Inspection (`src/lib/domainForensics.ts`):**
   - Resolves sender `MX` records and portal `A` records concurrently via `node:dns/promises`.
   - Performs bounded live page fetches (`readHtmlChunkBounded`, 32 KB limit) with manual 3-hop redirect checking (`safeInspectPage`) that blocks `localhost`, private/CGNAT IPv4 ranges, link-local/ULA/IPv4-mapped IPv6 targets, URL shorteners (`bit.ly`, etc.), and `.apk` binary payloads.
2. **Employer Brand & Typosquatting Matrix (`src/lib/brands.ts`):**
   - Cross-checks 30+ major Indian and global employers (`TCS`, `Infosys`, `Wipro`, `HCLTech`, `Accenture`, `Cognizant`, `Amazon`, `Google`, `Flipkart`, `HDFC`, `SBI`, `ISRO`, `DRDO`, etc.) against free consumer webmail domains (`@gmail.com`, `@outlook.com`, `@yahoo.com`), risky TLDs (`.xyz`, `.top`), Levenshtein edit distance, and visual homoglyph spoofing (`rn → m`, `0 → o`, `1 → l`).
3. **5-Hook Cognitive Manipulation Profiler (`src/lib/manipulationEngine.ts`):**
   - Scores and highlights exact clauses inline across five coercion vectors:
     - `fee_trap` — **Fee / Deposit Trap** *(with negated zero-fee whitelist handling)*
     - `authority_impersonation` — **Authority & Brand Impersonation**
     - `artificial_urgency` — **Artificial Urgency**
     - `kyc_harvest` — **Premature KYC Harvest**
     - `task_greed` — **Prepaid Task / Greed Ladder**
4. **Gemini Multimodal & Semantic Double-Check (`src/lib/geminiAnalyzer.ts`):**
   - Runs structured `responseSchema` analysis over text + uploaded screenshots: transcribes image-only uploads for full domain/rule re-analysis, spots visual red flags (forged government stamps, missing Corporate Identification Numbers), detects brands outside the static directory, and surfaces extra red flags and trust signals (`geminiSignals`).
5. **UPI QR & Payment Payload Dissector (`src/lib/upiForensics.ts` + `jsqr`):**
   - Client-side `jsQR` (`src/components/OfferWorkbench.tsx`) decodes QR codes embedded inside PNG/JPG/WebP offer screenshots before submission.
   - Server-side `runUpiForensics` extracts Payee VPA (`pa`), Beneficiary (`pn`), Requested Amount (`am`), and Transaction Note (`tn`) across decoded QR payloads (`qr_image`), `upi://pay?...` deep links (`text_uri`), and inline VPA handles (`vpa_mention`), raising `fee_trap` and warning that scanning/paying always debits the sender's account.

### Candidate Defense Output
- **Verdict & Score (`VerdictSummaryCard`):** Traffic-light classification (`SAFE`, `CAUTION`, `DANGER`) with plain-English guidance, Web Speech TTS (**Read Aloud**), **Download Report (`.txt`)**, **Print / PDF**, direct **Official Careers Portal** link, **Copy Safe Reply**, and **Copy 1930 Report** (shown only on `CAUTION`/`DANGER` verdicts).
- **Evidence Dossier (`ForensicDossierTabs`):** Inline clause highlights, visual scan findings, decoded UPI breakdown, Gemini AI signal breakdown, DNS/MX table, and full JSON trace.

---

## 4. Assumptions Made

- **Verified Employer Directory vs. Novel Companies:** Static brand verification covers 30+ major Indian & global employers (`src/lib/brands.ts`); smaller startups or unlisted companies rely on free-email mismatch checks, DNS/MX lookups, manipulation heuristics, and Gemini semantic/domain impersonation checks rather than static domain allowlists.
- **Consumer Webmail HR Outreach:** Legitimate enterprise recruitment from major listed brands does not initiate offer letters or KYC/fee requests from consumer domains (`@gmail.com`, `@outlook.com`, `@yahoo.com`).
- **UPI Push-Payment Semantics:** Any job offer containing an embedded `upi://pay` QR/URI or asking a candidate to send money via UPI ID is treated as a high-confidence fee trap because UPI collect/pay requests never verify identity cleanly via candidate debit.
- **Untrusted Portal Content & Privacy:** External URLs submitted by users may be hostile; therefore `safeInspectPage` strictly enforces SSRF bounds and never executes client scripts on target pages, while OfferXRay operates statelessly with no database storage of candidate offer letters or screenshots.
- **Evaluation & Rate Safety:** Initial SSR landing-page Gemini analysis (`src/app/page.tsx`) is cached in-memory for 30 minutes per server instance to conserve free-tier Gemini quota, and deterministic fallback activates automatically if `GEMINI_API_KEY` is absent or throttled.

---

## Key Workbench Scenarios

- **4 Built-In Test Scenarios (`src/lib/presets.ts`) + `+ New Custom Check`**:
  1. `tcs-deposit` (`HIGH RISK · UPI + FEE`) — Free Gmail sender + `.xyz` lookalike + embedded `upi://pay` link + KYC harvest (default initial scenario).
  2. `telegram-task` (`CRITICAL · TASK + VPA`) — Telegram task ladder + `bit.ly` URL shortener + Outlook free mail + UPI VPA (`taskdesk.vip88@okicici`).
  3. `infosys-xray` (`DANGER · QR + APK + KYC`) — Fake offer screenshot ([infosys-fake-offer.png](public/samples/infosys-fake-offer.png)) combining `jsQR` UPI QR decoding (`infy.hrdesk@ybl`, `₹1,850`), Gemini Vision inspection (fake `"MINISTRY OF LABOUR"` seal, missing CIN), `OfferApp.apk` sideloading, and lookalike domain impersonation.
  4. `legit-control` (`SAFE · CONTROL CASE`) — Authentic `campus.hiring@tcs.com` + `www.tcs.com/careers` + negated zero-fee notice proving zero false positives.

---

## API Endpoints & Pages

- `GET /api/health` — Service readiness and Gemini configuration status.
- `GET /api/presets` — Returns the 4 curated test scenarios.
- `POST /api/analyze` — Executes the 5-stage forensic pipeline on `text`, `recruiterEmail`, `portalUrl`, `imageBase64`, `imageMimeType`, and `decodedQrPayload`.
- `/` — Interactive OfferXRay Forensic Workbench.
- `/how-it-works` — Overview of the 5 forensic stages, 5 coercion hooks, and false-positive prevention.
- `/recovery` — Golden-hour **1930** helpline checklist, `cybercrime.gov.in` reporting steps, safe bluff-caller reply, and verified corporate portals.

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

- **Security (`next.config.ts`, `src/lib/domainForensics.ts`, `src/app/api/analyze/route.ts`):** HTTP hardening headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`, `poweredByHeader: false`), SSRF redirect & IPv6/CGNAT validation, strict image MIME allowlist (`PNG`/`JPEG`/`WebP`), and outbound URL scheme sanitization (`safeExternalHttpUrl`).
- **Accessibility:** Skip-to-main-content navigation (`#main-content`), `aria-live="polite"` scan announcements, keyboard-navigable `tablist`/`tabpanel` controls (`ArrowLeft`/`ArrowRight`), `role="progressbar"` meters, and `focus-visible` focus rings.
- **Verification:** `npx tsc --noEmit`, `npm run build` (including ESLint), and **4 Vitest suites (20/20 tests passing)** across `src/lib/analyzeOffer.test.ts`, `src/lib/upiForensics.test.ts`, `src/lib/reportFormatter.test.ts`, and `src/app/api/analyze/route.test.ts`.
